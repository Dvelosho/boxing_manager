import { simulateMatch, type SimulateMatchResult } from "./match.js";
import { initFighterState, type PrimaryStats } from "./stats.js";
import { MatchConfigSchema, RoundPlanSchema, type RoundPlan } from "./types.js";

export type {
  EventVitals,
  FighterRoundStats,
  FighterVitals,
  RoundStats,
  SimulateMatchResult,
} from "./match.js";

/** Fighter ids used in a bout's event log (A = fighter1, B = fighter2). */
export const BOUT_FIGHTER_IDS = { a: "fighter1", b: "fighter2" } as const;

/** One boxer as it enters a bout: profile + one RoundPlan per round. */
export type BoutFighter = {
  primaries: PrimaryStats;
  style: string;
  /** Move skills (combo requirements). */
  skills: Record<string, number>;
  combosSkill: number;
  learnedCombos: string[];
  /** Plan per round (index 0 = round 1); the last one repeats if short. */
  plans: RoundPlan[];
};

export type BoutInput = {
  rounds: number;
  seed: number;
  fighter1: BoutFighter;
  fighter2: BoutFighter;
};

/**
 * 32-bit FNV-1a seed from stable text parts (ids, dates). Same parts → same
 * seed on every device and reload; never use time or Math.random here.
 */
export function fightSeed(...parts: readonly string[]): number {
  const text = parts.join("|");
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function planFor(fighter: BoutFighter, round0: number): RoundPlan {
  const plan =
    fighter.plans[Math.min(round0, fighter.plans.length - 1)] ??
    fighter.plans[0];
  if (!plan) throw new Error("BoutFighter needs at least one RoundPlan");
  return RoundPlanSchema.parse(plan);
}

/**
 * Full deterministic bout between two real boxers. Events carry
 * `data.vitals` so a player can draw HP / energy / equilibrium per event.
 */
export function simulateBout(input: BoutInput): SimulateMatchResult {
  const config = MatchConfigSchema.parse({
    rounds: input.rounds,
    seed: input.seed,
  });
  const plans = Array.from({ length: config.rounds }, (_, r) => ({
    plan1: planFor(input.fighter1, r),
    plan2: planFor(input.fighter2, r),
  }));
  const build = (f: BoutFighter, plan: RoundPlan, id: string) =>
    initFighterState(f.primaries, f.style, plan.postura, plan.guardia, id, {
      skills: f.skills,
      combosSkill: f.combosSkill,
      learnedCombos: f.learnedCombos,
    });
  return simulateMatch(config, plans, config.seed, {
    fighter1: build(input.fighter1, plans[0]!.plan1, BOUT_FIGHTER_IDS.a),
    fighter2: build(input.fighter2, plans[0]!.plan2, BOUT_FIGHTER_IDS.b),
    vitals: true,
  });
}
