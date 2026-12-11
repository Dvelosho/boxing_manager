import { z } from "zod";

import {
  canonicalActionIdOrNull,
  canonicalizeSkills,
} from "./actionAliases.js";

export {
  ACTION_ID_ALIASES,
  actionIdFamily,
  canonicalActionId,
  canonicalActionIdOrNull,
  canonicalizeSkills,
} from "./actionAliases.js";

/**
 * Catalog keys are string slugs (see packages/sim-core/data/*.json).
 */
export type CatalogId = string;

/** Combat stance / postura (e.g. orthodox, southpaw, peekaboo). */
export type StanceId = CatalogId;

/** Guard / guardia (e.g. alta, media, baja, flexible). */
export type GuardId = CatalogId;

/** Action / golpe catalog id (e.g. jab, cross, hook). */
export type ActionId = CatalogId;

/** Fighting style id (e.g. estilista, fajador). */
export type StyleId = CatalogId;

/** Primary allocation (FUE / AGI / VIT). */
export const PrimaryStatsSchema = z.object({
  fuerza: z.number().min(0),
  agilidad: z.number().min(0),
  vitalidad: z.number().min(0),
});
export type PrimaryStats = z.infer<typeof PrimaryStatsSchema>;

/**
 * Derived secondary combat stats (Spanish keys match styles.json / formulas).
 */
export const FighterStatsSchema = z.object({
  daño: z.number(),
  defensa: z.number(),
  velocidad: z.number(),
  equilibrio: z.number(),
  resistencia: z.number(),
  energia: z.number(),
});
export type FighterStats = z.infer<typeof FighterStatsSchema>;

export const KnockdownTypeSchema = z.enum([
  "HARD",
  "BODYSHOT",
  "SLIP",
  "CLEAN",
]);
export type KnockdownType = z.infer<typeof KnockdownTypeSchema>;

export const GetupTypeSchema = z.enum([
  "EASY",
  "HEROIC",
  "STRUGGLE",
  "FAILED",
]);
export type GetupType = z.infer<typeof GetupTypeSchema>;

export const GameEventHighlightSchema = z.enum([
  "none",
  "phase",
  "major",
  "critical",
  "epic",
  "knockdown",
  "getup",
]);
export type GameEventHighlight = z.infer<typeof GameEventHighlightSchema>;

export const GameEventCategorySchema = z.enum([
  "combat",
  "phase",
  "knockdown",
  "getup",
  "system",
  "info",
]);
export type GameEventCategory = z.infer<typeof GameEventCategorySchema>;

/**
 * Runtime fighter state for a bout.
 * - hp / energy / equilibrium (+ maxes): live vitals (see data/tuning.json)
 * - stance / guard: current Postura / Guardia catalog ids
 * - style: fighting style catalog id
 * - stats: derived secondaries
 */
