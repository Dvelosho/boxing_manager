import type { GameEvent } from "@boxing-manager/sim-core/types";

/** Used only when a log's round_start does not carry `ritmoMax`. */
export const RITMO_FALLBACK_MAX = 12;

export type RitmoAt = { a: number; b: number; max: number };

/**
 * Ritmo of both boxers at a log position: the latest `data.ritmo` snapshot
 * since the round_start of the current round (ritmo restarts at 0 each round).
 */
export function ritmoAt(
  log: GameEvent[],
  index: number,
  ids: { a: string; b: string } = { a: "fighter1", b: "fighter2" },
): RitmoAt {
  let a: number | null = null;
  let b: number | null = null;
  let max = RITMO_FALLBACK_MAX;
  for (let i = Math.min(index, log.length - 1); i >= 0; i--) {
    const ev = log[i];
    if (!ev) continue;
    if (ev.type === "round_start") {
      const m = ev.data?.ritmoMax;
      if (typeof m === "number" && m > 0) max = m;
      break;
    }
    const snap = ev.data?.ritmo as Record<string, unknown> | undefined;
    if (!snap || typeof snap !== "object") continue;
    const va = snap[ids.a];
    const vb = snap[ids.b];
    if (a === null && typeof va === "number") a = va;
    if (b === null && typeof vb === "number") b = vb;
  }
  return { a: a ?? 0, b: b ?? 0, max };
}
