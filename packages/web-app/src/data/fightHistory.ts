/**
 * Fight history of a boxer: finished events from his point of view, with
 * what each fight paid and whether it can be watched again.
 */
import {
  ENGINE_VERSION,
  engineVersionOf,
  isCurrentEngine,
} from "@boxing-manager/sim-core/bout";
import type {
  FightReplay,
  FightResultMethod,
  ManagerBoxer,
  ManagerEvent,
} from "./types";

export type ReplayStatus =
  | { ok: true; replay: FightReplay }
  | { ok: false; reason: "legacy" | "engine"; message: string };

export type FightHistoryEntry = {
  eventId: string;
  date: string;
  rivalName: string;
  outcome: "win" | "loss" | "draw";
  method: FightResultMethod;
  round: number | null;
  /** Purse of the fight; missing in fights saved before the economy. */
  prize: number | null;
  popularityDelta: number | null;
  /** Engine version the fight was played with (1 when saved without one). */
  engineVersion: number;
  replay: ReplayStatus;
};

export const OUTCOME_LABEL: Record<FightHistoryEntry["outcome"], string> = {
  win: "Victoria",
  loss: "Derrota",
  draw: "Empate",
};

export const METHOD_LABEL: Record<FightResultMethod, string> = {
  ko: "KO",
  tko: "KO técnico",
  decision: "Decisión",
};

/** Engine a finished fight was played with; fights saved without one count as v1. */
export function savedEngineVersion(event: Pick<ManagerEvent, "result">): number {
  return engineVersionOf(event.result?.replay?.engineVersion);
}

/** Whether a finished event can be replayed with the current engine. */
export function replayStatus(event: Pick<ManagerEvent, "result">): ReplayStatus {
  const replay = event.result?.replay;
  const version = savedEngineVersion(event);
  if (!replay) {
    return {
      ok: false,
      reason: "legacy",
      message: `Pelea guardada antes del historial (motor v${version}): no se puede ver de nuevo. Se muestra el resultado guardado.`,
    };
  }
  if (!isCurrentEngine(replay.engineVersion)) {
    return {
      ok: false,
      reason: "engine",
      message: `Simulada con el motor v${version}; el motor actual (v${ENGINE_VERSION}) la resolvería distinto. Se muestra el resultado guardado.`,
    };
  }
  return { ok: true, replay };
}

/** Finished fights of a boxer, newest first. */
export function boxerFightHistory(
  events: readonly ManagerEvent[],
  boxers: readonly ManagerBoxer[],
  boxerId: string,
): FightHistoryEntry[] {
  return events
    .filter((e) => e.boxerId === boxerId && e.status === "done" && e.result)
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        (b.result!.finishedAt ?? "").localeCompare(a.result!.finishedAt ?? ""),
    )
    .map((e) => {
      const r = e.result!;
      return {
        eventId: e.id,
        date: e.date,
        rivalName:
          r.rivalName ??
          r.replay?.names.b ??
          boxers.find((b) => b.id === e.rivalId)?.name ??
          "Rival retirado",
        outcome: r.outcome,
        method: r.method ?? "decision",
        round: r.round ?? null,
        prize: r.economy?.prize.amount ?? null,
        popularityDelta: r.economy?.popularityDelta ?? null,
        engineVersion: savedEngineVersion(e),
        replay: replayStatus(e),
      };
    });
}

/**
 * Saves made before the history: finished fights keep the rival's name while
 * he is still stored (generated rivals can be dropped later).
 */
export function withRivalNames(
  events: readonly ManagerEvent[],
  boxers: readonly ManagerBoxer[],
): ManagerEvent[] {
  return events.map((e) => {
    if (!e.result || e.result.rivalName) return e;
    const name = boxers.find((b) => b.id === e.rivalId)?.name;
    return name ? { ...e, result: { ...e.result, rivalName: name } } : e;
  });
}
