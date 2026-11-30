import { z } from "zod";
import knockdownEventsJson from "../data/knockdownEvents.json" with { type: "json" };
import { tuningCatalog } from "./catalog.js";
import type { Phase } from "./phase.js";
import type { RNG } from "./rng.js";
import {
  KnockdownRulesSchema,
  type Action,
  type FighterState,
  type GameEvent,
  type GetupType,
  type KnockdownRules,
  type KnockdownType,
} from "./types.js";

export type { KnockdownType, GetupType };

export type KnockdownResult = {
  knockedDown: boolean;
  type: KnockdownType | null;
  threshold: number;
  roundDamage: number;
  events: GameEvent[];
  countDurationTicks: number;
  getupPenalty: number;
};

export type GetupResult = {
  type: GetupType;
  success: boolean;
  isKO: boolean;
  attemptsRemaining: number;
  events: GameEvent[];
};

/** Snapshot of standing-room bar state for UI / telemetry. */
export type StandingRoomSnapshot = {
  /** Full threshold capacity (vitalidad + fuerza + resistencia). */
  threshold: number;
  /** Current accumulated round damage (includes residual floor). */
  roundDamage: number;
  /** Permanent fight-long residual floor. */
  residual: number;
  /** Remaining standing room before knockdown (threshold − roundDamage). */
  remaining: number;
  /** 1 = full bar at capacity; 0 = knockdown. */
  ratio: number;
};

const KnockdownEventEntrySchema = z.object({
  highlight: z.enum(["critical", "major", "epic"]),
  templates: z.array(z.string()).min(1),
  countDurationMod: z.number().optional(),
  getupPenalty: z.number().optional(),
});

const KnockdownEventsFileSchema = z.object({
  version: z.string(),
  knockdownEvents: z.record(KnockdownEventEntrySchema),
});

const knockdownEventsCatalog =
  KnockdownEventsFileSchema.parse(knockdownEventsJson);

const KD_EVENT_KEY: Record<KnockdownType, string> = {
  HARD: "KNOCKDOWN_HARD",
  BODYSHOT: "KNOCKDOWN_BODYSHOT",
  SLIP: "KNOCKDOWN_SLIP",
  CLEAN: "KNOCKDOWN_CLEAN",
};

const GETUP_EVENT_KEY: Record<GetupType, string> = {
  EASY: "GETUP_EASY",
  HEROIC: "GETUP_HEROIC",
  STRUGGLE: "GETUP_STRUGGLE",
  FAILED: "FAILED_GETUP",
};

function defaultRules(): KnockdownRules {
  const raw = tuningCatalog.combat.knockdownRules;
  if (raw) return KnockdownRulesSchema.parse(raw);
  return KnockdownRulesSchema.parse({});
}

export function resolveKnockdownRules(
  override?: Partial<KnockdownRules> | null,
): KnockdownRules {
  const base = defaultRules();
  if (!override) return base;
  return KnockdownRulesSchema.parse({ ...base, ...override });
}

function primaryOf(
  fighter: FighterState,
  key: "fuerza" | "agilidad" | "vitalidad",
): number {
  return fighter.primaries?.[key] ?? 0;
}

/**
 * Threshold scales with resistencia, vitalidad and fuerza:
 * tougher / harder-hitting frames absorb more round damage before falling.
 */
export function calculateRoundDamageThreshold(
  fighter: FighterState,
  rules?: KnockdownRules,
): number {
  const r = rules ?? resolveKnockdownRules();
  const vitalidad = primaryOf(fighter, "vitalidad");
  const fuerza = primaryOf(fighter, "fuerza");
  const raw =
    r.baseThreshold +
    fighter.stats.resistencia * r.resistenciaCoefficient +
    vitalidad * r.vitalidadCoefficient +
    fuerza * r.fuerzaCoefficient;
  return Math.min(r.maxThreshold, Math.max(r.minThreshold, raw));
}

/** Cap residual so the standing bar never collapses entirely from wear alone. */
export function clampFightResidual(
  residual: number,
  threshold: number,
  rules?: KnockdownRules,
): number {
  const r = rules ?? resolveKnockdownRules();
  const cap = threshold * r.residualMaxFraction;
  return Math.max(0, Math.min(cap, residual));
}

/**
 * Standing-room bar: full at round start (minus residual floor), depletes
 * as roundDamage accumulates, hits 0 → knockdown.
 */
