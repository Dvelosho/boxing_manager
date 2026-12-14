/**
 * Win-% preview for prep: same factors the fight sim cares about
 * (primaries, plan slots / move skills, per-round tactics RPS).
 * Closed-form edge → logistic % (fast UI). Monte Carlo helper for tests.
 */

import { simulateBout, type BoutFighter, type BoutInput } from "./bout.js";
import { guardVsStyleRelation } from "./guardStyleMatchups.js";
import { createRng } from "./rng.js";
import { summarizeRoundPercents } from "./slotPercents.js";
import {
  normalizeTactic,
  tacticRelation,
  type TacticId,
} from "./tactics.js";
import type { RoundPlan } from "./types.js";

export type WinProbFighter = {
  fuerza: number;
  agilidad: number;
  vitalidad: number;
  skills?: Record<string, number>;
  style?: string;
  plans: RoundPlan[];
};

export type WinProbEstimate = {
  /** 0–100 chance fighter A (player) wins. */
  winPercent: number;
  /** Signed edge for A (positive → A favored). */
  edge: number;
  /** Average RPS relation across overlapping rounds. */
  tacticEdge: number;
  planEdge: number;
  statsEdge: number;
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function primaryPower(f: WinProbFighter): number {
  // Mirrors how secondaries lean: fuerza→daño, agilidad→velocidad/defensa, vit→HP/chin.
  return f.fuerza * 1.15 + f.agilidad * 1.05 + f.vitalidad * 1.2;
}

function slotSkill(
  plan: RoundPlan,
  skills: Record<string, number> | undefined,
): number {
  const ids = [
    plan.slot1,
    plan.slot2,
    plan.slot3,
    plan.slot4,
    plan.slot5,
    plan.slot6,
    plan.combo,
  ];
  let filled = 0;
  let skillSum = 0;
  for (const id of ids) {
    if (!id) continue;
    filled += 1;
    skillSum += skills?.[id] ?? 35;
  }
  // Empty plan → mild AI baseline; filled high-skill plan → real edge.
  if (filled === 0) return 28;
  const base = skillSum / filled + filled * 3;
  // Percent bias: higher expected damage (weighted) nudges plan quality.
  const summary = summarizeRoundPercents(plan);
  const damageBias = summary.expectedDamage * 0.35;
  // Mild penalty for very expensive mixes (energy mismanagement).
  const energyPenalty = Math.max(0, summary.expectedEnergy - 8) * 0.15;
  return base + damageBias - energyPenalty;
}

function planQuality(f: WinProbFighter): number {
  if (f.plans.length === 0) return 28;
  let total = 0;
  for (const plan of f.plans) {
    total += slotSkill(plan, f.skills);
  }
  return total / f.plans.length;
}

function tacticRoundEdge(a: TacticId, b: TacticId): number {
  const rel = tacticRelation(a, b);
  if (rel === "advantage") return 1;
  if (rel === "disadvantage") return -1;
  return 0;
}

function averageTacticEdge(a: WinProbFighter, b: WinProbFighter): number {
  const n = Math.max(a.plans.length, b.plans.length, 1);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const pa = a.plans[Math.min(i, a.plans.length - 1)];
    const pb = b.plans[Math.min(i, b.plans.length - 1)];
    sum += tacticRoundEdge(
      normalizeTactic(pa?.tactica),
      normalizeTactic(pb?.tactica),
    );
  }
  return sum / n;
}

function relationEdge(rel: ReturnType<typeof guardVsStyleRelation>): number {
  if (rel === "advantage") return 1;
  if (rel === "disadvantage") return -1;
  return 0;
}

/** Player guard vs rival style, minus rival guard vs player style. */
function averageGuardEdge(a: WinProbFighter, b: WinProbFighter): number {
  const n = Math.max(a.plans.length, b.plans.length, 1);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const pa = a.plans[Math.min(i, a.plans.length - 1)];
    const pb = b.plans[Math.min(i, b.plans.length - 1)];
    sum += relationEdge(guardVsStyleRelation(pa?.guardia, b.style));
    sum -= relationEdge(guardVsStyleRelation(pb?.guardia, a.style)) * 0.7;
  }
  return sum / n;
}

/**
 * Deterministic win-% from stats, move plans, tactics RPS and guard↔style.
 * Tuned so a clear RPS + plan advantage moves the needle several points.
 */
export function estimateWinProbability(
  player: WinProbFighter,
  rival: WinProbFighter,
): WinProbEstimate {
  const statsEdge =
    (primaryPower(player) - primaryPower(rival)) / 40;
  const planEdge = (planQuality(player) - planQuality(rival)) / 18;
  const tacticEdge = averageTacticEdge(player, rival) * 1.35;
  const guardEdge = averageGuardEdge(player, rival) * 0.85;
  const edge = statsEdge + planEdge + tacticEdge + guardEdge;
  // Logistic around 50%; clamp away from 0/100 for UI honesty.
  const winPercent = clamp(50 + 45 * Math.tanh(edge / 2.2), 5, 95);
  return {
    winPercent: Math.round(winPercent * 10) / 10,
    edge,
    tacticEdge,
    planEdge,
    statsEdge,
  };
}

export type MonteCarloWinRate = {
  samples: number;
  wins1: number;
  wins2: number;
  draws: number;
  winRate1: number;
};

/**
 * Run N deterministic bouts (seeded forks) — used by tests to prove tactics /
 * plans / stats move real fight outcomes.
 */
export function monteCarloWinRate(
  input: BoutInput,
  samples: number,
): MonteCarloWinRate {
  const n = Math.max(1, Math.floor(samples));
  const rng = createRng(input.seed);
  let wins1 = 0;
  let wins2 = 0;
  let draws = 0;
  for (let i = 0; i < n; i++) {
    const seed = (rng.next() * 0x100000000) >>> 0;
    const result = simulateBout({ ...input, seed });
    if (result.winner === "fighter1") wins1 += 1;
    else if (result.winner === "fighter2") wins2 += 1;
    else draws += 1;
  }
  return {
    samples: n,
    wins1,
    wins2,
    draws,
    winRate1: wins1 / n,
  };
}

/** Helper to clone a BoutFighter with overridden plans. */
export function withPlans(
  fighter: BoutFighter,
  plans: RoundPlan[],
): BoutFighter {
  return { ...fighter, plans };
}
