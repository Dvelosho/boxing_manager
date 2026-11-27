/**
 * Career economy: money, fight prizes, popularity and its decay.
 *
 * Pure and deterministic (no rng here, no clock): time only enters through
 * the game dates passed in. Every number lives in data/economy.json.
 */

import { z } from "zod";
import economyJson from "../data/economy.json" with { type: "json" };
import {
  emptySponsorship,
  expireContracts,
  pushEnded,
  settleContracts,
  type FightMethod,
  type FightOutcome,
  type SponsorPayout,
  type SponsorshipState,
} from "./sponsors.js";
import { daysBetween } from "./training.js";
import type { FighterProfile, MatchEventType } from "./types.js";

const EconomyConfigSchema = z.object({
  version: z.string(),
  money: z.object({ initialBalance: z.number().int().nonnegative() }),
  popularity: z.object({
    initial: z.number().nonnegative(),
    min: z.number(),
    max: z.number().positive(),
    win: z.object({
      base: z.number(),
      koBonus: z.number(),
      rivalDiffFactor: z.number(),
      rivalDiffMin: z.number(),
      rivalDiffMax: z.number(),
    }),
    loss: z.object({
      base: z.number(),
      rivalDiffFactor: z.number(),
      rivalDiffMin: z.number(),
      rivalDiffMax: z.number(),
      minLoss: z.number().nonnegative(),
    }),
    draw: z.object({ base: z.number() }),
    decay: z.object({
      graceDays: z.number().int().nonnegative(),
      perDay: z.number().nonnegative(),
    }),
  }),
  rating: z.object({
    statsWeight: z.number().nonnegative(),
    skillsWeight: z.number().nonnegative(),
  }),
  rivalLevels: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        minRating: z.number(),
        basePrize: z.number().nonnegative(),
      }),
    )
    .min(1),
  prize: z.object({
    eventTypeMult: z.record(z.string(), z.number().nonnegative()),
    popularityMult: z.object({
      perPoint: z.number().nonnegative(),
      max: z.number().positive(),
    }),
    loserFraction: z.number().min(0).max(1),
    drawFraction: z.number().min(0).max(1),
    koBonusMult: z.number().positive(),
  }),
  specialEvents: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      description: z.string(),
      eventType: z.enum(["friendly", "ranking"]),
      rounds: z.number().int().positive(),
      minPopularity: z.number().nonnegative().optional(),
      maxPopularity: z.number().nonnegative().optional(),
      fixedPrize: z.number().int().nonnegative(),
      loserPrize: z.number().int().nonnegative(),
      popularityBonus: z.number(),
    }),
  ),
});

export type EconomyConfig = z.infer<typeof EconomyConfigSchema>;
export type SpecialEventDef = EconomyConfig["specialEvents"][number];
export type RivalLevel = EconomyConfig["rivalLevels"][number];

export const economyConfig: EconomyConfig =
  EconomyConfigSchema.parse(economyJson);

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/* --------------------------------- money ------------------------------ */

export function initialBalance(): number {
  return economyConfig.money.initialBalance;
}

export function initialPopularity(): number {
  return economyConfig.popularity.initial;
}

/** Add money; the balance never drops below zero. */
export function creditMoney(balance: number, amount: number): number {
  return Math.max(0, Math.floor(balance + Math.max(0, amount)));
}

export type SpendResult =
  | { ok: true; balance: number }
  | { ok: false; reason: string };

export function spendMoney(balance: number, cost: number): SpendResult {
  if (cost < 0) return { ok: false, reason: "Costo inválido" };
  if (cost > balance) {
    return {
      ok: false,
      reason: `Dinero insuficiente: cuesta ${cost} y tienes ${Math.max(0, Math.floor(balance))}`,
    };
  }
  return { ok: true, balance: balance - cost };
}

/* ------------------------------ special events ------------------------ */

export function listSpecialEvents(): SpecialEventDef[] {
  return economyConfig.specialEvents;
}

export function getSpecialEvent(id: string): SpecialEventDef | undefined {
  return economyConfig.specialEvents.find((e) => e.id === id);
}

/** Null when the boxer may enter; otherwise the reason (Spanish). */
export function specialEventBlock(
  id: string,
  popularity: number,
): string | null {
  const ev = getSpecialEvent(id);
  if (!ev) return "Evento desconocido";
  if (ev.minPopularity !== undefined && popularity < ev.minPopularity) {
    return `Requiere popularidad ${ev.minPopularity}`;
  }
  if (ev.maxPopularity !== undefined && popularity > ev.maxPopularity) {
    return `Solo para boxeadores con popularidad hasta ${ev.maxPopularity}`;
  }
  return null;
}

