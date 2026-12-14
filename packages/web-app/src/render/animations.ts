import type { CombatDistance, GameEvent } from "@boxing-manager/sim-core/types";
import {
  ANIM_STATES,
  DOWN_ANIMS,
  FRAME_MS,
  PUNCH_ANIMS,
  type FighterAnim,
} from "./animStates";
import {
  DEFAULT_FIGHTER_IDS,
  opponentOf,
  sideOfFighter,
  type FighterIds,
  type Side,
} from "../utils/corners";
import { ringDistanceOf, visualsOf } from "../utils/fightPlayback";

export { PUNCH_ANIMS };

export type AnimState = {
  anim: FighterAnim;
  /** Frames of the art (or procedural figure) drawing this state. */
  frames: number;
  frame: number;
  /** Base-time ms (×1) since the state started. */
  elapsedMs: number;
  /** A non-looping state reached its end. */
  done: boolean;
  /** State to play when this one ends instead of `idle`. */
  next: FighterAnim | null;
  /** Extra punches to play after `anim` (combo sequences). */
  queue: FighterAnim[];
};

export function createAnimState(
  anim: FighterAnim = "idle",
  frames: number = ANIM_STATES[anim].frames,
  next: FighterAnim | null = null,
  queue: readonly FighterAnim[] = [],
): AnimState {
  return {
    anim,
    frames: Math.max(1, frames),
    frame: 0,
    elapsedMs: 0,
    done: false,
    next,
    queue: [...queue],
  };
}

/** Base-time length of a non-looping state: its frames or its minimum, whichever is longer. */
export function animDurationMs(anim: FighterAnim, frames: number): number {
  return Math.max(Math.max(1, frames) * FRAME_MS, ANIM_STATES[anim].minMs);
}

/**
 * Advances a state by `dtMs` of base time (callers scale real time by the
 * playback speed). Looping states wrap; the rest spread their frames over
 * `animDurationMs` and flag `done` only after the last frame was shown.
 */
export function tickAnim(state: AnimState, dtMs: number): AnimState {
  const elapsedMs = state.elapsedMs + dtMs;
  const frames = Math.max(1, state.frames);
  if (ANIM_STATES[state.anim].end === "loop") {
    return { ...state, elapsedMs, frame: Math.floor(elapsedMs / FRAME_MS) % frames };
  }
  const duration = animDurationMs(state.anim, frames);
  const frame = Math.min(frames - 1, Math.floor((elapsedMs / duration) * frames));
  return { ...state, elapsedMs, frame, done: elapsedMs >= duration };
}

/**
 * State after `state` finished, or null when it keeps going (loops, holds
 * without a queued state, or still running). Combo queues play before `next`.
 */
export function followUp(state: AnimState): FighterAnim | null {
  if (!state.done) return null;
  const end = ANIM_STATES[state.anim].end;
  if (end === "idle") {
    if (state.queue.length > 0) return state.queue[0]!;
    return state.next ?? "idle";
  }
  if (end === "hold") return state.next;
  return null;
}

/**
 * Builds the next `AnimState` after `followUp` (preserves remaining combo
 * queue). Returns null when the current state should keep going.
 */
export function advanceAnim(
  state: AnimState,
  framesOf: (anim: FighterAnim) => number,
): AnimState | null {
  const next = followUp(state);
  if (!next) return null;
  if (state.queue.length > 0 && next === state.queue[0]) {
    return createAnimState(next, framesOf(next), state.next, state.queue.slice(1));
  }
  return createAnimState(next, framesOf(next));
}

/**
 * Explicit family overrides for catalog ids that do not follow the prefix
 * heuristics below (aliases, style punches, clinch work).
 */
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
  clinch_control: "uppercut",
  clinch_exit_punch: "uppercut",
  clinch_maul: "uppercut",
  uppercut: "uppercut",
};

/**
 * Maps a sim-core offensive action id to the sprite family shown on canvas.
 * Covers every catalog punch via explicit map + prefix/alias rules so the
 * animation never invents a jab when the log says hook/cross/uppercut.
 */
