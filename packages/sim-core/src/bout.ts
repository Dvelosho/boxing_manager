import { canonicalizeSkills } from "./actionAliases.js";
import { simulateMatch, type SimulateMatchResult } from "./match.js";
import { fightSeed } from "./rng.js";
export { fightSeed };
export {
  ENGINE_VERSION,
  LEGACY_ENGINE_VERSION,
  engineVersionOf,
  isCurrentEngine,
} from "./engineVersion.js";
import { initFighterState, type PrimaryStats } from "./stats.js";
import {
  matchConfigFromParts,
  normalizeRoundPlan,
  type RoundPlan,
} from "./types.js";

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
  /** Reach in cm (data/body.json); favors jab and cross from afar. */
  reachCm?: number;
  /** Share (0–1) of his maximum energy the boxer starts with; 1 when missing. */
  startEnergy?: number;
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
 * Resolve the RoundPlan for a 0-based round index.
 * Normalizes defaults once per distinct plan object (no Zod in the hot path).
 */
function planFor(
  fighter: BoutFighter,
  round0: number,
  cache: Map<RoundPlan, RoundPlan>,
): RoundPlan {
  const plan =
    fighter.plans[Math.min(round0, fighter.plans.length - 1)] ??
    fighter.plans[0];
  if (!plan) throw new Error("BoutFighter needs at least one RoundPlan");
  let normalized = cache.get(plan);
  if (!normalized) {
    normalized = normalizeRoundPlan(plan);
    cache.set(plan, normalized);
  }
  return normalized;
}

/**
 * Full deterministic bout between two real boxers. Events carry
 * `data.vitals` so a player can draw HP / energy / equilibrium per event.
 */
export function simulateBout(input: BoutInput): SimulateMatchResult {
  const config = matchConfigFromParts({
    rounds: input.rounds,
    seed: input.seed,
  });
  const cache1 = new Map<RoundPlan, RoundPlan>();
  const cache2 = new Map<RoundPlan, RoundPlan>();
  const plans = Array.from({ length: config.rounds }, (_, r) => ({
    plan1: planFor(input.fighter1, r, cache1),
    plan2: planFor(input.fighter2, r, cache2),
  }));
  const build = (f: BoutFighter, plan: RoundPlan, id: string) => {
    const state = initFighterState(f.primaries, f.style, plan.postura, plan.guardia, id, {
      skills: canonicalizeSkills(f.skills),
      combosSkill: f.combosSkill,
      learnedCombos: f.learnedCombos,
    });
    if (f.reachCm !== undefined) state.reachCm = f.reachCm;
    if (f.startEnergy !== undefined) {
      state.energy = state.energyMax * Math.min(1, Math.max(0, f.startEnergy));
    }
    return state;
  };
  return simulateMatch(config, plans, config.seed, {
    fighter1: build(input.fighter1, plans[0]!.plan1, BOUT_FIGHTER_IDS.a),
    fighter2: build(input.fighter2, plans[0]!.plan2, BOUT_FIGHTER_IDS.b),
    vitals: true,
  });
}
