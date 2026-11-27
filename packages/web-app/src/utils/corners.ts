import type { GameEvent } from "@boxing-manager/sim-core/types";
import {
  CORNER_PALETTE,
  FIGHTER_CORNER,
  type CornerOrNeutral,
  type CornerPalette,
} from "../config/corners";

export type FighterIds = { a: string; b: string };
export type Side = "a" | "b";

export const DEFAULT_FIGHTER_IDS: FighterIds = { a: "fighter1", b: "fighter2" };

/** Which boxer a fighter id refers to, or null when it is not one of them. */
export function sideOfFighter(
  id: unknown,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): Side | null {
  if (id === ids.a) return "a";
  if (id === ids.b) return "b";
  return null;
}

export function opponentOf(side: Side): Side {
  return side === "a" ? "b" : "a";
}

const ATTACKER_EVENTS = new Set([
  "punch_landed",
  "punch_missed",
  "punch_blocked",
  "COUNTER_HIT",
  "combo",
]);

/** Events that never belong to a boxer: they keep the neutral colour. */
const NEUTRAL_EVENTS = new Set([
  "round_start",
  "round_end",
  "match_end",
  "KO",
  "TKO",
]);

/**
 * Boxer an event is about. Strikes belong to the attacker (`data.attackerId`,
 * or the opposite of `target`); knockdowns, get-ups, cuts and other
 * per-boxer events belong to `target`. Round / result events have no side.
 */
export function eventSide(
  event: Pick<GameEvent, "type" | "target" | "data">,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): Side | null {
  if (NEUTRAL_EVENTS.has(event.type)) return null;
  const targetSide = sideOfFighter(event.target, ids);
  if (ATTACKER_EVENTS.has(event.type)) {
    const attacker = sideOfFighter(event.data?.attackerId, ids);
    if (attacker) return attacker;
    if (event.type === "combo") return targetSide;
    return targetSide ? opponentOf(targetSide) : null;
  }
  return targetSide;
}

/** Corner colour bucket for an event (neutral when it has no boxer). */
export function eventCorner(
  event: Pick<GameEvent, "type" | "target" | "data"> | null | undefined,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): CornerOrNeutral {
  if (!event) return "neutral";
  const side = eventSide(event, ids);
  return side ? FIGHTER_CORNER[side] : "neutral";
}

export function paletteFor(corner: CornerOrNeutral): CornerPalette {
  return CORNER_PALETTE[corner];
}

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

/** WCAG contrast ratio between two `#rrggbb` colours. */
export function contrastRatio(fg: string, bg: string): number {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