export function punchAnim(actionId: unknown): FighterAnim {
  if (typeof actionId !== "string" || actionId.length === 0) return "jab";
  const mapped = PUNCH_ANIM[actionId];
  if (mapped) return mapped;
  if (actionId.startsWith("jab")) return "jab";
  if (
    actionId.startsWith("cross") ||
    actionId === "directo" ||
    actionId.startsWith("overhand") ||
    actionId.startsWith("long_guard")
  ) {
    return "cross";
  }
  if (
    actionId.startsWith("hook") ||
    actionId.startsWith("gancho") ||
    actionId.includes("hook") ||
    actionId.startsWith("liver") ||
    actionId.startsWith("peek_")
  ) {
    return "hook";
  }
  if (actionId.startsWith("uppercut") || actionId.startsWith("clinch_")) {
    return "uppercut";
  }
  return "jab";
}

/**
 * Maps a defensive action id to a dodge family for the comic rig.
 * Unknown / missing → pull-back (default evade).
 */
export function dodgeAnimFromDefense(actionId: unknown): FighterAnim {
  if (typeof actionId !== "string") return "dodge_pull";
  if (
    actionId === "esquiva_slip_izq" ||
    actionId === "esquiva_slip_counter_izq"
  ) {
    return "dodge_slip_l";
  }
  if (
    actionId === "esquiva_slip_der" ||
    actionId === "esquiva_slip_counter_der" ||
    actionId === "esquiva_counter_slip"
  ) {
    return "dodge_slip_r";
  }
  if (actionId.startsWith("esquiva")) return "dodge_pull";
  return "dodge_pull";
}

/** Defensive `info` moves and footwork (see PlaybackVisual). */
const DEFENSIVE_ANIM: Record<string, FighterAnim> = {
  esquiva: "dodge_pull",
  esquiva_adelante: "dodge_pull",
  esquiva_slip_izq: "dodge_slip_l",
  esquiva_slip_der: "dodge_slip_r",
  esquiva_counter_slip: "dodge_slip_r",
  esquiva_slip_counter_izq: "dodge_slip_l",
  esquiva_slip_counter_der: "dodge_slip_r",
  guardia: "guard_up",
  clinch: "clinch",
  clinch_break: "clinch",
  clinch_dirty: "clinch",
  respiro: "breathe",
  juegoPies: "walk",
  juegoPies_atras: "walk",
  juegoPies_lateral: "walk",
  juegoPies_angle: "walk",
  juegoPies_circle: "walk",
};

export type FighterCue = {
  /** State to start (down states stay until a get-up, a KO or a new round). */
  anim?: FighterAnim;
  /** State queued after `anim` ends instead of idle (get-up → wobble). */
  next?: FighterAnim;
  /** Further punches after `anim` (combo); played before `next`. */
  queue?: FighterAnim[];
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
  /** The hit was a counter (stronger impact). */
  counter: boolean;
  /** New round: clear knockdown poses and cuts. */
  reset: boolean;
  /** Ring distance after the event (boxers stand closer or farther). */
  distance: CombatDistance;
};

const STRIKES = new Set([
  "punch_landed",
  "punch_blocked",
  "punch_missed",
  "COUNTER_HIT",
]);

/** Shake of a clean counter: noticeable, well under a knockdown's. */
const COUNTER_SHAKE = 0.35;

/**
 * What each boxer does on screen for an event. The attacker comes from
 * `data.attackerId` (or is the opposite of `target`); the defender, the
 * knocked-down boxer or the cut one is `target`. Visual signals folded into
 * the event (`data.visuals`) animate a boxer the main event leaves free.
 */