export const FighterStateSchema = z.object({
  id: z.string().min(1),
  hp: z.number().min(0),
  hpMax: z.number().positive(),
  energy: z.number().min(0),
  energyMax: z.number().positive(),
  equilibrium: z.number().min(0),
  equilibriumMax: z.number().positive(),
  stance: z.string().min(1),
  guard: z.string().min(1),
  style: z.string().default(""),
  stats: FighterStatsSchema,
  primaries: PrimaryStatsSchema.optional(),
  /** Current evasion chance subtracted from attacker accuracy. */
  evasion: z.number().default(0),
  /** Last defensive/movement action id (move matchups). */
  lastDefenseId: z.string().nullable().default(null),
  /** Accuracy penalty from fatigue (subtracted from hit chance). */
  fatiguePenalty: z.number().default(0),
  /** High-guard active → mitigation bonus. */
  guarding: z.boolean().default(false),
  /** True during the recovery right after a thrown punch (counter window). */
  inRecovery: z.boolean().default(false),
  /** Sim tick used when emitting GameEvents. */
  tick: z.number().int().nonnegative().default(0),
  /** Remaining stagger ticks (cannot attack while > 0). */
  staggerTicks: z.number().int().nonnegative().default(0),
  /** True while staggered — cannot throw attacks. */
  cannotAttack: z.boolean().default(false),
  /** Knockdowns scored against this fighter in the current round. */
  knockdownsThisRound: z.number().int().nonnegative().default(0),
  /** Lifetime knockdowns in the match. */
  knockdownsTotal: z.number().int().nonnegative().default(0),
  /** Accumulated damage this round (feeds knockdown threshold). */
  roundDamage: z.number().nonnegative().default(0),
  /** Damage threshold that triggers a knockdown check. */
  roundDamageThreshold: z.number().nonnegative().default(0),
  /**
   * Permanent residual damage for the rest of the fight.
   * Raises the roundDamage floor after knockdowns so the standing bar
   * starts lower and getups become harder.
   */
  fightResidualDamage: z.number().nonnegative().default(0),
  /** Remaining get-up attempts after a knockdown. */
  getupAttemptsRemaining: z.number().int().nonnegative().default(3),
  /** True while the fighter is on the canvas. */
  isDown: z.boolean().default(false),
  /** Ticks spent down in the current knockdown. */
  downTicks: z.number().int().nonnegative().default(0),
  /** Number of get-up rolls attempted this knockdown. */
  getupRolls: z.number().int().nonnegative().default(0),
  /** Last knockdown type id (HARD/BODYSHOT/…). */
  lastKnockdownEvent: z.string().nullable().default(null),
  /** Active cut / visual state (e.g. "cut"). */
  visual: z.string().nullable().default(null),
  /** HP drained per tick while bleeding. */
  bleedPerTick: z.number().nonnegative().default(0),
  /** Temporary damage multiplier from phase events. */
  damageModifier: z.number().default(1),
  /** Temporary accuracy multiplier from phase events. */
  accuracyModifier: z.number().default(1),
  /** Temporary mitigation bonus from phase events. */
  mitigationBonus: z.number().default(0),
  /** Momentum bonus from phase events. */
  momentum: z.number().default(0),
  /** Ticks remaining where knockdown is prevented (campana salvadora). */
  preventKnockdownTicks: z.number().int().nonnegative().default(0),
  /** Getup chance penalty stacked from hard knockdowns. */
  getupPenalty: z.number().nonnegative().default(0),
  /** Ritmo this round (0–max in data/ritmoCombos.json); only pays combos. */
  ritmo: z.number().min(0).default(0),
  /** Consecutive successes (landed / evaded / guard hit) since last punch received. */
  ritmoStreak: z.number().int().nonnegative().default(0),
  /** Tick of the last punch this fighter evaded (-1 = none this round). */
  lastEvadeTick: z.number().int().default(-1),
  /** Skill per action id (combo requirements). Missing → combos.defaultSimSkill. */
  skills: z.record(z.string(), z.number()).default({}),
  /** "combos" skill 0–100 (same pivot-20 curve as the other skills). */
  combosSkill: z.number().min(0).max(100).default(0),
  /** Combo ids this fighter has learned. */
  learnedCombos: z.array(z.string()).default([]),
  /** Reach in cm; favors jab and cross from afar (data/body.json). Unset = no effect. */
  reachCm: z.number().positive().optional(),
});
export type FighterState = z.infer<typeof FighterStateSchema>;

/** High-level action kinds from data/actions.json plus sim helpers. */
export const ActionTypeSchema = z.enum([
  "offensive",
  "defensive",
  "movement",
  "utility",
  "special",
  "idle",
]);
export type ActionType = z.infer<typeof ActionTypeSchema>;

/** Shared bout distance (close / mid / long). */
export const CombatDistanceSchema = z.enum(["close", "mid", "long"]);
export type CombatDistance = z.infer<typeof CombatDistanceSchema>;

