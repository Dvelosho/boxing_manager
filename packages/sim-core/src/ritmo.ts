import { z } from "zod";
import ritmoCombosJson from "../data/ritmoCombos.json" with { type: "json" };
import { CombatDistanceSchema, type FighterState } from "./types.js";

/**
 * Ritmo (per fighter, per round): earned by landing / evading / hitting the
 * rival's guard, lost when receiving. It only enables and pays combos — it
 * never modifies damage, accuracy, cost or AI scoring by itself.
 * Every quantity lives in data/ritmoCombos.json.
 */

const ComboTriggerSchema = z.enum(["affordable", "rivalInRecovery"]);
export type ComboTrigger = z.infer<typeof ComboTriggerSchema>;

const ComboStyleAiSchema = z.object({
  /** Punches this style likes to see in a combo (affinity score). */
  preferredPunches: z.array(z.string()),
  /** When the AI spends ritmo on a combo. */
  trigger: ComboTriggerSchema,
  /** "rivalInRecovery" only: open anyway once ritmo reaches this (default: max). */
  fireAnywayAtRitmo: z.number().int().positive().optional(),
});

/**
 * Situation an exclusive combo answers; the AI only opens it while it holds:
 * - rivalInRecovery: rival is in its post-punch recovery window
 * - rivalGuarding: rival is covering up
 * - afterEvade: this fighter evaded a punch within combos.ai.afterEvadeTicks
 */
export const ComboWindowSchema = z.enum([
  "rivalInRecovery",
  "rivalGuarding",
  "afterEvade",
]);
export type ComboWindow = z.infer<typeof ComboWindowSchema>;

export const ComboDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  /**
   * Style ids allowed to use this combo. Empty = common combo (any style);
   * non-empty = exclusive: no other style can learn, own or throw it.
   */
  styles: z.array(z.string().min(1)).default([]),
  /** AI-only situation gate (replaces the style trigger for this combo). */
  window: ComboWindowSchema.optional(),
  /** Ordered catalog action ids (offensive). */
  punches: z.array(z.string().min(1)).min(2),
  ritmoCost: z.number().int().positive(),
  validDistances: z.array(CombatDistanceSchema).min(1),
  requirements: z.object({
    /** Min fighter skill per component punch. */
    punchSkill: z.record(z.string(), z.number().min(0).max(100)),
    combosSkill: z.number().min(0).max(100),
  }),
  bonus: z.object({
    /** Additive hit probability per combo punch. */
    accuracy: z.number().min(0).max(0.2),
    /** Fractional damage bonus per combo punch. */
    damage: z.number().min(0).max(0.3),
    /** Fraction off each punch's energy cost vs throwing it alone. */
    staminaDiscount: z.number().min(0).max(0.5),
  }),
});
export type ComboDef = z.infer<typeof ComboDefSchema>;

export const RitmoCombosFileSchema = z.object({
  version: z.string(),
  ritmo: z.object({
    max: z.number().int().positive(),
    gains: z.object({
      hitLanded: z.number().nonnegative(),
      evaded: z.number().nonnegative(),
      guardHit: z.number().nonnegative(),
      /** Extra gain per consecutive success (1st +1, 2nd +2, …). */
      streakStep: z.number().nonnegative(),
      /** Max gain a single success can give, however long the streak. */
      streakGainCap: z.number().positive(),
    }),
    losses: z.object({
      receivedHead: z.number().nonpositive(),
      receivedBody: z.number().nonpositive(),
      receivedGuard: z.number().nonpositive(),
    }),
  }),
  combos: z.object({
    /** combosSkill a freshly created boxer starts with. */
    starterCombosSkill: z.number().min(0).max(100),
    /** Skill used for fighters built without a profile (balance harness). */
    defaultSimSkill: z.number().min(0).max(100),
    ai: z.object({
      minEnergyFraction: z.number().min(0).max(1),
      /** Ticks after an evade during which "afterEvade" combos stay open. */
      afterEvadeTicks: z.number().int().positive(),
      /** Added to the pick score of a combo exclusive to the fighter's style. */
      exclusiveScoreBonus: z.number().nonnegative(),
      styles: z.record(z.string(), ComboStyleAiSchema),
    }),
    catalog: z.array(ComboDefSchema).min(1),
  }),
});
export type RitmoCombosConfig = z.infer<typeof RitmoCombosFileSchema>;

export const ritmoCombosConfig: RitmoCombosConfig =
  RitmoCombosFileSchema.parse(ritmoCombosJson);

export type RitmoSuccess = "hitLanded" | "evaded" | "guardHit";
export type RitmoReceived = "head" | "body" | "guard";

export function ritmoMax(): number {
  return ritmoCombosConfig.ritmo.max;
}

/** Clamp-apply a signed delta to [0, max]; returns the change applied. */
export function applyRitmoDelta(fighter: FighterState, delta: number): number {
  const before = fighter.ritmo;
  fighter.ritmo = Math.min(ritmoMax(), Math.max(0, before + delta));
  return fighter.ritmo - before;
}

/**
 * Gain for the `streak`-th consecutive success (1-based) of a given kind:
 * hit/evade 1st +1, 2nd +2, 3rd+ +3; a guard hit never gives less than its
 * own base (+2). Capped by streakGainCap.
 */
export function ritmoSuccessGain(kind: RitmoSuccess, streak: number): number {
  const g = ritmoCombosConfig.ritmo.gains;
  const base = g[kind];
  const streakGain = g.hitLanded + Math.max(0, streak - 1) * g.streakStep;
  return Math.min(g.streakGainCap, Math.max(base, streakGain));
}

/** Register a success (landed / evaded / guard hit) and extend the streak. */
export function registerRitmoSuccess(
  fighter: FighterState,
  kind: RitmoSuccess,
): number {
  fighter.ritmoStreak += 1;
  return applyRitmoDelta(fighter, ritmoSuccessGain(kind, fighter.ritmoStreak));
}

/** Register a received punch (face / body / on the guard); breaks the streak. */
export function registerRitmoReceived(
  fighter: FighterState,
  where: RitmoReceived,
): number {
  const l = ritmoCombosConfig.ritmo.losses;
  fighter.ritmoStreak = 0;
  const delta =
    where === "head"
      ? l.receivedHead
      : where === "body"
        ? l.receivedBody
        : l.receivedGuard;
  return applyRitmoDelta(fighter, delta);
}

/** Spend ritmo on a combo; false (and no change) if it does not reach. */
export function spendRitmo(fighter: FighterState, cost: number): boolean {
  if (cost <= 0 || fighter.ritmo < cost) return false;
  fighter.ritmo -= cost;
  return true;
}

/** Round start: ritmo and streak back to 0. */
export function resetRitmo(fighter: FighterState): void {
  fighter.ritmo = 0;
  fighter.ritmoStreak = 0;
  fighter.lastEvadeTick = -1;
}
