/**
 * Manager and gym: the manager's cash, gym level and boxer slots, gym
 * popularity, weekly finances (upkeep, fight salaries, debt and penalties),
 * boxers leaving the gym and the basic shop.
 *
 * Pure and deterministic (no rng, no clock): time only enters through game
 * dates. Every number lives in data/gym.json.
 */

import { z } from "zod";
import gymJson from "../data/gym.json" with { type: "json" };
import type { FightMethod, FightOutcome } from "./sponsors.js";
import {
  marketingFameWeek,
  type MarketingContract,
} from "./marketing.js";
import {
  accruedWage,
  facilitiesUpkeep,
  facilitiesUpkeepLines,
  getTrainer,
  getFacility,
  pressEffect,
  startingFacilityLevels,
  type FacilityLevels,
  type HiredTrainer,
} from "./staff.js";
import { addDays, daysBetween } from "./training.js";

const GymConfigSchema = z
  .object({
    version: z.string(),
    cash: z.object({ initial: z.number().int().nonnegative() }),
    migration: z.object({
      legacyBoxerInitialBalance: z.number().int().nonnegative(),
    }),
    week: z.object({
      days: z.number().int().positive(),
      reportHistory: z.number().int().positive(),
    }),
    slots: z.object({
      base: z.number().int().positive(),
      perLevel: z.number().int().nonnegative(),
    }),
    levels: z
      .array(
        z.object({
          level: z.number().int().positive(),
          upgradePrice: z.number().int().nonnegative(),
          upkeep: z.number().int().nonnegative(),
          boxerPopularityCap: z.number().nonnegative(),
        }),
      )
      .min(1),
    upkeepPerExtraSlot: z.number().int().nonnegative(),
    salary: z.object({
      base: z.number().nonnegative(),
      perPopularity: z.number().nonnegative(),
      step: z.number().int().positive(),
    }),
    popularity: z.object({
      initial: z.number().nonnegative(),
      min: z.number(),
      max: z.number().positive(),
      win: z.number(),
      koBonus: z.number(),
      draw: z.number(),
      loss: z.number(),
      decay: z.object({
        graceDays: z.number().int().nonnegative(),
        perDay: z.number().nonnegative(),
      }),
    }),
    debt: z.object({
      graceWeeks: z.number().int().nonnegative(),
      penalties: z.object({
        blockPurchases: z.boolean(),
        gymPopularityPerWeek: z.number().nonnegative(),
      }),
    }),
    departure: z.object({
      warningWeeks: z.number().int().min(1),
      whenOverPopularityCap: z.boolean(),
      whenUnpaid: z.boolean(),
    }),
    shop: z.object({
      extraSlot: z.object({
        price: z.number().int().positive(),
        priceStep: z.number().int().nonnegative(),
        /** Hard cap on bought extras (legacy); prefer totalCap for roster size. */
        max: z.number().int().nonnegative(),
        /** Max boxers in the gym (level slots + extras). */
        totalCap: z.number().int().positive(),
        /** Gym fame (popularity) required to buy an extra slot. */
        fameUnlock: z.number().nonnegative(),
      }),
    }),
  })
  .superRefine((cfg, ctx) => {
    cfg.levels.forEach((l, i) => {
      if (l.level !== i + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `levels[${i}] debe ser el nivel ${i + 1}`,
        });
      }
    });
  });

export type GymConfig = z.infer<typeof GymConfigSchema>;
export type GymLevelDef = GymConfig["levels"][number];

export const gymConfig: GymConfig = GymConfigSchema.parse(gymJson);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/* --------------------------------- state ------------------------------ */

export type LedgerKind =
  | "premio"
  | "patrocinio"
  | "entrenamiento"
  | "compra"
  | "mantencion"
  | "sueldo"
  | "multa"
  | "comida"
  | "nutricionista"
  | "ojeador"
  | "transferencia"
  | "prestamo"
  | "historia";

/** Every ledger kind the game can generate (stable UI / totals order). */
export const LEDGER_KINDS: readonly LedgerKind[] = [
  "premio",
  "patrocinio",
  "entrenamiento",
  "compra",
  "mantencion",
  "sueldo",
  "multa",
  "comida",
  "nutricionista",
  "ojeador",
  "transferencia",
  "prestamo",
  "historia",
] as const;

/** One cash movement: positive amounts are income, negative are expenses. */
export type LedgerLine = {
  kind: LedgerKind;
  label: string;
  amount: number;
  date: string;
  boxerId?: string;
};

/** Income / expenses / net for one ledger kind. */
export type CategoryTotal = {
  kind: LedgerKind;
  income: number;
  expenses: number;
  net: number;
};

/** Sum ledger lines by kind (includes kinds with zero activity). */
export function categoryTotals(
  lines: readonly LedgerLine[],
): CategoryTotal[] {
  const map = new Map<LedgerKind, CategoryTotal>();
  for (const kind of LEDGER_KINDS) {
    map.set(kind, { kind, income: 0, expenses: 0, net: 0 });
  }
  for (const line of lines) {
    const row = map.get(line.kind) ?? {
      kind: line.kind,
      income: 0,
      expenses: 0,
      net: 0,
    };
    if (line.amount > 0) row.income += line.amount;
    else if (line.amount < 0) row.expenses += -line.amount;
    row.net += line.amount;
    map.set(line.kind, row);
  }
  return LEDGER_KINDS.map((kind) => map.get(kind)!);
}