/** Punch landing zone (head / body / guard). */
export const PunchTargetSchema = z.enum(["head", "body", "guard"]);
export type PunchTarget = z.infer<typeof PunchTargetSchema>;

/**
 * Discrete sim action (Golpe / defensive move).
 * Fields mirror data/actions.json; `cost` / `ticks` are the runtime values.
 */
export const ActionSchema = z.object({
  id: z.string().min(1),
  type: ActionTypeSchema,
  /** Energy cost (baseEnergyCost in catalog). */
  cost: z.number().min(0).default(0),
  /** Duration in sim ticks (baseTicks in catalog). */
  ticks: z.number().int().positive().default(1),
  /** Technique skill 0–100 (drives factorSkill + accuracy). */
  skill: z.number().min(0).max(100).default(50),
  /** Strength coefficient (kFue in catalog). */
  kFue: z.number().min(0).default(0),
  /** Base damage before style/guard modifiers. */
  baseDamage: z.number().min(0).default(0),
  /** Catalog accuracy (hit chance base). */
  accuracy: z.number().min(0).max(1).default(0.5),
  /** Equilibrium damage dealt on hit. */
  equilibriumDamage: z.number().min(0).default(0),
  /** Recovery ticks after the action. */
  recoveryTicks: z.number().int().nonnegative().optional(),
  category: z
    .enum([
      "light",
      "medium",
      "heavy",
      "special",
      "evasion",
      "movement",
      "control",
      "recovery",
      "block",
      "footwork",
    ])
    .optional(),
  /** Entity target (opponent vs self). */
  target: z.enum(["opponent", "self"]).default("opponent"),
  /** Punch landing zone for offensive actions. */
  punchTarget: PunchTargetSchema.optional(),
  /** Distances where this action is valid; empty/omitted = all. */
  validDistances: z.array(CombatDistanceSchema).optional(),
  /**
   * Footwork shift applied on success: −1 closer, +1 farther.
   * Shared bout distance moves for both fighters.
   */
  distanceDelta: z.number().int().min(-2).max(2).optional(),
  /** Extra ritmo on a landed hit (catalog ritmoBonus; strong variants). */
  ritmoBonus: z.number().nonnegative().optional(),
  /** Catalog tier for unlock scaffolding. */
  tier: z.enum(["basic", "intermediate", "advanced"]).optional(),
});
export type Action = z.infer<typeof ActionSchema>;

export const GameEventTypeSchema = z.enum([
  "KNOCKDOWN",
  "STAGGER",
  "COUNTER_HIT",
  "CUT",
  "KO",
  "TKO",
  "punch_landed",
  "punch_missed",
  "punch_blocked",
  "guard_changed",
  "stance_changed",
  "energy_spent",
  "round_start",
  "round_end",
  "match_end",
  "phase_event",
  "combo",
  "getup",
  "info",
]);
export type GameEventType = z.infer<typeof GameEventTypeSchema>;

export const GameEventSchema = z.object({
  type: GameEventTypeSchema,
  tick: z.number().int().nonnegative(),
  /** Fighter id or "match" for global events. */
  target: z.string().min(1),
  data: z.record(z.unknown()).default({}),
  /** Visual priority for UI log (phase / major / critical / epic). */
  highlight: GameEventHighlightSchema.default("none"),
  /** Round phase when the event fired (initial/middle/final). */
  phase: z.string().optional(),
  /** Logical category for filters. */
  category: GameEventCategorySchema.default("combat"),
});
export type GameEvent = z.infer<typeof GameEventSchema>;

/**
 * Knockdown / get-up rules (mirrored in data/tuning.json combat.knockdownRules).
 */
