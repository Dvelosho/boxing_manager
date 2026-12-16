/**
 * Builds sim-core's bout input from the stored manager data: the player's
 * boxer with the plan confirmed in prep, the real rival and a seed that only
 * depends on stable ids and dates, so reloading replays the same fight.
 */
import {
  fightSeed,
  type BoutFighter,
  type BoutInput,
} from "@boxing-manager/sim-core/bout";
import { combinedStartEnergy } from "@boxing-manager/sim-core/fatigue";
import { assignAiTactics } from "@boxing-manager/sim-core/tactics";
import { normalizeRoundPlan, type RoundPlan } from "@boxing-manager/sim-core/types";
import { emptyRoundPlan } from "../stores/preparationStore";
import type { FightSummary } from "../utils/fightPlayback";
import type {
  EventPreparation,
  FightReplay,
  FightResultMethod,
  ManagerBoxer,
  ManagerEvent,
} from "./types";

/** Plan for every round: orthodox + first guard; AI picks per-round tactics. */
export function defaultPlans(boxer: ManagerBoxer, rounds: number): RoundPlan[] {
  const base = emptyRoundPlan(
    "orthodox",
    boxer.learnedGuards?.[0] ?? "alta",
  );
  const plans = Array.from({ length: rounds }, () => ({ ...base }));
  return assignAiTactics(plans, boxer.style ?? "");
}

function preparedPlans(
  boxer: ManagerBoxer,
  rounds: number,
  prep: EventPreparation | undefined,
): RoundPlan[] {
  const fallback = defaultPlans(boxer, rounds);
  if (!prep) return fallback;
  return fallback.map((plan, i) => {
    const fromPrep = prep.plansByRound[String(i + 1)];
    if (!fromPrep) return plan;
    // Postura fija + aliases legacy directo/gancho → cross/hook.
    return normalizeRoundPlan(fromPrep);
  });
}

export function boutFighter(
  boxer: ManagerBoxer,
  plans: RoundPlan[],
  style?: string,
  startEnergy?: number,
): BoutFighter {
  return {
    primaries: {
      fuerza: boxer.fuerza,
      agilidad: boxer.agilidad,
      vitalidad: boxer.vitalidad,
    },
    // Prefer prep override when non-empty; otherwise the boxer's style (may be "").
    style: style || boxer.style || "",
    skills: { ...boxer.skills },
    combosSkill: boxer.combosSkill ?? 0,
    learnedCombos: [...(boxer.learnedCombos ?? [])],
    reachCm: boxer.reachCm,
    ...(startEnergy !== undefined ? { startEnergy } : {}),
    plans,
  };
}

const METHOD_TEXT: Record<FightResultMethod, string> = {
  ko: "por KO",
  tko: "por KO técnico",
  decision: "por decisión",
};

type FightResultFields = Omit<
  NonNullable<ManagerEvent["result"]>,
  "finishedAt" | "economy" | "gym"
>;

/** Bout input and engine version of a fight that was just played. */
export type PlayedBout = { input: BoutInput; engineVersion: number };

/**
 * Event result (player's point of view) from a simulated fight. With the
 * played bout it also keeps what the history needs to replay it.
 */
export function fightEventResult(
  summary: FightSummary,
  names: { a: string; b: string },
  played?: PlayedBout,
): FightResultFields {
  const outcome =
    summary.winner === "a" ? "win" : summary.winner === "b" ? "loss" : "draw";
  const score = `${summary.score.a}-${summary.score.b}`;
  const [winner, loser] =
    summary.winner === "b" ? [names.b, names.a] : [names.a, names.b];
  const text =
    summary.winner === "draw"
      ? `${names.a} y ${names.b} empatan por decisión (${score}).`
      : summary.method === "decision"
        ? `${winner} derrota a ${loser} por decisión (${score}).`
        : `${winner} derrota a ${loser} ${METHOD_TEXT[summary.method]} en el asalto ${summary.round}.`;
  return {
    outcome,
    method: summary.method,
    round: summary.round,
    punches: { player: summary.punches.a, rival: summary.punches.b },
    knockdowns: { player: summary.knockdowns.a, rival: summary.knockdowns.b },
    score: { player: summary.score.a, rival: summary.score.b },
    damageByMove: {
      player: { ...summary.damageByMove.a },
      rival: { ...summary.damageByMove.b },
    },
    summary: text,
    rivalName: names.b,
    ...(played ? { replay: fightReplay(played, names) } : {}),
  };
}

export function fightReplay(played: PlayedBout, names: { a: string; b: string }): FightReplay {
  return {
    engineVersion: played.engineVersion,
    // Same shape it will have after a reload from localStorage.
    input: JSON.parse(JSON.stringify(played.input)) as BoutInput,
    names: { ...names },
  };
}

/** Same event, boxers and date → same seed on every reload and device. */
export function eventFightSeed(
  event: Pick<ManagerEvent, "id" | "boxerId" | "rivalId" | "date">,
): number {
  return fightSeed("pelea", event.id, event.boxerId, event.rivalId, event.date);
}

/**
 * Energy the player starts with: a weigh-in fine and training fatigue leave
 * him a little drained.
 */
export function startEnergyOf(
  event: Pick<ManagerEvent, "weighIn">,
  fatigue = 0,
): number | undefined {
  const penalty = event.weighIn?.energyPenalty ?? 0;
  return combinedStartEnergy(penalty > 0 ? 1 - penalty : undefined, fatigue);
}

function rivalPlansFor(
  event: ManagerEvent,
  rival: ManagerBoxer,
): RoundPlan[] {
  const forced = event.tutorialRivalPlans;
  if (forced && Object.keys(forced).length > 0) {
    const fallback = defaultPlans(rival, event.rounds);
    return fallback.map((plan, i) => {
      const fromForced = forced[String(i + 1)];
      return fromForced ? normalizeRoundPlan(fromForced) : plan;
    });
  }
  return defaultPlans(rival, event.rounds);
}

/** Player is fighter1 (blue corner, A); the rival is fighter2 (red, B). */
export function boutInputFor(
  event: ManagerEvent,
  player: ManagerBoxer,
  rival: ManagerBoxer,
): BoutInput {
  const prep = event.preparation;
  return {
    rounds: event.rounds,
    seed: eventFightSeed(event),
    fighter1: boutFighter(
      player,
      preparedPlans(player, event.rounds, prep),
      prep?.playerStyle,
      startEnergyOf(event, player.fatigue ?? 0),
    ),
    fighter2: boutFighter(rival, rivalPlansFor(event, rival)),
  };
}
