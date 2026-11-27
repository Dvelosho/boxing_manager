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
    startingFacilities: z.array(
      z.object({ id: z.string(), label: z.string(), description: z.string() }),
    ),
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
        max: z.number().int().nonnegative(),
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
export type FacilityDef = GymConfig["startingFacilities"][number];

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
  | "transferencia";

/** One cash movement: positive amounts are income, negative are expenses. */
export type LedgerLine = {
  kind: LedgerKind;
  label: string;
  amount: number;
  date: string;
  boxerId?: string;
};

/** Fight salary earned by a boxer, charged at the next weekly close. */
export type OwedWage = {
  boxerId: string;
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
  facilities: string[];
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
    facilities: gymConfig.startingFacilities.map((f) => f.id),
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
  return levelSlots(state.level) + state.extraSlots;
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

export function facilityDefs(state: Pick<GymState, "facilities">): FacilityDef[] {
  return gymConfig.startingFacilities.filter((f) =>
    state.facilities.includes(f.id),
  );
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
  upkeep: number;
  wages: number;
  total: number;
  cashAfter: number;
};

/** What the next weekly close will charge with what is known today. */
export function projectWeek(state: GymState): WeekProjection {
  const upkeep = weeklyUpkeep(state);
  const wages = state.owedWages.reduce((s, w) => s + w.amount, 0);
  return {
    closesOn: nextWeekClose(state),
    upkeep,
    wages,
    total: upkeep + wages,
    cashAfter: state.cash - upkeep - wages,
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

function settleWeek(
  state: GymState,
  roster: readonly RosterEntry[],
  departuresAllowed: ReadonlySet<string>,
): GymState {
  const close = nextWeekClose(state);
  const upkeep = weeklyUpkeep(state);
  const charges: LedgerLine[] = [
    { kind: "mantencion", label: `Mantención gym nivel ${state.level}`, amount: -upkeep, date: close },
    ...state.owedWages.map(
      (w): LedgerLine => ({
        kind: "sueldo",
        label: `Sueldo de ${w.boxerName}`,
        amount: -w.amount,
        date: close,
        boxerId: w.boxerId,
      }),
    ),
  ];
  const cash = state.cash + charges.reduce((s, l) => s + l.amount, 0);
  const debtWeeks = cash < 0 ? state.debtWeeks + 1 : 0;
  const penalized = penaltiesActive({ debtWeeks });
  const popPenalty = penalized ? gymConfig.debt.penalties.gymPopularityPerWeek : 0;
  const after: GymState = {
    ...state,
    cash,
    debtWeeks,
    popularity: clampGymPopularity(state.popularity - popPenalty),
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

  const lines = [...state.ledger, ...charges];
  const income = lines.filter((l) => l.amount > 0).reduce((s, l) => s + l.amount, 0);
  const expenses = -lines.filter((l) => l.amount < 0).reduce((s, l) => s + l.amount, 0);
  const report: WeeklyReport = {
    weekStart: state.weekStart,
    weekEnd: close,
    income,
    expenses,
    net: income - expenses,
    balanceStart: state.weekBalanceStart,
    balanceEnd: cash,
    lines,
    debtWeeks,
    penaltiesActive: penalized,
    gymPopularityPenalty: popPenalty,
    warnings,
    departures,
  };
  return {
    ...after,
    weekStart: close,
    weekBalanceStart: cash,
    ledger: [],
    owedWages: [],
    reports: [report, ...state.reports].slice(0, gymConfig.week.reportHistory),
    departureRisk: risk,
  };
}

export type AdvanceGymResult = {
  state: GymState;
  /** Weekly closes that happened, oldest first. */
  reports: WeeklyReport[];
  /** Ids of boxers that left the gym. */
  departures: string[];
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
  while (nextWeekClose(current) <= toDate) {
    current = settleWeek(decayTo(current, nextWeekClose(current)), active, allowed);
    const report = current.reports[0]!;
    reports.push(report);
    for (const d of report.departures) {
      departures.push(d.boxerId);
      allowed.delete(d.boxerId);
    }
    active = active.filter((b) => !departures.includes(b.id));
  }
  return { state: decayTo(current, toDate), reports, departures };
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

export function extraSlotPrice(state: Pick<GymState, "extraSlots">): number {
  const { price, priceStep } = gymConfig.shop.extraSlot;
  return price + priceStep * state.extraSlots;
}

/** Price of the next gym level, or null at the top level. */
export function nextLevelPrice(state: Pick<GymState, "level">): number | null {
  return state.level >= maxGymLevel() ? null : levelDef(state.level + 1).upgradePrice;
}

export type ShopBlock =
  | { kind: "deuda" }
  | { kind: "dinero"; missing: number }
  | { kind: "maximo"; item: "cupo" | "nivel" };

export function shopBlockReason(block: ShopBlock): string {
  switch (block.kind) {
    case "deuda":
      return "Compras bloqueadas por deuda: cierra una semana con saldo positivo";
    case "dinero":
      return `Dinero insuficiente: faltan ${block.missing}`;
    case "maximo":
      return block.item === "cupo"
        ? `Máximo ${gymConfig.shop.extraSlot.max} cupos comprados: sube el nivel del gym`
        : "El gym ya está en el nivel máximo";
  }
}

function purchaseBlock(state: GymState, price: number): ShopBlock | null {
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
  if (state.extraSlots >= gymConfig.shop.extraSlot.max) {
    return { kind: "maximo", item: "cupo" };
  }
  return purchaseBlock(state, extraSlotPrice(state));
}

export function upgradeBlock(state: GymState): ShopBlock | null {
  const price = nextLevelPrice(state);
  if (price === null) return { kind: "maximo", item: "nivel" };
  return purchaseBlock(state, price);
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
    label: `Gym nivel ${level}`,
    amount: levelDef(level).upgradePrice,
    date,
  });
  if (!paid.ok) return paid;
  return { ok: true, state: { ...paid.state, level } };
}