/** One day in the Finanzas spreadsheet (fecha | gastos | ganancias | caja | total). */
export type DailyLedgerRow = {
  date: string;
  /** Sum of absolute expenses that day. */
  gastos: number;
  /** Sum of income that day. */
  ganancias: number;
  /** Day net (ganancias − gastos). */
  caja: number;
  /** Cash on hand at end of day. */
  total: number;
};

export type DailyLedgerSheet = {
  today: DailyLedgerRow;
  /** Past days with activity, newest first. */
  history: DailyLedgerRow[];
};

/**
 * Aggregate ledger lines into a daily spreadsheet.
 * `balanceStart` is cash before the earliest day in `lines` (oldest retained
 * week start, or the open week's `weekBalanceStart`).
 * Always includes a row for `today` (zeros if no movements yet).
 */
export function dailyLedgerSheet(
  lines: readonly LedgerLine[],
  opts: { balanceStart: number; today: string },
): DailyLedgerSheet {
  const byDate = new Map<string, { gastos: number; ganancias: number }>();
  for (const line of lines) {
    if (line.date > opts.today) continue;
    const row = byDate.get(line.date) ?? { gastos: 0, ganancias: 0 };
    if (line.amount > 0) row.ganancias += line.amount;
    else if (line.amount < 0) row.gastos += -line.amount;
    byDate.set(line.date, row);
  }
  if (!byDate.has(opts.today)) {
    byDate.set(opts.today, { gastos: 0, ganancias: 0 });
  }

  const dates = [...byDate.keys()].sort();
  let cash = opts.balanceStart;
  const rows: DailyLedgerRow[] = [];
  for (const date of dates) {
    const { gastos, ganancias } = byDate.get(date)!;
    const caja = ganancias - gastos;
    cash += caja;
    rows.push({ date, gastos, ganancias, caja, total: cash });
  }

  const today = rows.find((r) => r.date === opts.today)!;
  const history = rows.filter((r) => r.date < opts.today).reverse();
  return { today, history };
}

/**
 * Wage owed and charged at the next weekly close: a boxer's fight salary, or
 * the days worked by a trainer that was fired (`trainerId`).
 */
export type OwedWage = {
  boxerId?: string;
  trainerId?: string;
  /** Name of the boxer or trainer paid. */
  boxerName: string;
  amount: number;
  date: string;
};

export type DepartureNotice = {
  boxerId: string;
  boxerName: string;
  reasons: string[];
  /** Weekly closes left before the boxer leaves (0 = left). */
  weeksLeft: number;
};

export type WeeklyReport = {
  weekStart: string;
  /** Game date of the close (weekStart + week.days). */
  weekEnd: string;
  income: number;
  expenses: number;
  net: number;
  balanceStart: number;
  balanceEnd: number;
  lines: LedgerLine[];
  /** Consecutive closes with negative cash, this one included. */
  debtWeeks: number;
  penaltiesActive: boolean;
  gymPopularityPenalty: number;
  warnings: DepartureNotice[];
  departures: DepartureNotice[];
  /** Popularity added by the press department at this close. */
  press?: PressReport;
};

export type PressReport = {
  gym: number;
  boxers: { boxerId: string; boxerName: string; amount: number }[];
};

/** Facility or gym level waiting to finish construction. */
export type ConstructionJob =
  | {
      kind: "facility";
      facilityId: string;
      targetLevel: number;
      readyOn: string;
      label: string;
    }
  | {
      kind: "gym";
      targetLevel: number;
      readyOn: string;
      label: string;
    };

export type AreaStaffRole = "kinesiologo" | "nutricionista";

/** Permanent area staff unlocked by buying the matching area. */
export type HiredAreaStaff = {
  role: AreaStaffRole;
  hiredOn: string;
  paidUntil: string;
};

export const AREA_STAFF_WAGE: Record<AreaStaffRole, number> = {
  kinesiologo: 70,
  nutricionista: 65,
};

export const AREA_STAFF_LABEL: Record<AreaStaffRole, string> = {
  kinesiologo: "Kinesiólogo",
  nutricionista: "Nutricionista",
};

export type GymState = {
  /** Manager's cash; negative means debt. */
  cash: number;
  level: number;
  /** Boxer slots bought in the shop (on top of the level's slots). */
  extraSlots: number;
  popularity: number;
  /** Last fight of any gym boxer (or the gym's start); popularity decays from it. */
  lastActivityDate: string;
  /** Level of every owned facility (a missing id is not owned). */
  facilities: FacilityLevels;
  trainers: HiredTrainer[];
  /** Jobs under construction (areas / gym upgrades). */
  construction: ConstructionJob[];
  /** Active marketing contracts (fame buff). */
  marketingContracts: MarketingContract[];
  /** Hired kinesiólogo / nutricionista after unlocking their area. */
  areaStaff: HiredAreaStaff[];
  /** Last game date processed by `advanceGym`. */
  asOf: string;
  weekStart: string;
  weekBalanceStart: number;
  /** Cash movements of the current week. */
  ledger: LedgerLine[];
  owedWages: OwedWage[];
  /** Weekly reports, newest first. */
  reports: WeeklyReport[];
  debtWeeks: number;
  /** Consecutive at-risk weekly closes per boxer id. */
  departureRisk: Record<string, number>;
  /**
   * Exclusive end date of a hired day-nutritionist (`YYYY-MM-DD`). Null/missing
   * means not hired. Speeds weight change while `gameDate < nutritionistUntil`.
   */
  nutritionistUntil?: string | null;
};