export const KnockdownRulesSchema = z.object({
  baseThreshold: z.number().positive().default(35),
  resistenciaCoefficient: z.number().nonnegative().default(0.4),
  /** Vitalidad contributes to standing-room capacity. */
  vitalidadCoefficient: z.number().nonnegative().default(0.2),
  /** Fuerza contributes to standing-room capacity (chin / frame). */
  fuerzaCoefficient: z.number().nonnegative().default(0.12),
  minThreshold: z.number().positive().default(20),
  maxThreshold: z.number().positive().default(80),
  maxGetupAttempts: z.number().int().positive().default(3),
  /** Success chance by attempt index: 85% / 55% / 35%. */
  getupChances: z.array(z.number().min(0).max(1)).min(1).default([0.85, 0.55, 0.35]),
  countDurationTicks: z.number().int().positive().default(10),
  hardDamageRatio: z.number().positive().default(1.5),
  bodyshotCategories: z.array(z.string()).default(["heavy"]),
  /** Permanent residual added to fightResidualDamage per knockdown. */
  residualPerKnockdown: z.number().nonnegative().default(5),
  /** Extra residual multiplier for HARD knockdowns. */
  residualHardMultiplier: z.number().positive().default(1.5),
  /** Cap residual as a fraction of the fighter's threshold. */
  residualMaxFraction: z.number().min(0).max(0.95).default(0.65),
  /** Extra getupPenalty stacked per knockdown from residual wear. */
  residualGetupPenalty: z.number().nonnegative().default(0.04),
});
export type KnockdownRules = z.infer<typeof KnockdownRulesSchema>;

/** Defaults aligned with data/tuning.json combat block (also Zod MatchConfigSchema). */
export const DEFAULT_TICKS_PER_ROUND = 300;
export const DEFAULT_TICK_DURATION_MS = 100;
export const DEFAULT_REST_TICKS_BETWEEN_ROUNDS = 150;

/**
 * Bout configuration.
 * Defaults align with data/tuning.json combat block (300 ticks / round).
 */
export const MatchConfigSchema = z.object({
  rounds: z.number().int().min(1).max(15),
  /** Discrete ticks simulated per round (tuning: roundDurationTicks). */
  ticksPerRound: z.number().int().positive().default(DEFAULT_TICKS_PER_ROUND),
  /** Milliseconds represented by one tick (tuning: tickDurationMs). */
  tickDurationMs: z.number().positive().default(DEFAULT_TICK_DURATION_MS),
  seed: z.number().int(),
  /** Rest ticks between rounds (tuning: restDurationTicks). */
  restTicksBetweenRounds: z.number()
    .int()
    .nonnegative()
    .default(DEFAULT_REST_TICKS_BETWEEN_ROUNDS),
  knockdownRules: KnockdownRulesSchema.optional(),
});
export type MatchConfig = z.infer<typeof MatchConfigSchema>;

/**
 * Build a MatchConfig without Zod (sim hot path).
 * Applies the same defaults as MatchConfigSchema; callers must pass valid ints.
 */
export function matchConfigFromParts(input: {
  rounds: number;
  seed: number;
  ticksPerRound?: number;
  tickDurationMs?: number;
  restTicksBetweenRounds?: number;
  knockdownRules?: KnockdownRules;
}): MatchConfig {
  const config: MatchConfig = {
    rounds: input.rounds,
    seed: input.seed,
    ticksPerRound: input.ticksPerRound ?? DEFAULT_TICKS_PER_ROUND,
    tickDurationMs: input.tickDurationMs ?? DEFAULT_TICK_DURATION_MS,
    restTicksBetweenRounds:
      input.restTicksBetweenRounds ?? DEFAULT_REST_TICKS_BETWEEN_ROUNDS,
  };
  if (input.knockdownRules !== undefined) {
    config.knockdownRules = input.knockdownRules;
  }
  return config;
}

/** Max action slots per round in RoundPlan schema (legacy flat layout). */
export const ROUND_PLAN_SLOT_COUNT = 7 as const;

/**
 * Prep UI layout (Lote 3): 4 offense + 2 defense action slots.
 * slot7 remains in the schema for legacy plans but is unused in the UI.
 */