export function getStandingRoom(
  fighter: FighterState,
  rules?: KnockdownRules,
): StandingRoomSnapshot {
  const r = rules ?? resolveKnockdownRules();
  const threshold =
    fighter.roundDamageThreshold > 0
      ? fighter.roundDamageThreshold
      : calculateRoundDamageThreshold(fighter, r);
  const residual = clampFightResidual(
    fighter.fightResidualDamage ?? 0,
    threshold,
    r,
  );
  const roundDamage = Math.max(fighter.roundDamage ?? 0, residual);
  const remaining = Math.max(0, threshold - roundDamage);
  const ratio = threshold > 0 ? remaining / threshold : 0;
  return { threshold, roundDamage, residual, remaining, ratio };
}

export function accumulateRoundDamage(
  fighter: FighterState,
  damage: number,
  rules?: KnockdownRules,
): void {
  const r = rules ?? resolveKnockdownRules();
  if (
    fighter.roundDamageThreshold === undefined ||
    fighter.roundDamageThreshold <= 0
  ) {
    fighter.roundDamageThreshold = calculateRoundDamageThreshold(fighter, r);
  }
  const residual = clampFightResidual(
    fighter.fightResidualDamage ?? 0,
    fighter.roundDamageThreshold,
    r,
  );
  fighter.roundDamage =
    Math.max(fighter.roundDamage ?? 0, residual) + Math.max(0, damage);
}

function pickTemplate(
  templates: string[],
  rng: RNG,
  vars: Record<string, string>,
): string {
  const idx = Math.floor(rng.next() * templates.length);
  let text = templates[Math.min(idx, templates.length - 1)] ?? templates[0]!;
  for (const [k, v] of Object.entries(vars)) {
    text = text.replaceAll(`{${k}}`, v);
  }
  return text;
}

function classifyKnockdownType(
  fighter: FighterState,
  damage: number,
  action: Action | undefined,
  rules: KnockdownRules,
  rng: RNG,
): KnockdownType {
  const threshold = fighter.roundDamageThreshold || rules.baseThreshold;
  if (damage >= threshold * rules.hardDamageRatio) {
    return "HARD";
  }
  if (
    action?.category &&
    rules.bodyshotCategories.includes(action.category) &&
    rng.next() < 0.55
  ) {
    return "BODYSHOT";
  }
  const roll = rng.next();
  if (roll < 0.25) return "SLIP";
  return "CLEAN";
}

function applyResidualFromKnockdown(
  fighter: FighterState,
  type: KnockdownType,
  rules: KnockdownRules,
): number {
  const threshold =
    fighter.roundDamageThreshold > 0
      ? fighter.roundDamageThreshold
      : calculateRoundDamageThreshold(fighter, rules);
  let add = rules.residualPerKnockdown;
  if (type === "HARD") add *= rules.residualHardMultiplier;
  else if (type === "BODYSHOT") add *= 1.15;
  else if (type === "SLIP") add *= 0.6;

  const next = clampFightResidual(
    (fighter.fightResidualDamage ?? 0) + add,
    threshold,
    rules,
  );
  fighter.fightResidualDamage = next;
  fighter.getupPenalty =
    (fighter.getupPenalty ?? 0) + rules.residualGetupPenalty;
  return next;
}

/**
 * After a successful getup, refill the standing bar down to the residual floor
 * (never above full capacity; never below permanent fight wear).
 */
export function applyGetupStandingReset(
  fighter: FighterState,
  rules?: KnockdownRules,
): StandingRoomSnapshot {
  const r = rules ?? resolveKnockdownRules();
  if (fighter.roundDamageThreshold <= 0) {
    fighter.roundDamageThreshold = calculateRoundDamageThreshold(fighter, r);
  }
  const residual = clampFightResidual(
    fighter.fightResidualDamage ?? 0,
    fighter.roundDamageThreshold,
    r,
  );
  fighter.fightResidualDamage = residual;
  fighter.roundDamage = residual;
  return getStandingRoom(fighter, r);
}

/**
 * When accumulated round damage crosses the threshold, trigger a knockdown.
 * Mutates fighter into a downed state and seeds getup attempts.
 */