/** What the gym needs to know about each of its boxers. */
export type RosterEntry = { id: string; name: string; popularity: number };

export function initialGymState(
  date: string,
  cash: number = gymConfig.cash.initial,
): GymState {
  return {
    cash,
    level: 1,
    extraSlots: 0,
    popularity: gymConfig.popularity.initial,
    lastActivityDate: date,
    facilities: startingFacilityLevels(),
    trainers: [],
    construction: [],
    marketingContracts: [],
    areaStaff: [],
    asOf: date,
    weekStart: date,
    weekBalanceStart: cash,
    ledger: [],
    owedWages: [],
    reports: [],
    debtWeeks: 0,
    departureRisk: {},
  };
}

export type LegacyBoxerMoney = { money?: number; isRival?: boolean };

/**
 * Cash of a manager migrated from per-boxer balances: the standard starting
 * cash once, plus what every boxer earned or spent beyond the per-boxer
 * starting balance they each received. Never negative.
 */
export function migratedCash(boxers: readonly LegacyBoxerMoney[]): number {
  const legacy = gymConfig.migration.legacyBoxerInitialBalance;
  const delta = boxers
    .filter((b) => !b.isRival)
    .reduce(
      (sum, b) =>
        sum + (b.money === undefined ? 0 : Math.floor(b.money) - legacy),
      0,
    );
  return Math.max(0, gymConfig.cash.initial + delta);
}

/**
 * Gym state for a save made before the manager existed. Boxers already on
 * the roster keep their place: missing slots are granted as extra slots.
 */
export function migrateGymState(
  date: string,
  boxers: readonly LegacyBoxerMoney[],
): GymState {
  const own = boxers.filter((b) => !b.isRival);
  const state = addIncome(initialGymState(date, 0), {
    kind: "transferencia",
    label:
      own.length > 0
        ? `Caja inicial con el saldo de ${own.length} ${own.length === 1 ? "boxeador" : "boxeadores"}`
        : "Caja inicial",
    amount: migratedCash(boxers),
    date,
  });
  return { ...state, extraSlots: Math.max(0, own.length - levelSlots(1)) };
}

/* ------------------------------ level & slots ------------------------- */

export function maxGymLevel(): number {
  return gymConfig.levels.length;
}

export function levelDef(level: number): GymLevelDef {
  const i = clamp(Math.floor(level), 1, maxGymLevel()) - 1;
  return gymConfig.levels[i]!;
}

export function levelSlots(level: number): number {
  return gymConfig.slots.base + gymConfig.slots.perLevel * (Math.max(1, level) - 1);
}

export function boxerSlots(state: Pick<GymState, "level" | "extraSlots">): number {
  const raw = levelSlots(state.level) + state.extraSlots;
  return Math.min(gymConfig.shop.extraSlot.totalCap, raw);
}

export function canAddBoxer(
  state: Pick<GymState, "level" | "extraSlots">,
  rosterSize: number,
): boolean {
  return rosterSize < boxerSlots(state);
}

export function boxerPopularityCap(level: number): number {
  return levelDef(level).boxerPopularityCap;
}

/** Gym state as saved before trainers and facility levels existed. */
export type LegacyGymState = Omit<
  GymState,
  "facilities" | "trainers" | "construction" | "marketingContracts" | "areaStaff"
> & {
  facilities?: readonly string[] | FacilityLevels;
  trainers?: readonly HiredTrainer[];
  construction?: ConstructionJob[];
  marketingContracts?: MarketingContract[];
  areaStaff?: HiredAreaStaff[];
};

/**
 * Bring a saved gym state up to date (idempotent): facilities saved as a
 * list of ids become level 1, unknown ids are dropped and trainers default
 * to none.
 */
export function normalizeGymState(state: LegacyGymState): GymState {
  const facilities: FacilityLevels = {};
  const saved = state.facilities ?? startingFacilityLevels();
  const entries: [string, number][] = Array.isArray(saved)
    ? saved.map((id): [string, number] => [id, 1])
    : Object.entries(saved as FacilityLevels);
  for (const [id, level] of entries) {
    const def = getFacility(id);
    if (!def) continue;
    facilities[id] = clamp(Math.floor(level), 1, def.levels.length);
  }
  const trainers = (state.trainers ?? [])
    .filter((t) => getTrainer(t.id) !== undefined)
    .map((t) => ({ ...t }));
  const construction = (state.construction ?? []).filter((job) => {
    if (job.kind === "gym") return job.targetLevel > 1;
    return getFacility(job.facilityId) !== undefined;
  });
  const marketingContracts = (state.marketingContracts ?? []).map((c) => ({ ...c }));
  const areaStaff = (state.areaStaff ?? [])
    .filter((s) => s.role === "kinesiologo" || s.role === "nutricionista")
    .map((s) => ({ ...s }));
  return {
    ...state,
    facilities,
    trainers,
    construction,
    marketingContracts,
    areaStaff,
  };
}