/* --------------------------------- rating ----------------------------- */

/** Rival strength 0–100: weighted mean of base stats and known skills. */
export function fighterRating(
  fighter: Pick<FighterProfile, "baseStats" | "skills">,
): number {
  const stats = [
    fighter.baseStats.fuerza,
    fighter.baseStats.agilidad,
    fighter.baseStats.vitalidad,
  ];
  const statsAvg = stats.reduce((a, b) => a + b, 0) / stats.length;
  const skills = Object.values(fighter.skills);
  const skillsAvg =
    skills.length > 0 ? skills.reduce((a, b) => a + b, 0) / skills.length : 0;
  const { statsWeight, skillsWeight } = economyConfig.rating;
  const total = statsWeight + skillsWeight;
  return round2((statsAvg * statsWeight + skillsAvg * skillsWeight) / total);
}

export function rivalLevel(rating: number): RivalLevel {
  const levels = [...economyConfig.rivalLevels].sort(
    (a, b) => a.minRating - b.minRating,
  );
  let best = levels[0]!;
  for (const level of levels) if (rating >= level.minRating) best = level;
  return best;
}

/* -------------------------------- popularity -------------------------- */

export function clampPopularity(value: number): number {
  const { min, max } = economyConfig.popularity;
  return round2(clamp(value, min, max));
}

/**
 * Popularity lost over `days` that start `daysSinceFight` days after the last
 * fight: only the days beyond the grace period decay.
 */
export function popularityDecay(daysSinceFight: number, days: number): number {
  const { graceDays, perDay } = economyConfig.popularity.decay;
  const start = Math.max(0, daysSinceFight);
  const end = start + Math.max(0, days);
  const decayDays = Math.max(0, end - Math.max(graceDays, start));
  return round2(decayDays * perDay);
}

export type PopularityChangeInput = {
  outcome: FightOutcome;
  method: FightMethod;
  popularity: number;
  rivalPopularity: number;
  /** Extra popularity of a special event (win, loss or draw). */
  eventBonus?: number;
};

/** Popularity delta of a fight (before clamping to the 0–100 range). */
export function popularityChange(input: PopularityChangeInput): number {
  const cfg = economyConfig.popularity;
  const diff = input.rivalPopularity - input.popularity;
  const bonus = input.eventBonus ?? 0;
  let delta: number;
  if (input.outcome === "win") {
    const rival = clamp(
      diff * cfg.win.rivalDiffFactor,
      cfg.win.rivalDiffMin,
      cfg.win.rivalDiffMax,
    );
    delta =
      cfg.win.base + (input.method === "ko" ? cfg.win.koBonus : 0) + rival;
  } else if (input.outcome === "loss") {
    const rival = clamp(
      -diff * cfg.loss.rivalDiffFactor,
      cfg.loss.rivalDiffMin,
      cfg.loss.rivalDiffMax,
    );
    delta = -Math.max(cfg.loss.minLoss, cfg.loss.base + rival);
  } else {
    delta = cfg.draw.base;
  }
  return round2(delta + bonus);
}

/* --------------------------------- prize ------------------------------ */

export type PrizeInput = {
  outcome: FightOutcome;
  method: FightMethod;
  eventType: MatchEventType;
  specialEventId?: string;
  popularity: number;
  rivalRating: number;
};

export type PrizeBreakdown = {
  amount: number;
  fixed: boolean;
  specialEventId?: string;
  levelId?: string;
  levelLabel?: string;
  base?: number;
  eventTypeMult?: number;
  popularityMult?: number;
  koBonus?: boolean;
  /** Share of the winner's purse paid to this result (1 win, fraction else). */
  share: number;
};

export function popularityPrizeMult(popularity: number): number {
  const { perPoint, max } = economyConfig.prize.popularityMult;
  return round2(Math.min(max, 1 + Math.max(0, popularity) * perPoint));
}

/**
 * Purse of a fight. Special events pay a fixed amount; regular fights pay
 * `base(rival level) × event-type factor × popularity factor`, with a KO
 * bonus for the winner and a fraction for the loser (or a draw).
 */
