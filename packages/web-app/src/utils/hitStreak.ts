import type { GameEvent } from "@boxing-manager/sim-core/types";
import { STREAK_ZOOM_MIN_HITS } from "../config/fightTiming";
import {
  DEFAULT_FIGHTER_IDS,
  opponentOf,
  sideOfFighter,
  type FighterIds,
  type Side,
} from "./corners";

export type HitStreak = {
  /** Boxer who is landing the consecutive hits. */
  side: Side;
  /** Hits in a row up to and including the event at `index`. */
  hits: number;
};

/** Events where a punch actually reached the opponent. */
const CONNECT_TYPES = new Set(["punch_landed", "COUNTER_HIT"]);

function connectSide(event: GameEvent, ids: FighterIds): Side | null {
  if (!CONNECT_TYPES.has(event.type)) return null;
  const attacker = sideOfFighter(event.data?.attackerId, ids);
  if (attacker) return attacker;
  const defender = sideOfFighter(event.target, ids);
  if (!defender) return null;
  return opponentOf(defender);
}

/**
 * Streak of consecutive landed hits that ends exactly at `log[index]`.
 * Returns null when that event is not a landed hit or the streak is shorter
 * than `minHits`. Misses, blocks and other events in between do not break the
 * streak; a landed hit by the rival or a new round does.
 * Pure: the same log and index always give the same answer.
 */
export function detectHitStreak(
  log: readonly GameEvent[],
  index: number,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
  minHits: number = STREAK_ZOOM_MIN_HITS,
): HitStreak | null {
  const current = log[index];
  if (!current) return null;
  const side = connectSide(current, ids);
  if (!side) return null;

  let hits = 1;
  for (let i = index - 1; i >= 0; i--) {
    const ev = log[i];
    if (!ev) continue;
    if (ev.type === "round_start" || ev.type === "round_end") break;
    const other = connectSide(ev, ids);
    if (!other) continue;
    if (other !== side) break;
    hits++;
  }
  return hits >= minHits ? { side, hits } : null;
}
