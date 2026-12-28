/**
 * Quick-battle result details rebuilt from the stored bout input.
 * The saved result only keeps the winner and the method; the bout is
 * deterministic, so the same input reproduces rounds, punches and damage.
 */
import { simulateBout, type BoutInput } from "@boxing-manager/sim-core/bout";
import { getCombo } from "@boxing-manager/sim-core/combos";
import {
  buildQuickBoutInput,
  plansForSide,
  type QuickBattleDoc,
  type QuickBattleSide,
} from "@boxing-manager/sim-core/quickBattle";
import {
  normalizeTactic,
  tacticLabel,
  tacticRelation,
} from "@boxing-manager/sim-core/tactics";
import type { RoundPlan, TacticId } from "@boxing-manager/sim-core/types";
import { actionLabel } from "./prepActions";
import { damageTakenBySide, type FaceDamageLevel } from "./faceDamage";
import { GUARD_LABELS } from "./trainingLabels";
import { summarizeBout, type FightSummary } from "../utils/fightPlayback";

export type QuickBattleCornerPlan = {
  side: "a" | "b";
  name: string;
  moves: string[];
  tactics: string[];
  guards: string[];
};

export type QuickBattleRoundCorner = {
  tactic: TacticId;
  tacticLabel: string;
  guard: string;
  guardLabel: string;
  moves: string[];
  damageTaken: number;
  punchesLanded: number;
  punchesThrown: number;
  knockdowns: number;
};

export type QuickBattleRoundDetail = {
  round: number;
  tacticWinner: "a" | "b" | "draw";
  tacticLine: string;
  a: QuickBattleRoundCorner;
  b: QuickBattleRoundCorner;
};

export type QuickBattleResultView = {
  summary: FightSummary;
  faces: { a: FaceDamageLevel; b: FaceDamageLevel };
  plans: { a: QuickBattleCornerPlan; b: QuickBattleCornerPlan };
  rounds: QuickBattleRoundDetail[];
};

export function guardLabel(id: string): string {
  return GUARD_LABELS[id] ?? id;
}

export function sideDisplayName(side: QuickBattleSide): string {
  return side.nickname ? `${side.name} «${side.nickname}»` : side.name;
}

function planMoves(plan: RoundPlan): string[] {
  const ids = [
    plan.slot1,
    plan.slot2,
    plan.slot3,
    plan.slot4,
    plan.slot5,
    plan.slot6,
    plan.combo,
  ].filter((id): id is string => Boolean(id));
  return ids.map((id) => getCombo(id)?.name ?? actionLabel(id));
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

function cornerPlan(
  side: "a" | "b",
  battleSide: QuickBattleSide,
  plans: RoundPlan[],
): QuickBattleCornerPlan {
  return {
    side,
    name: sideDisplayName(battleSide),
    moves: unique(plans.flatMap(planMoves)),
    tactics: unique(plans.map((plan) => tacticLabel(normalizeTactic(plan.tactica)))),
    guards: unique(plans.map((plan) => guardLabel(plan.guardia))),
  };
}

function roundCorner(
  plan: RoundPlan,
  stats: {
    punchesLanded: number;
    punchesThrown: number;
    knockdownsScored: number;
  },
  damageTaken: number,
): QuickBattleRoundCorner {
  const tactic = normalizeTactic(plan.tactica);
  return {
    tactic,
    tacticLabel: tacticLabel(tactic),
    guard: plan.guardia,
    guardLabel: guardLabel(plan.guardia),
    moves: planMoves(plan),
    damageTaken: Math.round(damageTaken * 10) / 10,
    punchesLanded: stats.punchesLanded,
    punchesThrown: stats.punchesThrown,
    knockdowns: stats.knockdownsScored,
  };
}

function tacticLine(
  round: number,
  aName: string,
  bName: string,
  aTactic: TacticId,
  bTactic: TacticId,
): { winner: "a" | "b" | "draw"; line: string } {
  const relation = tacticRelation(aTactic, bTactic);
  if (relation === "advantage") {
    return {
      winner: "a",
      line: `Round ${round}: gana la táctica ${tacticLabel(aTactic)} de ${aName}.`,
    };
  }
  if (relation === "disadvantage") {
    return {
      winner: "b",
      line: `Round ${round}: gana la táctica ${tacticLabel(bTactic)} de ${bName}.`,
    };
  }
  return {
    winner: "draw",
    line: `Round ${round}: las tácticas empatan.`,
  };
}

function boutInputOf(battle: QuickBattleDoc): BoutInput {
  return battle.boutInput ?? buildQuickBoutInput(battle);
}

/** Faces, totals, both plans and the round-by-round breakdown. */
export function quickBattleResultView(
  battle: QuickBattleDoc,
): QuickBattleResultView | null {
  if (!battle.result) return null;
  const input = boutInputOf(battle);
  const bout = simulateBout(input);
  const summary = summarizeBout(bout);
  const outcome =
    summary.winner === "a" ? "win" : summary.winner === "b" ? "loss" : "draw";
  const faces = damageTakenBySide({
    outcome,
    damageByMove: {
      player: summary.damageByMove.a,
      rival: summary.damageByMove.b,
    },
  });
  const plansA = plansForSide(battle.a);
  const plansB = plansForSide(battle.b);
  const nameA = sideDisplayName(battle.a);
  const nameB = sideDisplayName(battle.b);
  const rounds = bout.roundStats.map((stats, index) => {
    const planA = plansA[Math.min(index, plansA.length - 1)] ?? plansA[0]!;
    const planB = plansB[Math.min(index, plansB.length - 1)] ?? plansB[0]!;
    const tactic = tacticLine(
      stats.round,
      nameA,
      nameB,
      normalizeTactic(planA.tactica),
      normalizeTactic(planB.tactica),
    );
    return {
      round: stats.round,
      tacticWinner: tactic.winner,
      tacticLine: tactic.line,
      a: roundCorner(planA, stats.fighter1, stats.fighter2.damageDealt),
      b: roundCorner(planB, stats.fighter2, stats.fighter1.damageDealt),
    };
  });
  return {
    summary,
    faces: { a: faces.player, b: faces.rival },
    plans: {
      a: cornerPlan("a", battle.a, plansA),
      b: cornerPlan("b", battle.b, plansB),
    },
    rounds,
  };
}