export function fightPrize(input: PrizeInput): PrizeBreakdown {
  const prize = economyConfig.prize;
  const special = input.specialEventId
    ? getSpecialEvent(input.specialEventId)
    : undefined;
  if (special) {
    const amount =
      input.outcome === "win"
        ? special.fixedPrize
        : input.outcome === "loss"
          ? special.loserPrize
          : Math.round((special.fixedPrize + special.loserPrize) / 2);
    return {
      amount,
      fixed: true,
      specialEventId: special.id,
      share: special.fixedPrize > 0 ? amount / special.fixedPrize : 0,
    };
  }
  const level = rivalLevel(input.rivalRating);
  const eventTypeMult = prize.eventTypeMult[input.eventType] ?? 1;
  const popularityMult = popularityPrizeMult(input.popularity);
  const koBonus = input.outcome === "win" && input.method === "ko";
  const share =
    input.outcome === "win"
      ? 1
      : input.outcome === "loss"
        ? prize.loserFraction
        : prize.drawFraction;
  const winnerPurse =
    level.basePrize *
    eventTypeMult *
    popularityMult *
    (koBonus ? prize.koBonusMult : 1);
  return {
    amount: Math.round(winnerPurse * share),
    fixed: false,
    levelId: level.id,
    levelLabel: level.label,
    base: level.basePrize,
    eventTypeMult,
    popularityMult,
    koBonus,
    share,
  };
}

/* ----------------------------- boxer economy -------------------------- */

export type EconomyState = {
  money: number;
  popularity: number;
  /** Game date of the last fight (or when the boxer was created). */
  lastFightDate: string;
  sponsorship: SponsorshipState;
};

export function initialEconomy(gameDate: string): EconomyState {
  return {
    money: initialBalance(),
    popularity: initialPopularity(),
    lastFightDate: gameDate,
    sponsorship: emptySponsorship(),
  };
}

/**
 * Let game days pass: popularity decays after the grace period without
 * fights and contracts expire. Advancing is split-invariant (two partial
 * advances equal one long one).
 */
export function advanceEconomy(
  state: EconomyState,
  fromDate: string,
  toDate: string,
): EconomyState {
  const days = daysBetween(fromDate, toDate);
  if (days <= 0) return state;
  const decay = popularityDecay(
    daysBetween(state.lastFightDate, fromDate),
    days,
  );
  const expired = expireContracts(
    state.sponsorship.contracts,
    toDate,
    state.lastFightDate,
  );
  return {
    ...state,
    popularity: clampPopularity(state.popularity - decay),
    sponsorship: {
      ...state.sponsorship,
      contracts: expired.contracts,
      ended: pushEnded(state.sponsorship.ended, expired.ended),
    },
  };
}

export type FightEconomyInput = {
  date: string;
  outcome: FightOutcome;
  method: FightMethod;
  eventType: MatchEventType;
  specialEventId?: string;
  rivalPopularity: number;
  rivalRating: number;
};

export type FightEconomyReport = {
  outcome: FightOutcome;
  method: FightMethod;
  prize: PrizeBreakdown;
  sponsorPayouts: SponsorPayout[];
  sponsorTotal: number;
  /** Prize plus sponsors. */
  totalIncome: number;
  popularityBefore: number;
  popularityAfter: number;
  popularityDelta: number;
  moneyBefore: number;
  moneyAfter: number;
};

/** Apply a finished fight: purse, sponsor pay and popularity. */
export function resolveFightEconomy(
  state: EconomyState,
  fight: FightEconomyInput,
): { state: EconomyState; report: FightEconomyReport } {
  const special = fight.specialEventId
    ? getSpecialEvent(fight.specialEventId)
    : undefined;
  const prize = fightPrize({
    outcome: fight.outcome,
    method: fight.method,
    eventType: fight.eventType,
    ...(fight.specialEventId ? { specialEventId: fight.specialEventId } : {}),
    popularity: state.popularity,
    rivalRating: fight.rivalRating,
  });
  const settled = settleContracts(state.sponsorship.contracts, {
    outcome: fight.outcome,
    method: fight.method,
    popularity: state.popularity,
  });
  const popularityAfter = clampPopularity(
    state.popularity +
      popularityChange({
        outcome: fight.outcome,
        method: fight.method,
        popularity: state.popularity,
        rivalPopularity: fight.rivalPopularity,
        eventBonus: special?.popularityBonus ?? 0,
      }),
  );
  const totalIncome = prize.amount + settled.total;
  const money = creditMoney(state.money, totalIncome);
  return {
    state: {
      money,
      popularity: popularityAfter,
      lastFightDate: fight.date,
      sponsorship: { ...state.sponsorship, contracts: settled.contracts },
    },
    report: {
      outcome: fight.outcome,
      method: fight.method,
      prize,
      sponsorPayouts: settled.payouts,
      sponsorTotal: settled.total,
      totalIncome,
      popularityBefore: state.popularity,
      popularityAfter,
      popularityDelta: round2(popularityAfter - state.popularity),
      moneyBefore: state.money,
      moneyAfter: money,
    },
  };
}
