import { z } from "zod";

/**
 * Catalog keys are string slugs (see packages/sim-core/data/*.json).
 * Django numeric Guardia/Postura/Golpe ids can be mapped at the boundary.
 */
export type CatalogId = string;

/** Combat stance / postura (e.g. orthodox, southpaw, peekaboo). */
export type StanceId = CatalogId;

/** Guard / guardia (e.g. alta, media, baja, flexible). */
export type GuardId = CatalogId;

/** Action / golpe catalog id (e.g. jab, directo, gancho). */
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
  /** Accuracy penalty from fatigue (subtracted from hit chance). */
  fatiguePenalty: z.number().default(0),
  /** High-guard active → mitigation bonus. */
  guarding: z.boolean().default(false),
  /** True while recovering after an action (opens counter window). */
  inRecovery: z.boolean().default(false),
  /** True when this fighter can fire a counter. */
  canCounter: z.boolean().default(false),
  /** Sim tick used when emitting GameEvents. */
  tick: z.number().int().nonnegative().default(0),
  /** Remaining stagger ticks (cannot attack while > 0). */
  staggerTicks: z.number().int().nonnegative().default(0),
  /** True while staggered — cannot throw attacks. */
  cannotAttack: z.boolean().default(false),
  /** Knockdowns scored against this fighter in the current round. */
  knockdownsThisRound: z.number().int().nonnegative().default(0),
  /** Active cut / visual state (e.g. "cut"). */
  visual: z.string().nullable().default(null),
  /** HP drained per tick while bleeding. */
  bleedPerTick: z.number().nonnegative().default(0),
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
  /** @deprecated prefer `accuracy` — kept for older callers. */
  hitChance: z.number().min(0).max(1).optional(),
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
    ])
    .optional(),
  target: z.enum(["opponent", "self"]).default("opponent"),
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
  "info",
]);
export type GameEventType = z.infer<typeof GameEventTypeSchema>;

export const GameEventSchema = z.object({
  type: GameEventTypeSchema,
  tick: z.number().int().nonnegative(),
  /** Fighter id or "match" for global events. */
  target: z.string().min(1),
  data: z.record(z.unknown()).default({}),
});
export type GameEvent = z.infer<typeof GameEventSchema>;

/**
 * Bout configuration.
 * Defaults align with data/tuning.json combat block (300 ticks / round).
 */
export const MatchConfigSchema = z.object({
  rounds: z.number().int().min(1).max(15),
  /** Discrete ticks simulated per round (tuning: roundDurationTicks). */
  ticksPerRound: z.number().int().positive().default(300),
  /** Milliseconds represented by one tick (tuning: tickDurationMs). */
  tickDurationMs: z.number().positive().default(100),
  seed: z.number().int(),
  /** Rest ticks between rounds (tuning: restDurationTicks). */
  restTicksBetweenRounds: z.number().int().nonnegative().default(150),
});
export type MatchConfig = z.infer<typeof MatchConfigSchema>;

/**
 * Per-round plan: postura, guardia, and three action slots
 * (slot1/2/3 = preferred golpes / ConfiguracionCombate).
 */
export const RoundPlanSchema = z.object({
  postura: z.string().min(1),
  guardia: z.string().min(1),
  slot1: z.string().min(1).nullable(),
  slot2: z.string().min(1).nullable(),
  slot3: z.string().min(1).nullable(),
});
export type RoundPlan = z.infer<typeof RoundPlanSchema>;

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

export function safeParseMatchConfig(input: unknown) {
  return MatchConfigSchema.safeParse(input);
}

export function safeParseRoundPlan(input: unknown) {
  return RoundPlanSchema.safeParse(input);
}