export const OFFENSE_SLOT_COUNT = 4 as const;
export const DEFENSE_SLOT_COUNT = 2 as const;

/** Per-round fight tactic (RPS): ofensiva > normal > defensiva > ofensiva. */
export const TacticIdSchema = z.enum(["ofensiva", "normal", "defensiva"]);
export type TacticId = z.infer<typeof TacticIdSchema>;

/** Default / frozen postura for RoundPlan (same as RoundPlanSchema). */
export const DEFAULT_ROUND_PLAN_POSTURA = "orthodox";

/**
 * Per-round plan: postura (internal default), guardia, tactic, up to 7 action
 * slots, optional combo, and per-group slot percentages (ENGINE_VERSION 4).
 * slot1…slot4 = offense; slot5…slot6 = defense; slot7 = unused (legacy).
 * `combo` = preferred combo id from unlocked learnedCombos (null → AI chooses).
 * `tactica` = ofensiva | normal | defensiva (default normal).
 * `pct1`…`pct4` sum to 100 (offense frequency); `pct5`…`pct6` sum to 100
 * (defense frequency). Omitted percents → equal share among filled slots.
 * Slots 4–7 and combo default to null so legacy 3-slot plans still parse.
 * Postura is always orthodox (no longer a player choice). Legacy slot ids
 * `directo`/`gancho` are rewritten to `cross`/`hook` on parse / normalize.
 */
const OptionalPctSchema = z.number().min(0).max(100).optional();

const RoundPlanFieldsSchema = z.object({
  postura: z.string().min(1).default(DEFAULT_ROUND_PLAN_POSTURA),
  guardia: z.string().min(1),
  slot1: z.string().min(1).nullable(),
  slot2: z.string().min(1).nullable(),
  slot3: z.string().min(1).nullable(),
  slot4: z.string().min(1).nullable().default(null),
  slot5: z.string().min(1).nullable().default(null),
  slot6: z.string().min(1).nullable().default(null),
  slot7: z.string().min(1).nullable().default(null),
  combo: z.string().min(1).nullable().default(null),
  tactica: TacticIdSchema.default("normal"),
  pct1: OptionalPctSchema,
  pct2: OptionalPctSchema,
  pct3: OptionalPctSchema,
  pct4: OptionalPctSchema,
  pct5: OptionalPctSchema,
  pct6: OptionalPctSchema,
});
export type RoundPlan = z.infer<typeof RoundPlanFieldsSchema>;

/** Equal integer shares of 100 across filled slots (or all slots if none filled). */
function equalPctFill(
  ids: Array<string | null>,
  slotCount: number,
): number[] {
  const filled: number[] = [];
  ids.forEach((id, i) => {
    if (id && id !== "adaptativo") filled.push(i);
  });
  const targets =
    filled.length > 0 ? filled : Array.from({ length: slotCount }, (_, i) => i);
  const base = Math.floor(100 / targets.length);
  const rem = 100 - base * targets.length;
  const out = Array.from({ length: slotCount }, () => 0);
  targets.forEach((slotIdx, i) => {
    out[slotIdx] = base + (i < rem ? 1 : 0);
  });
  return out;
}

/**
 * Apply RoundPlan defaults without Zod (sim hot path): freeze postura to
 * orthodox, fill missing slots/combo/tactica/percents, and remap legacy
 * `directo`/`gancho` to `cross`/`hook`. Idempotent on already-normalized plans.
 */
