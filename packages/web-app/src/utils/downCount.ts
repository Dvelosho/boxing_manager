import type { GameEvent } from "@boxing-manager/sim-core/types";
import {
  COUNT_BELL,
  COUNT_LEAD_MS,
  COUNT_MAX,
  COUNT_STEP_MS,
  GETUP_SLOWMO_EVENTS,
} from "../config/fightTiming";
import { DEFAULT_FIGHTER_IDS, sideOfFighter, type FighterIds, type Side } from "./corners";

/**
 * A boxer on the canvas, read from the playback log: from his KNOCKDOWN up to
 * the event that settles it. Pure: the same log always gives the same answer.
 */
export type DownSequence = {
  /** Index of the KNOCKDOWN event. */
  start: number;
  /** Last event of the sequence (the get-up / KO, or the last event before the bell). */
  end: number;
  target: string;
  side: Side | null;
  /** stands: gets up · out: counted out (KO) · bell: saved by the bell. */
  kind: "stands" | "out" | "bell";
  /** Count at which the sequence settles (the one the boxer stands or is out at). */
  endCount: number;
};

/** Count a get-up / KO event is placed at, or null for any other event. */
export function countOfEvent(event: GameEvent | undefined): number | null {
  if (!event) return null;
  if (event.type === "getup" && typeof event.data.count === "number") {
    return event.data.count;
  }
  if (event.type === "KO" && event.category === "getup") return COUNT_MAX;
  return null;
}

function isStand(event: GameEvent): boolean {
  return event.type === "getup" && event.data.success !== false;
}

function resolveSequence(
  log: readonly GameEvent[],
  start: number,
  ids: FighterIds,
): DownSequence | null {
  const kd = log[start];
  if (!kd) return null;
  let end = start;
  for (let i = start + 1; i < log.length; i++) {
    const ev = log[i]!;
    if (ev.type === "round_start" || ev.type === "round_end" || ev.type === "match_end") {
      return { start, end, target: kd.target, side: sideOfFighter(kd.target, ids), kind: "bell", endCount: COUNT_BELL };
    }
    if (ev.type === "TKO") return null;
    if (ev.type === "KO" && ev.category !== "getup") return null;
    if (ev.target === kd.target && isStand(ev)) {
      return { start, end: i, target: kd.target, side: sideOfFighter(kd.target, ids), kind: "stands", endCount: countOfEvent(ev) ?? COUNT_MAX };
    }
    if (ev.target === kd.target && ev.type === "KO") {
      return { start, end: i, target: kd.target, side: sideOfFighter(kd.target, ids), kind: "out", endCount: COUNT_MAX };
    }
    end = i;
  }
  return { start, end, target: kd.target, side: sideOfFighter(kd.target, ids), kind: "bell", endCount: COUNT_BELL };
}

/** The knockdown sequence that contains `index`, or null when nobody is down. */
export function downSequenceAt(
  log: readonly GameEvent[],
  index: number,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): DownSequence | null {
  for (let i = Math.min(index, log.length - 1); i >= 0; i--) {
    const ev = log[i]!;
    if (ev.type === "round_start" || ev.type === "round_end") return null;
    if (ev.type === "KNOCKDOWN") {
      const seq = resolveSequence(log, i, ids);
      return seq && index <= seq.end ? seq : null;
    }
  }
  return null;
}

/** Time (ms at ×1, from the knockdown) at which the referee says `count`. */
export function countTimeMs(count: number): number {
  return COUNT_LEAD_MS + (Math.max(1, count) - 1) * COUNT_STEP_MS;
}

/** Count shown `ms` after the knockdown: 0 on the lead beat, then 1..COUNT_MAX. */
export function countAtTime(ms: number): number {
  if (ms < COUNT_LEAD_MS) return 0;
  return Math.min(COUNT_MAX, Math.floor((ms - COUNT_LEAD_MS) / COUNT_STEP_MS) + 1);
}

/** Time into the sequence at which `log[index]` starts being shown. */
export function downOffsetMs(
  log: readonly GameEvent[],
  seq: DownSequence,
  index: number,
): number {
  if (index <= seq.start) return 0;
  for (let i = index; i > seq.start; i--) {
    const c = countOfEvent(log[i]);
    if (c !== null) return countTimeMs(c);
  }
  return 0;
}

function nextCountIndex(log: readonly GameEvent[], seq: DownSequence, index: number): number {
  for (let i = index + 1; i <= seq.end; i++) {
    if (countOfEvent(log[i]) !== null) return i;
  }
  return -1;
}

/**
 * Base ms (speed ×1) `log[index]` stays on screen while its boxer is down, so
 * the count runs between the knockdown and the get-up. Null when the event
 * keeps its usual hold (outside a count, or the get-up / KO that ends it).
 */
export function downHoldMs(
  log: readonly GameEvent[],
  index: number,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): number | null {
  const seq = downSequenceAt(log, index, ids);
  if (!seq) return null;
  const own = countOfEvent(log[index]);
  if (own !== null && index === seq.end) return null;
  const next = nextCountIndex(log, seq, index);
  if (next < 0) {
    return index === seq.start && seq.kind === "bell"
      ? countTimeMs(COUNT_BELL) + COUNT_STEP_MS
      : null;
  }
  const nextCount = countOfEvent(log[next])!;
  const from = own !== null ? countTimeMs(own) : 0;
  return Math.max(0, countTimeMs(nextCount) - from);
}

export type DownCountState = {
  seq: DownSequence;
  /** Number the referee is at (0 while the knockdown is still sinking in). */
  count: number;
  /** True once the boxer is up or out and the count no longer runs. */
  settled: boolean;
};

/** Count to show at `log[index]` after `elapsedMs` (base ms) on that event. */
export function downCountAt(
  log: readonly GameEvent[],
  index: number,
  elapsedMs: number,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): DownCountState | null {
  const seq = downSequenceAt(log, index, ids);
  if (!seq) return null;
  const standing = index === seq.end && seq.kind === "stands";
  const offset = downOffsetMs(log, seq, index);
  const count = standing ? seq.endCount : Math.min(seq.endCount, countAtTime(offset + elapsedMs));
  return { seq, count, settled: index === seq.end && seq.kind !== "bell" };
}

/** True when `log[index]` is a boxer getting back on his feet. */
export function isStandEvent(log: readonly GameEvent[], index: number): boolean {
  const ev = log[index];
  return !!ev && isStand(ev);
}

/**
 * Whether `log[index]` is part of the slow motion after a get-up: the get-up
 * itself and the next events, up to the next round boundary.
 */
export function isSlowMoAt(log: readonly GameEvent[], index: number): boolean {
  for (let back = 0; back < GETUP_SLOWMO_EVENTS; back++) {
    const i = index - back;
    if (i < 0) return false;
    const ev = log[i];
    if (!ev) return false;
    if (ev.type === "round_start" || ev.type === "round_end") return false;
    if (isStand(ev)) return true;
  }
  return false;
}

/** Amber at the start of the count turning to red at the end (hsl hue 45 → 0). */
export function countColor(count: number): string {
  const t = Math.min(1, Math.max(0, (count - 1) / (COUNT_MAX - 1)));
  const hue = Math.round(45 * (1 - t));
  return `hsl(${hue} 95% ${Math.round(58 - 6 * t)}%)`;
}
