import type { GameEvent } from "@boxing-manager/sim-core/types";
import { EVENT_HOLD_MULTIPLIER, EVENT_INTERVAL_MS } from "../config/fightTiming";

/** Base ms (speed ×1) an event stays on screen before advancing. */
export function eventHoldMs(event: GameEvent | null | undefined): number {
  if (!event) return EVENT_INTERVAL_MS;
  let mult: number = EVENT_HOLD_MULTIPLIER.default;
  if (event.highlight === "knockdown" || event.type === "KNOCKDOWN") {
    mult = EVENT_HOLD_MULTIPLIER.knockdown;
  } else if (event.highlight === "epic") {
    mult = EVENT_HOLD_MULTIPLIER.epic;
  } else if (event.highlight === "critical") {
    mult = EVENT_HOLD_MULTIPLIER.critical;
  } else if (event.highlight === "major") {
    mult = EVENT_HOLD_MULTIPLIER.major;
  } else if (event.highlight === "phase") {
    mult = EVENT_HOLD_MULTIPLIER.phase;
  }
  return Math.round(EVENT_INTERVAL_MS * mult);
}

export type RoundBreakInfo = {
  /** Round that just ended. */
  endedRound: number;
  /** Round about to start. */
  nextRound: number;
};

function roundOf(event: GameEvent | undefined): number | null {
  const r = event?.data?.round;
  return typeof r === "number" ? r : null;
}

/**
 * A rest happens only after a `round_end` that is followed by another
 * `round_start` in the log — so the number of pauses always matches the
 * rounds of the event (friendly 3 → 2 pauses, ranking 5 → 4 pauses).
 */
export function roundBreakAt(
  log: GameEvent[],
  index: number,
): RoundBreakInfo | null {
  const ev = log[index];
  if (!ev || ev.type !== "round_end") return null;
  for (let i = index + 1; i < log.length; i++) {
    const next = log[i];
    if (next?.type === "round_start") {
      const ended = roundOf(ev) ?? 1;
      return { endedRound: ended, nextRound: roundOf(next) ?? ended + 1 };
    }
    if (next?.type === "match_end" || next?.type === "KO" || next?.type === "TKO") {
      return null;
    }
  }
  return null;
}

/** Round shown in the HUD for the given log position. */
export function roundAt(log: GameEvent[], index: number): number {
  for (let i = Math.min(index, log.length - 1); i >= 0; i--) {
    const ev = log[i];
    if (ev?.type === "round_start") return roundOf(ev) ?? 1;
  }
  return 1;
}

/**
 * Index of the next `round_start` after `index`, or the last event when the
 * current round is the final one (Adelantar round → end of fight).
 */
export function nextRoundSeekIndex(log: readonly GameEvent[], index: number): number {
  if (log.length === 0) return 0;
  for (let i = Math.max(0, index) + 1; i < log.length; i++) {
    if (log[i]?.type === "round_start") return i;
  }
  return log.length - 1;
}

/** Index of the last event (match_end / fight result). */
export function fightEndSeekIndex(log: readonly GameEvent[]): number {
  return Math.max(0, log.length - 1);
}