export function normalizeRoundPlan(
  plan: Partial<RoundPlan> &
    Pick<RoundPlan, "guardia" | "slot1" | "slot2" | "slot3">,
): RoundPlan {
  const slot1 = canonicalActionIdOrNull(plan.slot1);
  const slot2 = canonicalActionIdOrNull(plan.slot2);
  const slot3 = canonicalActionIdOrNull(plan.slot3);
  const slot4 = canonicalActionIdOrNull(plan.slot4 ?? null);
  const slot5 = canonicalActionIdOrNull(plan.slot5 ?? null);
  const slot6 = canonicalActionIdOrNull(plan.slot6 ?? null);
  const hasOff =
    plan.pct1 !== undefined ||
    plan.pct2 !== undefined ||
    plan.pct3 !== undefined ||
    plan.pct4 !== undefined;
  const hasDef = plan.pct5 !== undefined || plan.pct6 !== undefined;
  const off = hasOff
    ? [
        plan.pct1 ?? 0,
        plan.pct2 ?? 0,
        plan.pct3 ?? 0,
        plan.pct4 ?? 0,
      ]
    : equalPctFill([slot1, slot2, slot3, slot4], 4);
  const def = hasDef
    ? [plan.pct5 ?? 0, plan.pct6 ?? 0]
    : equalPctFill([slot5, slot6], 2);
  return {
    postura: DEFAULT_ROUND_PLAN_POSTURA,
    guardia: plan.guardia,
    slot1,
    slot2,
    slot3,
    slot4,
    slot5,
    slot6,
    slot7: canonicalActionIdOrNull(plan.slot7 ?? null),
    combo: plan.combo ?? null,
    tactica: plan.tactica ?? "normal",
    pct1: off[0],
    pct2: off[1],
    pct3: off[2],
    pct4: off[3],
    pct5: def[0],
    pct6: def[1],
  };
}

export const RoundPlanSchema = RoundPlanFieldsSchema.transform(
  normalizeRoundPlan,
);

/** Ordered slot keys for RoundPlan (priority slot1 → slot7). */
export const ROUND_PLAN_SLOT_KEYS = [
  "slot1",
  "slot2",
  "slot3",
  "slot4",
  "slot5",
  "slot6",
  "slot7",
] as const;
export type RoundPlanSlotKey = (typeof ROUND_PLAN_SLOT_KEYS)[number];

/** Offense action slots in prep UI (Lote 3). */
export const OFFENSE_SLOT_KEYS = [
  "slot1",
  "slot2",
  "slot3",
  "slot4",
] as const satisfies readonly RoundPlanSlotKey[];

/** Defense action slots in prep UI (Lote 3). */
export const DEFENSE_SLOT_KEYS = [
  "slot5",
  "slot6",
] as const satisfies readonly RoundPlanSlotKey[];

/** Action slots shown in prep (excludes unused slot7). */
export const PREP_ACTION_SLOT_KEYS = [
  ...OFFENSE_SLOT_KEYS,
  ...DEFENSE_SLOT_KEYS,
] as const;

/** Bout kind for schedule round counts (web-app prep / mock events). */
export const MatchEventTypeSchema = z.enum(["friendly", "ranking"]);
export type MatchEventType = z.infer<typeof MatchEventTypeSchema>;

/** Default rounds by event type (amistoso 3, ranking 5). */
export const MATCH_EVENT_ROUNDS: Record<MatchEventType, number> = {
  friendly: 3,
  ranking: 5,
};

export function roundsForEventType(eventType: MatchEventType): number {
  return MATCH_EVENT_ROUNDS[eventType];
}

/** Calendar window for fight preparation (ISO date strings YYYY-MM-DD). */
export const FightScheduleSchema = z.object({
  matchId: z.string().min(1),
  /** Date the fight was scheduled / fijada. */
  scheduledAt: z.string().min(1),
  /** Calendar date of the bout. */
  fightDate: z.string().min(1),
  rounds: z.number().int().min(1).max(15).default(4),
  /** Optional bout kind; rounds may still be set explicitly. */
  eventType: MatchEventTypeSchema.optional(),
});
export type FightSchedule = z.infer<typeof FightScheduleSchema>;