export function checkRoundKnockdown(
  fighter: FighterState,
  opts: {
    damage: number;
    attackerId: string;
    action?: Action;
    rng: RNG;
    tick: number;
    phase?: Phase | string;
    rules?: KnockdownRules;
  },
): KnockdownResult {
  const rules = resolveKnockdownRules(opts.rules);
  const threshold =
    fighter.roundDamageThreshold > 0
      ? fighter.roundDamageThreshold
      : calculateRoundDamageThreshold(fighter, rules);
  fighter.roundDamageThreshold = threshold;

  const empty: KnockdownResult = {
    knockedDown: false,
    type: null,
    threshold,
    roundDamage: fighter.roundDamage,
    events: [],
    countDurationTicks: rules.countDurationTicks,
    getupPenalty: 0,
  };

  if (fighter.isDown) return empty;
  if ((fighter.preventKnockdownTicks ?? 0) > 0) return empty;
  if (fighter.roundDamage < threshold) return empty;

  const type = classifyKnockdownType(
    fighter,
    opts.damage,
    opts.action,
    rules,
    opts.rng,
  );
  const eventKey = KD_EVENT_KEY[type];
  const catalog = knockdownEventsCatalog.knockdownEvents[eventKey]!;
  const message = pickTemplate(catalog.templates, opts.rng, {
    defender: fighter.id,
    attacker: opts.attackerId,
    fighter: fighter.id,
  });

  const countDurationTicks = Math.max(
    1,
    Math.round(rules.countDurationTicks * (catalog.countDurationMod ?? 1)),
  );
  const getupPenalty = catalog.getupPenalty ?? 0;

  fighter.isDown = true;
  fighter.cannotAttack = true;
  fighter.downTicks = 0;
  fighter.getupAttemptsRemaining = rules.maxGetupAttempts;
  fighter.getupRolls = 0;
  fighter.knockdownsThisRound = (fighter.knockdownsThisRound ?? 0) + 1;
  fighter.knockdownsTotal = (fighter.knockdownsTotal ?? 0) + 1;
  fighter.lastKnockdownEvent = type;
  fighter.getupPenalty = (fighter.getupPenalty ?? 0) + getupPenalty;
  // Consume threshold so a second KD needs fresh accumulation (partial reset)
  fighter.roundDamage = Math.max(0, fighter.roundDamage - threshold);
  const residual = applyResidualFromKnockdown(fighter, type, rules);
  // Keep residual floor after the partial consume
  fighter.roundDamage = Math.max(fighter.roundDamage, residual);

  const standing = getStandingRoom(fighter, rules);

  const event: GameEvent = {
    type: "KNOCKDOWN",
    tick: opts.tick,
    target: fighter.id,
    highlight: catalog.highlight,
    category: "knockdown",
    phase: opts.phase !== undefined ? String(opts.phase) : undefined,
    data: {
      knockdownType: type,
      eventId: eventKey,
      message,
      attackerId: opts.attackerId,
      actionId: opts.action?.id,
      threshold,
      knockdownsThisRound: fighter.knockdownsThisRound,
      getupAttemptsRemaining: fighter.getupAttemptsRemaining,
      countDurationTicks,
      getupPenalty,
      fightResidualDamage: residual,
      standingRoom: standing.remaining,
      standingRatio: standing.ratio,
    },
  };

  return {
    knockedDown: true,
    type,
    threshold,
    roundDamage: fighter.roundDamage,
    events: [event],
    countDurationTicks,
    getupPenalty,
  };
}

/**
 * Attempt to stand after a knockdown.
 * Success chances: 85% / 55% / 35% by attempt index (tuning.getupChances),
 * reduced by fighter.getupPenalty. Exhausted attempts → KO.
 */