/** Apply finished construction jobs as of `date`. */
export function completeConstruction(state: GymState, date: string): GymState {
  if (state.construction.length === 0) return state;
  let level = state.level;
  const facilities = { ...state.facilities };
  const remaining: ConstructionJob[] = [];
  for (const job of state.construction) {
    if (job.readyOn > date) {
      remaining.push(job);
      continue;
    }
    if (job.kind === "gym") {
      level = Math.max(level, job.targetLevel);
    } else {
      facilities[job.facilityId] = Math.max(
        facilities[job.facilityId] ?? 0,
        job.targetLevel,
      );
    }
  }
  if (remaining.length === state.construction.length && level === state.level) {
    return state;
  }
  return { ...state, level, facilities, construction: remaining };
}

/* ------------------------------ money & salary ------------------------ */

export function weeklyUpkeep(state: Pick<GymState, "level" | "extraSlots">): number {
  return levelDef(state.level).upkeep + state.extraSlots * gymConfig.upkeepPerExtraSlot;
}

/** Fixed salary a boxer earns per fight; grows with the boxer's popularity. */
export function fightSalary(popularity: number): number {
  const { base, perPopularity, step } = gymConfig.salary;
  const raw = base + perPopularity * Math.max(0, popularity);
  return Math.max(step, Math.round(raw / step) * step);
}

export function penaltiesActive(state: Pick<GymState, "debtWeeks">): boolean {
  return state.debtWeeks > gymConfig.debt.graceWeeks;
}

export function addIncome(state: GymState, line: LedgerLine): GymState {
  const amount = Math.max(0, Math.round(line.amount));
  if (amount === 0) return state;
  return {
    ...state,
    cash: state.cash + amount,
    ledger: [...state.ledger, { ...line, amount }],
  };
}

export type SpendResult =
  | { ok: true; state: GymState }
  | { ok: false; reason: string };

/** Pay from the cash box; never lets a purchase put the gym in debt. */
export function spendCash(state: GymState, line: LedgerLine): SpendResult {
  const cost = Math.round(Math.abs(line.amount));
  if (cost === 0) return { ok: true, state };
  if (cost > state.cash) {
    return {
      ok: false,
      reason: `Dinero insuficiente: cuesta ${cost} y la caja tiene ${Math.floor(state.cash)}`,
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      cash: state.cash - cost,
      ledger: [...state.ledger, { ...line, amount: -cost }],
    },
  };
}

/** A charge that goes through even if it leaves the cash box in debt (the debt rules apply at the close). */
export function chargeCash(state: GymState, line: LedgerLine): GymState {
  const cost = Math.round(Math.abs(line.amount));
  if (cost === 0) return state;
  return {
    ...state,
    cash: state.cash - cost,
    ledger: [...state.ledger, { ...line, amount: -cost }],
  };
}

/** A fine is charged even if it leaves the cash box in debt. */
export function chargeFine(state: GymState, line: LedgerLine): GymState {
  return chargeCash(state, { ...line, kind: "multa" });
}

/* ------------------------------- popularity --------------------------- */

export function clampGymPopularity(value: number): number {
  const { min, max } = gymConfig.popularity;
  return round2(clamp(value, min, max));
}

/** Popularity lost over `days` starting `daysSinceActivity` days after the last fight. */
export function gymPopularityDecay(daysSinceActivity: number, days: number): number {
  const { graceDays, perDay } = gymConfig.popularity.decay;
  const start = Math.max(0, daysSinceActivity);
  const end = start + Math.max(0, days);
  return round2(Math.max(0, end - Math.max(graceDays, start)) * perDay);
}

export function gymPopularityChange(outcome: FightOutcome, method: FightMethod): number {
  const p = gymConfig.popularity;
  if (outcome === "win") return p.win + (method === "ko" ? p.koBonus : 0);
  return outcome === "draw" ? p.draw : p.loss;
}

function decayTo(state: GymState, toDate: string): GymState {
  const days = daysBetween(state.asOf, toDate);
  if (days <= 0) return state;
  const decay = gymPopularityDecay(
    daysBetween(state.lastActivityDate, state.asOf),
    days,
  );
  return {
    ...state,
    popularity: clampGymPopularity(state.popularity - decay),
    asOf: toDate,
  };
}

/* ---------------------------------- fight ----------------------------- */

export type GymFightInput = {
  date: string;
  boxerId: string;
  boxerName: string;
  /** Boxer popularity before the fight (sets the salary). */
  boxerPopularity: number;
  outcome: FightOutcome;
  method: FightMethod;
  prize: number;
  sponsorTotal: number;
};

export type GymFightReport = {
  income: number;
  salary: number;
  cashBefore: number;
  cashAfter: number;
  gymPopularityBefore: number;
  gymPopularityAfter: number;
};

