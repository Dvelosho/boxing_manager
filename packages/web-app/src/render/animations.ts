import type { GameEvent } from "@boxing-manager/sim-core/types";
import type { FighterAnim } from "./sprites";
import { ANIM_FRAME_COUNTS } from "./sprites";
import {
  DEFAULT_FIGHTER_IDS,
  opponentOf,
  sideOfFighter,
  type FighterIds,
  type Side,
} from "../utils/corners";

export type AnimState = {
  anim: FighterAnim;
  frame: number;
  elapsedMs: number;
  loop: boolean;
};

const FRAME_MS = 1000 / 12;

export function createAnimState(
  anim: FighterAnim = "idle",
  loop = true,
): AnimState {
  return { anim, frame: 0, elapsedMs: 0, loop };
}

export function tickAnim(state: AnimState, dtMs: number): AnimState {
  const next = { ...state, elapsedMs: state.elapsedMs + dtMs };
  const max = ANIM_FRAME_COUNTS[state.anim] ?? 1;
  while (next.elapsedMs >= FRAME_MS) {
    next.elapsedMs -= FRAME_MS;
    next.frame += 1;
    if (next.frame >= max) {
      next.frame = state.loop ? 0 : max - 1;
    }
  }
  return next;
}

export function playOnce(anim: FighterAnim): AnimState {
  return createAnimState(anim, false);
}

const PUNCH_ANIM: Record<string, FighterAnim> = {
  jab: "jab",
  jab_body: "jab",
  cross: "cross",
  directo: "cross",
  overhand: "cross",
  long_guard_play: "cross",
  peek_pressure: "hook",
  hook: "hook",
  gancho: "hook",
  hook_body: "hook",
  check_hook: "hook",
  liver_shot: "hook",
  clinch_work: "uppercut",
  uppercut: "uppercut",
};

export const PUNCH_ANIMS: ReadonlySet<FighterAnim> = new Set([
  "jab",
  "cross",
  "hook",
  "uppercut",
]);

/** Sprite animation for a sim-core punch id. */
export function punchAnim(actionId: unknown): FighterAnim {
  return (typeof actionId === "string" && PUNCH_ANIM[actionId]) || "jab";
}

export type FighterCue = {
  /** One-shot animation to start (kd stays until a get-up or new round). */
  anim?: FighterAnim;
  flash?: boolean;
  bleed?: boolean;
};

export type EventCues = {
  a: FighterCue;
  b: FighterCue;
  /** Screen shake 0–1. */
  shake: number;
  /** Side that took a clean hit (impact particles), if any. */
  impact: Side | null;
  /** New round: clear knockdown poses and cuts. */
  reset: boolean;
};

const STRIKES = new Set([
  "punch_landed",
  "punch_blocked",
  "punch_missed",
  "COUNTER_HIT",
]);

/**
 * What each boxer does on screen for an event. The attacker comes from
 * `data.attackerId` (or is the opposite of `target`); the defender, the
 * knocked-down boxer or the cut one is `target`.
 */
export function eventCues(
  event: Pick<GameEvent, "type" | "target" | "data" | "highlight">,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): EventCues {
  const cues: EventCues = { a: {}, b: {}, shake: 0, impact: null, reset: false };
  const target = sideOfFighter(event.target, ids);
  const attacker =
    sideOfFighter(event.data?.attackerId, ids) ?? (target ? opponentOf(target) : null);

  if (STRIKES.has(event.type) && target && attacker) {
    cues[attacker].anim = punchAnim(event.data?.actionId);
    if (event.type === "punch_landed" || event.type === "COUNTER_HIT") {
      cues[target] = { anim: "stagger", flash: true };
      cues.impact = target;
    } else if (event.type === "punch_blocked") {
      cues[target].anim = "block";
    } else if (event.data?.evaded === true) {
      cues[target].anim = "dodge";
    }
  }
  if (event.type === "KNOCKDOWN" && target) {
    cues[target] = { anim: "kd", flash: true };
    if (attacker) cues[attacker].anim = punchAnim(event.data?.actionId);
    cues.shake = 1;
  }
  if ((event.type === "KO" || event.type === "TKO") && target) {
    cues[target].anim = "kd";
    cues.shake = 1;
  }
  if (event.type === "getup" && target) {
    cues[target].anim = event.data?.success === false ? "kd" : "getup";
  }
  if (event.type === "CUT" && target) cues[target].bleed = true;
  if (event.type === "round_start") {
    cues.reset = true;
    cues.a.anim = "idle";
    cues.b.anim = "idle";
  }
  if (event.highlight === "epic" || event.highlight === "critical") {
    cues.shake = Math.max(cues.shake, 0.7);
  }
  return cues;
}
