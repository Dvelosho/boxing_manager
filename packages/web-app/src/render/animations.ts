import type { FighterAnim } from "./sprites";
import { ANIM_FRAME_COUNTS } from "./sprites";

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