/**
 * Purse and sponsor pay go to the manager's cash; the boxer's fight salary
 * is owed and charged at the next weekly close. Call after `advanceGym` to
 * the fight date.
 */
export function resolveGymFight(
  state: GymState,
  fight: GymFightInput,
): { state: GymState; report: GymFightReport } {
  let next = addIncome(state, {
    kind: "premio",
    label: `Premio de ${fight.boxerName}`,
    amount: fight.prize,
    date: fight.date,
    boxerId: fight.boxerId,
  });
  next = addIncome(next, {
    kind: "patrocinio",
    label: `Patrocinios de ${fight.boxerName}`,
    amount: fight.sponsorTotal,
    date: fight.date,
    boxerId: fight.boxerId,
  });
  const salary = fightSalary(fight.boxerPopularity);
  const popularity = clampGymPopularity(
    state.popularity + gymPopularityChange(fight.outcome, fight.method),
  );
  next = {
    ...next,
    popularity,
    lastActivityDate: fight.date > state.lastActivityDate ? fight.date : state.lastActivityDate,
    owedWages: [
      ...next.owedWages,
      { boxerId: fight.boxerId, boxerName: fight.boxerName, amount: salary, date: fight.date },
    ],
  };
  return {
    state: next,
    report: {
      income: next.cash - state.cash,
      salary,
      cashBefore: state.cash,
      cashAfter: next.cash,
      gymPopularityBefore: state.popularity,
      gymPopularityAfter: popularity,
    },
  };
}

/* ----------------------------- weekly finances ------------------------ */

export function nextWeekClose(state: Pick<GymState, "weekStart">): string {
  return addDays(state.weekStart, gymConfig.week.days);
}

export type WeekProjection = {
  closesOn: string;
  /** Gym level and extra slots. */
  upkeep: number;
  /** Upkeep of the facilities. */
  facilityUpkeep: number;
  /** Per-facility upkeep breakdown for Finanzas. */
  facilityUpkeepLines: { id: string; label: string; upkeep: number }[];
  /** Boxer salaries and wages owed to fired trainers. */
  wages: number;
  /** Wage of the hired trainers up to the close. */
  trainerWages: number;
  /** Wage of hired area staff (kinesiólogo / nutricionista). */
  areaStaffWages: number;
  /** Weekly cost of active marketing contracts. */
  marketingCost: number;
  total: number;
  cashAfter: number;
};

/** What the next weekly close will charge with what is known today. */
export function projectWeek(state: GymState): WeekProjection {
  const upkeep = weeklyUpkeep(state);
  const facilityLines = facilitiesUpkeepLines(state.facilities);
  const facilityUpkeep = facilitiesUpkeep(state.facilities);
  const wages = state.owedWages.reduce((s, w) => s + w.amount, 0);
  const closesOn = nextWeekClose(state);
  const trainerWages = state.trainers.reduce(
    (s, t) => s + accruedWage(t, closesOn, gymConfig.week.days),
    0,
  );
  const areaStaffWages = state.areaStaff.reduce((s, a) => {
    const days = Math.max(0, daysBetween(a.paidUntil, closesOn));
    return s + Math.round((AREA_STAFF_WAGE[a.role] * days) / gymConfig.week.days);
  }, 0);
  const marketingCost = marketingFameWeek(state.marketingContracts, closesOn).weeklyCost;
  const total =
    upkeep + facilityUpkeep + wages + trainerWages + areaStaffWages + marketingCost;
  return {
    closesOn,
    upkeep,
    facilityUpkeep,
    facilityUpkeepLines: facilityLines,
    wages,
    trainerWages,
    areaStaffWages,
    marketingCost,
    total,
    cashAfter: state.cash - total,
  };
}

/** Why a boxer would want to leave right now (empty when happy). */
export function departureReasons(
  state: Pick<GymState, "level" | "debtWeeks">,
  boxer: RosterEntry,
): string[] {
  const d = gymConfig.departure;
  const reasons: string[] = [];
  const cap = boxerPopularityCap(state.level);
  if (d.whenOverPopularityCap && boxer.popularity > cap) {
    reasons.push(
      `Su popularidad (${Math.round(boxer.popularity)}) supera el tope del gym nivel ${state.level} (${cap})`,
    );
  }
  if (d.whenUnpaid && penaltiesActive(state)) {
    reasons.push("El gym arrastra deudas y no le paga");
  }
  return reasons;
}

/** Popularity the press department adds this week; never past its ceilings or the gym's boxer cap. */
function pressWeek(
  state: GymState,
  roster: readonly RosterEntry[],
  popPenalty: number,
): PressReport | null {
  const press = pressEffect(state.facilities);
  if (!press) return null;
  const gymBase = clampGymPopularity(state.popularity - popPenalty);
  const gym = round2(Math.max(0, Math.min(press.gymPerWeek, press.gymCeiling - gymBase)));
  const ceiling = Math.min(press.boxerCeiling, boxerPopularityCap(state.level));
  const boxers = roster
    .map((b) => ({
      boxerId: b.id,
      boxerName: b.name,
      amount: round2(Math.max(0, Math.min(press.boxerPerWeek, ceiling - b.popularity))),
    }))
    .filter((b) => b.amount > 0);
  return gym > 0 || boxers.length > 0 ? { gym, boxers } : null;
}