export function attemptGetup(
  fighter: FighterState,
  opts: {
    rng: RNG;
    tick: number;
    phase?: Phase | string;
    rules?: KnockdownRules;
  },
): GetupResult {
  const rules = resolveKnockdownRules(opts.rules);
  const events: GameEvent[] = [];
  const attemptIndex = fighter.getupRolls ?? 0;
  const chances = rules.getupChances;
  const baseChance =
    chances[Math.min(attemptIndex, chances.length - 1)] ??
    chances[chances.length - 1] ??
    0;
  const chance = Math.max(0, baseChance - (fighter.getupPenalty ?? 0));

  fighter.getupRolls = attemptIndex + 1;

  const pushFailed = (isKO: boolean, remaining: number, roll: number) => {
    const catalog = knockdownEventsCatalog.knockdownEvents.FAILED_GETUP!;
    const message = pickTemplate(catalog.templates, opts.rng, {
      fighter: fighter.id,
    });
    events.push({
      type: isKO ? "KO" : "getup",
      tick: opts.tick,
      target: fighter.id,
      highlight: catalog.highlight,
      category: "getup",
      phase: opts.phase !== undefined ? String(opts.phase) : undefined,
      data: {
        getupType: "FAILED",
        eventId: "FAILED_GETUP",
        message,
        attemptsRemaining: remaining,
        chance,
        roll,
      },
    });
  };

  if ((fighter.getupAttemptsRemaining ?? 0) <= 0) {
    pushFailed(true, 0, 0);
    return {
      type: "FAILED",
      success: false,
      isKO: true,
      attemptsRemaining: 0,
      events,
    };
  }

  const roll = opts.rng.next();
  const success = roll < chance;

  if (!success) {
    fighter.getupAttemptsRemaining = Math.max(
      0,
      (fighter.getupAttemptsRemaining ?? 1) - 1,
    );
    const remaining = fighter.getupAttemptsRemaining;
    const isKO = remaining <= 0;
    pushFailed(isKO, remaining, roll);
    return {
      type: "FAILED",
      success: false,
      isKO,
      attemptsRemaining: remaining,
      events,
    };
  }

  // Classify successful getup quality from leftover roll margin
  const margin = chance > 0 ? roll / chance : 0;
  let type: GetupType;
  if (margin < 0.35) type = "EASY";
  else if (margin < 0.7) type = "HEROIC";
  else type = "STRUGGLE";

  const eventKey = GETUP_EVENT_KEY[type];
  const catalog = knockdownEventsCatalog.knockdownEvents[eventKey]!;
  const message = pickTemplate(catalog.templates, opts.rng, {
    fighter: fighter.id,
  });

  fighter.isDown = false;
  fighter.cannotAttack = false;
  fighter.downTicks = 0;
  fighter.staggerTicks = Math.max(fighter.staggerTicks, 8);
  fighter.equilibrium = Math.max(
    fighter.equilibrium,
    fighter.equilibriumMax * 0.4,
  );

  const standing = applyGetupStandingReset(fighter, rules);

  events.push({
    type: "getup",
    tick: opts.tick,
    target: fighter.id,
    highlight: catalog.highlight,
    category: "getup",
    phase: opts.phase !== undefined ? String(opts.phase) : undefined,
    data: {
      getupType: type,
      eventId: eventKey,
      message,
      attemptsRemaining: fighter.getupAttemptsRemaining,
      chance,
      roll,
      fightResidualDamage: standing.residual,
      standingRoom: standing.remaining,
      standingRatio: standing.ratio,
    },
  });
  // Describes the post-get-up wobble set above (cannot attack meanwhile);
  // no RNG, no state change.
  events.push({
    type: "STAGGER",
    tick: opts.tick,
    target: fighter.id,
    highlight: "none",
    category: "getup",
    phase: opts.phase !== undefined ? String(opts.phase) : undefined,
    data: { reason: "getup", staggerTicks: fighter.staggerTicks },
  });

  return {
    type,
    success: true,
    isKO: false,
    attemptsRemaining: fighter.getupAttemptsRemaining ?? 0,
    events,
  };
}

/**
 * Clear per-round knockdown accumulators (call at round start / after rest).
 * Keeps fightResidualDamage — the standing bar starts from that floor.
 */
export function resetRoundAccumulators(
  fighter: FighterState,
  rules?: KnockdownRules,
): void {
  const r = resolveKnockdownRules(rules);
  fighter.roundDamageThreshold = calculateRoundDamageThreshold(fighter, r);
  const residual = clampFightResidual(
    fighter.fightResidualDamage ?? 0,
    fighter.roundDamageThreshold,
    r,
  );
  fighter.fightResidualDamage = residual;
  fighter.roundDamage = residual;
  fighter.knockdownsThisRound = 0;
  fighter.getupAttemptsRemaining = r.maxGetupAttempts;
  fighter.isDown = false;
  fighter.downTicks = 0;
  fighter.getupRolls = 0;
  fighter.lastKnockdownEvent = null;
  fighter.cannotAttack = false;
  // Keep getupPenalty across rounds — cumulative wear makes later getups harder
  fighter.preventKnockdownTicks = 0;
}