export const PreparationSessionSchema = z.object({
  matchId: z.string().min(1),
  fighterId: z.string().min(1),
  schedule: FightScheduleSchema,
  /** 1-based round → RoundPlan. */
  plansByRound: z.record(z.string(), RoundPlanSchema).default({}),
  locked: z.boolean().default(false),
  lockedAt: z.string().nullable().default(null),
  updatedAt: z.string().nullable().default(null),
});
export type PreparationSession = z.infer<typeof PreparationSessionSchema>;

export function parseMatchConfig(input: unknown): MatchConfig {
  return MatchConfigSchema.parse(input);
}

export function parseRoundPlan(input: unknown): RoundPlan {
  return RoundPlanSchema.parse(input);
}

export function parseFighterState(input: unknown): FighterState {
  return FighterStateSchema.parse(input);
}

export function parseAction(input: unknown): Action {
  return ActionSchema.parse(input);
}

export function parseGameEvent(input: unknown): GameEvent {
  return GameEventSchema.parse(input);
}

export function parseKnockdownRules(input: unknown): KnockdownRules {
  return KnockdownRulesSchema.parse(input);
}

export function parseFightSchedule(input: unknown): FightSchedule {
  return FightScheduleSchema.parse(input);
}

export function parsePreparationSession(input: unknown): PreparationSession {
  return PreparationSessionSchema.parse(input);
}

export function safeParseMatchConfig(input: unknown) {
  return MatchConfigSchema.safeParse(input);
}

export function safeParseRoundPlan(input: unknown) {
  return RoundPlanSchema.safeParse(input);
}

export function safeParsePreparationSession(input: unknown) {
  return PreparationSessionSchema.safeParse(input);
}

/** Skill levels keyed by action id (ÉPICA 9). */
export type SkillMap = Record<string, number>;

/**
 * Persistent fighter profile for skill unlocks / career (ÉPICA 9).
 * learnedStances are frozen to orthodox (E1). Guards stay catalog-driven.
 * availableStyles: styles the fighter can activate; style = currently active.
 * Legacy skill keys `directo`/`gancho` fold into `cross`/`hook` on parse.
 */
export const FighterProfileSchema = z
  .object({
    baseStats: PrimaryStatsSchema,
    age: z.number().int().nonnegative().default(22),
    careerDays: z.number().int().nonnegative().default(0),
    learnedStances: z.array(z.string()).default([]),
    learnedGuards: z.array(z.string()).default([]),
    skills: z.record(z.string(), z.number()).default({}),
    style: z.string().default(""),
    /** Styles unlocked for this fighter (active style must be one of these). */
    availableStyles: z.array(z.string()).default([]),
    /** "combos" skill 0–100 (kept apart from `skills`, whose keys are moves). */
    combosSkill: z.number().min(0).max(100).default(0),
    /** Combo ids learned (see data/ritmoCombos.json). */
    learnedCombos: z.array(z.string()).default([]),
    /**
     * Training aptitudes (not moves): stance_*, guard_* and defense_* levels 0–100
     * (data/training.json). Kept apart from `skills`, whose keys are moves.
     */
    aptitudes: z.record(z.string(), z.number()).default({}),
    /** Learning progress in sessions, keyed "move:id" / "combo:id" / "stance:id" / "guard:id". */
    learningProgress: z.record(z.string(), z.number()).default({}),
    /** Training fatigue 0–100 (data/fatigue.json); missing = fresh. */
    fatigue: z.number().min(0).max(100).optional(),
  })
  .transform((p) => ({
    ...p,
    learnedStances: ["orthodox"],
    skills: canonicalizeSkills(p.skills),
    learningProgress: Object.fromEntries(
      Object.entries(p.learningProgress).filter(([k]) => !k.startsWith("stance:")),
    ),
  }));
export type FighterProfile = z.infer<typeof FighterProfileSchema>;

export function parseFighterProfile(input: unknown): FighterProfile {
  return FighterProfileSchema.parse(input);
}