function settleWeek(
  state: GymState,
  roster: readonly RosterEntry[],
  departuresAllowed: ReadonlySet<string>,
): GymState {
  const ready = completeConstruction(state, nextWeekClose(state));
  const close = nextWeekClose(ready);
  const upkeep = weeklyUpkeep(ready);
  const facilityLines = facilitiesUpkeepLines(ready.facilities);
  const trainerLines: LedgerLine[] = ready.trainers.flatMap((t) => {
    const amount = accruedWage(t, close, gymConfig.week.days);
    return amount > 0
      ? [
          {
            kind: "sueldo" as const,
            label: `Sueldo de ${getTrainer(t.id)!.name} (entrenador)`,
            amount: -amount,
            date: close,
          },
        ]
      : [];
  });
  const areaStaffLines: LedgerLine[] = ready.areaStaff.flatMap((a) => {
    const days = Math.max(0, daysBetween(a.paidUntil, close));
    const amount = Math.round((AREA_STAFF_WAGE[a.role] * days) / gymConfig.week.days);
    return amount > 0
      ? [
          {
            kind: "sueldo" as const,
            label: `Sueldo de ${AREA_STAFF_LABEL[a.role]}`,
            amount: -amount,
            date: close,
          },
        ]
      : [];
  });
  const marketing = marketingFameWeek(ready.marketingContracts, close);
  const marketingCostLines: LedgerLine[] =
    marketing.weeklyCost > 0
      ? [
          {
            kind: "mantencion" as const,
            label: "Contrato de marketing",
            amount: -marketing.weeklyCost,
            date: close,
          },
        ]
      : [];
  const charges: LedgerLine[] = [
    { kind: "mantencion", label: `Mantención gym nivel ${ready.level}`, amount: -upkeep, date: close },
    ...facilityLines.map(
      (f): LedgerLine => ({
        kind: "mantencion",
        label: `Mantención por ampliación: ${f.label}`,
        amount: -f.upkeep,
        date: close,
      }),
    ),
    ...marketingCostLines,
    ...trainerLines,
    ...areaStaffLines,
    ...ready.owedWages.map(
      (w): LedgerLine => ({
        kind: "sueldo",
        label: `Sueldo de ${w.boxerName}${w.trainerId ? " (entrenador)" : ""}`,
        amount: -w.amount,
        date: close,
        ...(w.boxerId ? { boxerId: w.boxerId } : {}),
      }),
    ),
  ];
  const cash = ready.cash + charges.reduce((s, l) => s + l.amount, 0);
  const debtWeeks = cash < 0 ? ready.debtWeeks + 1 : 0;
  const penalized = penaltiesActive({ debtWeeks });
  const popPenalty = penalized ? gymConfig.debt.penalties.gymPopularityPerWeek : 0;
  const press = pressWeek(ready, roster, popPenalty);
  const marketingGym = marketing.gym;
  const after: GymState = {
    ...ready,
    cash,
    debtWeeks,
    popularity: clampGymPopularity(
      ready.popularity - popPenalty + (press?.gym ?? 0) + marketingGym,
    ),
    trainers: ready.trainers.map((t) => ({ ...t, paidUntil: close })),
    areaStaff: ready.areaStaff.map((a) => ({ ...a, paidUntil: close })),
  };

  const { warningWeeks } = gymConfig.departure;
  const risk: Record<string, number> = {};
  const warnings: DepartureNotice[] = [];
  const departures: DepartureNotice[] = [];
  for (const boxer of roster) {
    const reasons = departureReasons(after, boxer);
    if (reasons.length === 0) continue;
    const prev = state.departureRisk[boxer.id] ?? 0;
    const counted = departuresAllowed.has(boxer.id)
      ? prev + 1
      : Math.min(prev + 1, warningWeeks);
    const notice = {
      boxerId: boxer.id,
      boxerName: boxer.name,
      reasons,
      weeksLeft: Math.max(0, warningWeeks + 1 - counted),
    };
    if (counted > warningWeeks) {
      departures.push(notice);
    } else {
      risk[boxer.id] = counted;
      warnings.push(notice);
    }
  }

  const mergedPress: PressReport | null = (() => {
    const gym = (press?.gym ?? 0) + marketingGym;
    const boxers = [...(press?.boxers ?? [])];
    for (const b of marketing.boxers) {
      const existing = boxers.find((x) => x.boxerId === b.boxerId);
      if (existing) existing.amount = round2(existing.amount + b.amount);
      else boxers.push({ ...b });
    }
    return gym > 0 || boxers.length > 0 ? { gym, boxers } : null;
  })();

  const lines = [...ready.ledger, ...charges];
  const income = lines.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0);
  const expenses = -lines.filter((l) => l.amount < 0).reduce((s, l) => s + l.amount, 0);
  const report: WeeklyReport = {
    weekStart: ready.weekStart,
    weekEnd: close,
    income,
    expenses,
    net: income - expenses,
    balanceStart: ready.weekBalanceStart,
    balanceEnd: cash,
    lines,
    debtWeeks,
    penaltiesActive: penalized,
    gymPopularityPenalty: popPenalty,
    warnings,
    departures,
    ...(mergedPress ? { press: mergedPress } : {}),
  };
  return {
    ...after,
    weekStart: close,
    weekBalanceStart: cash,
    ledger: [],
    owedWages: [],
    reports: [report, ...ready.reports].slice(0, gymConfig.week.reportHistory),
    departureRisk: risk,
  };
}