export function eventCues(
  event: Pick<GameEvent, "type" | "target" | "data" | "highlight">,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): EventCues {
  const cues: EventCues = {
    a: {},
    b: {},
    shake: 0,
    impact: null,
    counter: false,
    reset: false,
    distance: ringDistanceOf(event),
  };
  const target = sideOfFighter(event.target, ids);
  const attacker =
    sideOfFighter(event.data?.attackerId, ids) ?? (target ? opponentOf(target) : null);
  const visuals = visualsOf(event);

  if (STRIKES.has(event.type) && target && attacker) {
    cues[attacker].anim = punchAnim(event.data?.actionId);
    if (event.type === "punch_landed" || event.type === "COUNTER_HIT") {
      const counter =
        event.type === "COUNTER_HIT" ||
        visuals.some((v) => v.kind === "counter" && v.side === attacker);
      const reaction: FighterAnim = counter
        ? "wobble"
        : event.data?.punchTarget === "body"
          ? "hit_body"
          : "stagger";
      cues[target] = { anim: reaction, flash: true };
      cues.impact = target;
      if (counter) {
        cues.counter = true;
        cues.shake = COUNTER_SHAKE;
      }
    } else if (event.type === "punch_blocked") {
      cues[target].anim = "block";
    } else if (event.data?.evaded === true) {
      cues[target].anim = dodgeAnimFromDefense(event.data?.defenseId);
    }
  }
  if (event.type === "KNOCKDOWN" && target) {
    cues[target] = { anim: "kd", next: "down_loop", flash: true };
    if (attacker) cues[attacker].anim = punchAnim(event.data?.actionId);
    cues.shake = 1;
  }
  if ((event.type === "KO" || event.type === "TKO") && target) {
    cues[target].anim = "ko";
    cues.shake = 1;
  }
  if (event.type === "getup" && target) {
    if (event.data?.success === false) {
      cues[target].anim = "down_loop";
    } else {
      cues[target].anim = "getup";
      if (visuals.some((v) => v.kind === "stagger" && v.side === target)) {
        cues[target].next = "wobble";
      }
    }
  }
  if (event.type === "combo") {
    const comboAttacker =
      sideOfFighter(event.data?.attackerId, ids) ??
      sideOfFighter(event.target, ids);
    if (comboAttacker) {
      // Announce only: the narrator says the combo name. Actual punches land
      // later as punch_* events — do not preplay planned ids that may miss,
      // block, or drop mid-combo (that invented strikes the log never shows).
      cues[comboAttacker] = {
        anim: "idle",
        flash: false,
      };
    }
  }
  if (event.type === "CUT" && target) cues[target].bleed = true;
  if (event.type === "round_start") {
    cues.reset = true;
    cues.a.anim = "idle";
    cues.b.anim = "idle";
  }
  if (event.type === "match_end") {
    const winner = sideOfFighter(event.data?.winner, ids);
    if (winner) {
      cues[winner].anim = "victory";
      cues[opponentOf(winner)].anim = "defeat";
    }
  }

  for (const visual of visuals) {
    if (visual.kind !== "defensive" && visual.kind !== "footwork") continue;
    const cue = cues[visual.side];
    if (cue.anim) continue;
    const anim = visual.kind === "footwork" ? "walk" : DEFENSIVE_ANIM[visual.actionId];
    if (!anim) continue;
    cue.anim = anim;
    if (anim === "clinch" && !cues[opponentOf(visual.side)].anim) {
      cues[opponentOf(visual.side)].anim = "clinch";
    }
  }

  if (event.highlight === "epic" || event.highlight === "critical") {
    cues.shake = Math.max(cues.shake, 0.7);
  }
  return cues;
}

/**
 * Next animation of a boxer for a cue. A boxer lying on the canvas only leaves
 * it by getting up, at the next bell, or into the KO / defeat / victory poses;
 * a KO on a boxer already down skips straight to its final frame.
 */
export function applyCue(
  current: AnimState,
  cueAnim: FighterAnim | undefined,
  framesOf: (anim: FighterAnim) => number,
  next: FighterAnim | null = null,
  queue: readonly FighterAnim[] = [],
): AnimState {
  if (!cueAnim) return current;
  const down = DOWN_ANIMS.has(current.anim);
  if (down && !["getup", "idle", "ko", "down_loop", "defeat", "victory"].includes(cueAnim)) {
    return current;
  }
  if (down && cueAnim === "defeat") return current;
  if (current.anim === "ko" && cueAnim === "down_loop") return current;
  const state = createAnimState(cueAnim, framesOf(cueAnim), next, queue);
  if (cueAnim === "ko" && down) {
    return tickAnim(state, animDurationMs("ko", state.frames));
  }
  return state;
}