export type AdvanceGymResult = {
  state: GymState;
  /** Weekly closes that happened, oldest first. */
  reports: WeeklyReport[];
  /** Ids of boxers that left the gym. */
  departures: string[];
  /** Boxer popularity added by the press department, by boxer id. */
  boxerPopularity: Record<string, number>;
};

/**
 * Let game days pass up to `toDate`: popularity decays after the grace
 * period and every completed week is closed (upkeep, salaries, debt,
 * penalties, departures). `roster` holds the gym's boxers as of `toDate`.
 *
 * A boxer only leaves if their last warning ("leaves at the next close")
 * was already visible before this advance; within one advance the warning
 * count stops at that last warning, so nobody leaves unannounced.
 */
export function advanceGym(
  state: GymState,
  toDate: string,
  roster: readonly RosterEntry[],
): AdvanceGymResult {
  const { warningWeeks } = gymConfig.departure;
  const allowed = new Set(
    Object.entries(state.departureRisk)
      .filter(([, n]) => n >= warningWeeks)
      .map(([id]) => id),
  );
  let current = state;
  let active = [...roster];
  const reports: WeeklyReport[] = [];
  const departures: string[] = [];
  const boxerPopularity: Record<string, number> = {};
  while (nextWeekClose(current) <= toDate) {
    current = settleWeek(decayTo(current, nextWeekClose(current)), active, allowed);
    const report = current.reports[0]!;
    reports.push(report);
    for (const p of report.press?.boxers ?? []) {
      boxerPopularity[p.boxerId] = round2((boxerPopularity[p.boxerId] ?? 0) + p.amount);
      active = active.map((b) =>
        b.id === p.boxerId ? { ...b, popularity: b.popularity + p.amount } : b,
      );
    }
    for (const d of report.departures) {
      departures.push(d.boxerId);
      allowed.delete(d.boxerId);
    }
    active = active.filter((b) => !departures.includes(b.id));
  }
  let final = completeConstruction(decayTo(current, toDate), toDate);
  // Construction may clear leave reasons mid-span after the last weekly settle.
  if (Object.keys(final.departureRisk).length > 0) {
    const risk: Record<string, number> = {};
    for (const [id, weeks] of Object.entries(final.departureRisk)) {
      const boxer = active.find((b) => b.id === id);
      if (!boxer) continue;
      if (departureReasons(final, boxer).length === 0) continue;
      risk[id] = weeks;
    }
    final = { ...final, departureRisk: risk };
  }
  return {
    state: final,
    reports,
    departures,
    boxerPopularity,
  };
}

/* ---------------------------------- alerts ---------------------------- */

export type GymAlert =
  | { kind: "penalizacion"; blockPurchases: boolean; popularityPerWeek: number }
  | { kind: "deuda"; debt: number; graceClosesLeft: number }
  | { kind: "aviso-deuda"; closesOn: string; total: number; cashAfter: number }
  | {
      kind: "salida";
      boxerId: string;
      boxerName: string;
      reasons: string[];
      /** Weekly closes before leaving; null while not formally warned yet. */
      weeksLeft: number | null;
    };

/** Warnings the player must see: debt, penalties and boxers about to leave. */
export function gymAlerts(state: GymState, roster: readonly RosterEntry[]): GymAlert[] {
  const alerts: GymAlert[] = [];
  const { graceWeeks, penalties } = gymConfig.debt;
  if (penaltiesActive(state)) {
    alerts.push({
      kind: "penalizacion",
      blockPurchases: penalties.blockPurchases,
      popularityPerWeek: penalties.gymPopularityPerWeek,
    });
  } else if (state.cash < 0) {
    alerts.push({
      kind: "deuda",
      debt: -state.cash,
      graceClosesLeft: Math.max(0, graceWeeks - state.debtWeeks),
    });
  } else {
    const p = projectWeek(state);
    if (p.cashAfter < 0) {
      alerts.push({
        kind: "aviso-deuda",
        closesOn: p.closesOn,
        total: p.total,
        cashAfter: p.cashAfter,
      });
    }
  }
  const { warningWeeks } = gymConfig.departure;
  for (const boxer of roster) {
    const reasons = departureReasons(state, boxer);
    if (reasons.length === 0) continue;
    const counted = state.departureRisk[boxer.id] ?? 0;
    alerts.push({
      kind: "salida",
      boxerId: boxer.id,
      boxerName: boxer.name,
      reasons,
      weeksLeft: counted === 0 ? null : Math.max(1, warningWeeks + 1 - counted),
    });
  }
  return alerts;
}

/* ----------------------------------- shop ----------------------------- */

/** Cost of the next extra slot: $price × n for the nth purchase. */
export function extraSlotPrice(state: Pick<GymState, "extraSlots">): number {
  const { price, priceStep } = gymConfig.shop.extraSlot;
  const n = state.extraSlots + 1;
  return priceStep > 0 ? priceStep * n : price * n;
}

/** Price of the next gym level, or null at the top level. */
export function nextLevelPrice(state: Pick<GymState, "level">): number | null {
  return state.level >= maxGymLevel() ? null : levelDef(state.level + 1).upgradePrice;
}

export type ShopBlock =
  | { kind: "deuda" }
  | { kind: "dinero"; missing: number }
  | { kind: "maximo"; item: "cupo" | "nivel" | "instalacion" }
  | { kind: "nivel-gym"; needed: number }
  | { kind: "popularidad"; needed: number; have: number }
  | { kind: "cupo-entrenador"; trainer: "general" | "specific" }
  | { kind: "contratado" }
  | { kind: "especialidad" }
  | { kind: "en-obras"; readyOn: string }
  | { kind: "area-requerida"; area: string };

export function shopBlockReason(block: ShopBlock): string {
  switch (block.kind) {
    case "deuda":
      return "Compras bloqueadas por deuda: cierra una semana con saldo positivo";
    case "dinero":
      return `Dinero insuficiente: faltan ${block.missing}`;
    case "maximo":
      if (block.item === "cupo") {
        return `Máximo ${gymConfig.shop.extraSlot.totalCap} cupos en total`;
      }
      return block.item === "nivel"
        ? "El gym ya está en el nivel máximo"
        : "La instalación ya está en el nivel máximo";
    case "nivel-gym":
      return `Requiere gym nivel ${block.needed}`;
    case "popularidad":
      return `Requiere popularidad del gym ${block.needed} (tienes ${Math.floor(block.have)})`;
    case "cupo-entrenador":
      return block.trainer === "general"
        ? "Ya tienes un entrenador general: despídelo o reemplázalo"
        : "No quedan cupos de entrenador específico: sube el nivel del gym o despide a uno";
    case "contratado":
      return "Ya está contratado";
    case "especialidad":
      return "Ya tienes un entrenador de esa especialidad: reemplázalo o despídelo";
    case "en-obras":
      return `En obras hasta el ${block.readyOn}`;
    case "area-requerida":
      return `Primero compra y habilita el área de ${block.area}`;
  }
}

export function purchaseBlock(state: GymState, price: number): ShopBlock | null {
  if (gymConfig.debt.penalties.blockPurchases && penaltiesActive(state)) {
    return { kind: "deuda" };
  }
  if (price > state.cash) {
    return { kind: "dinero", missing: Math.ceil(price - Math.max(0, state.cash)) };
  }
  return null;
}

/** Null when the next slot can be bought; otherwise why not. */
export function extraSlotBlock(state: GymState): ShopBlock | null {
  const { max, totalCap, fameUnlock } = gymConfig.shop.extraSlot;
  if (boxerSlots(state) >= totalCap || state.extraSlots >= max) {
    return { kind: "maximo", item: "cupo" };
  }
  if (state.popularity < fameUnlock) {
    return {
      kind: "popularidad",
      needed: fameUnlock,
      have: state.popularity,
    };
  }
  return purchaseBlock(state, extraSlotPrice(state));
}

export function upgradeBlock(state: GymState): ShopBlock | null {
  const pending = state.construction.find((j) => j.kind === "gym");
  if (pending) return { kind: "en-obras", readyOn: pending.readyOn };
  const price = nextLevelPrice(state);
  if (price === null) return { kind: "maximo", item: "nivel" };
  return purchaseBlock(state, price);
}

/** Game weeks of construction to reach gym level `targetLevel` (+1 week per level past 1). */
export function gymBuildWeeks(targetLevel: number): number {
  return Math.max(1, targetLevel - 1);
}

export function buyExtraSlot(state: GymState, date: string): SpendResult {
  const block = extraSlotBlock(state);
  if (block) return { ok: false, reason: shopBlockReason(block) };
  const paid = spendCash(state, {
    kind: "compra",
    label: "Cupo de boxeador",
    amount: extraSlotPrice(state),
    date,
  });
  if (!paid.ok) return paid;
  return { ok: true, state: { ...paid.state, extraSlots: state.extraSlots + 1 } };
}

export function upgradeGym(state: GymState, date: string): SpendResult {
  const block = upgradeBlock(state);
  if (block) return { ok: false, reason: shopBlockReason(block) };
  const level = state.level + 1;
  const paid = spendCash(state, {
    kind: "compra",
    label: `Gym nivel ${level} (en obras)`,
    amount: levelDef(level).upgradePrice,
    date,
  });
  if (!paid.ok) return paid;
  const weeks = gymBuildWeeks(level);
  const readyOn = addDays(date, weeks * gymConfig.week.days);
  return {
    ok: true,
    state: {
      ...paid.state,
      construction: [
        ...paid.state.construction,
        {
          kind: "gym",
          targetLevel: level,
          readyOn,
          label: `Gym nivel ${level}`,
        },
      ],
    },
  };
}
