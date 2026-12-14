/**
 * Animation states of a boxer on the ring canvas: the contract shared with the
 * artist (docs/necesidades-de-arte.md §3.3 and §3.6). File and atlas animation
 * names must match these ids exactly.
 */

export const FIGHTER_ANIMS = [
  "idle",
  "jab",
  "cross",
  "hook",
  "uppercut",
  "dodge",
  "dodge_slip_l",
  "dodge_slip_r",
  "dodge_pull",
  "block",
  "stagger",
  "wobble",
  "kd",
  "getup",
  "ko",
  "victory",
  "down_loop",
  "hit_body",
  "walk",
  "guard_up",
  "clinch",
  "breathe",
  "defeat",
] as const;

export type FighterAnim = (typeof FIGHTER_ANIMS)[number];

/**
 * What happens when a state runs out of frames:
 * - `loop`: starts over (idle, victory, down_loop);
 * - `hold`: stays on the last frame until another state replaces it;
 * - `idle`: returns to `idle` (or to the queued next state).
 */
export type AnimEnd = "loop" | "hold" | "idle";

export type AnimStateSpec = {
  /** Spanish name used with the artist and in the docs. */
  label: string;
  /** Part of the stage-1 delivery (one pose per state). */
  required: boolean;
  end: AnimEnd;
  /** Frames drawn by the procedural fallback / suggested for stage 2. */
  frames: number;
  /**
   * Minimum time on screen at ×1 for non-looping states, so a single stage-1
   * pose stays readable instead of flashing for one 12 fps frame.
   */
  minMs: number;
  /** State drawn instead when the art lacks this one (null: none). */
  fallback: FighterAnim | null;
};

/** Base frame rate of every state (frames run faster at ×2 / ×4). */
export const ANIM_FPS = 12;
export const FRAME_MS = 1000 / ANIM_FPS;

export const ANIM_STATES: Record<FighterAnim, AnimStateSpec> = {
  idle: { label: "Guardia en espera", required: true, end: "loop", frames: 4, minMs: 0, fallback: null },
  jab: { label: "Jab", required: true, end: "idle", frames: 3, minMs: 300, fallback: "cross" },
  cross: { label: "Cross / directo", required: true, end: "idle", frames: 4, minMs: 340, fallback: "jab" },
  hook: { label: "Gancho", required: true, end: "idle", frames: 4, minMs: 360, fallback: "cross" },
  uppercut: { label: "Uppercut", required: true, end: "idle", frames: 5, minMs: 400, fallback: "hook" },
  dodge: { label: "Esquiva", required: true, end: "idle", frames: 3, minMs: 320, fallback: null },
  /** Presentation-only slip left; sprite art falls back to `dodge`. */
  dodge_slip_l: {
    label: "Slip izquierda",
    required: false,
    end: "idle",
    frames: 3,
    minMs: 300,
    fallback: "dodge",
  },
  dodge_slip_r: {
    label: "Slip derecha",
    required: false,
    end: "idle",
    frames: 3,
    minMs: 300,
    fallback: "dodge",
  },
  dodge_pull: {
    label: "Pull-back",
    required: false,
    end: "idle",
    frames: 3,
    minMs: 300,
    fallback: "dodge",
  },
  block: { label: "Bloqueo", required: true, end: "idle", frames: 2, minMs: 320, fallback: null },
  stagger: { label: "Golpeado", required: true, end: "idle", frames: 3, minMs: 320, fallback: null },
  wobble: { label: "Tambaleo", required: true, end: "idle", frames: 4, minMs: 560, fallback: "stagger" },
  kd: { label: "Caído", required: true, end: "hold", frames: 4, minMs: 420, fallback: null },
  getup: { label: "Levantarse", required: true, end: "idle", frames: 5, minMs: 480, fallback: null },
  ko: { label: "KO", required: true, end: "hold", frames: 5, minMs: 600, fallback: "kd" },
  victory: { label: "Victoria", required: true, end: "loop", frames: 4, minMs: 0, fallback: "idle" },
  down_loop: { label: "En la lona", required: false, end: "loop", frames: 2, minMs: 0, fallback: "kd" },
  hit_body: { label: "Golpeado al cuerpo", required: false, end: "idle", frames: 3, minMs: 320, fallback: "stagger" },
  walk: { label: "Caminar", required: false, end: "idle", frames: 4, minMs: 360, fallback: "idle" },
  guard_up: { label: "Guardia alta", required: false, end: "idle", frames: 2, minMs: 400, fallback: "block" },
  clinch: { label: "Clinch", required: false, end: "idle", frames: 3, minMs: 600, fallback: "idle" },
  breathe: { label: "Respiro", required: false, end: "idle", frames: 3, minMs: 600, fallback: "idle" },
  defeat: { label: "Derrota", required: false, end: "hold", frames: 3, minMs: 500, fallback: "idle" },
};

/** States the boxer is lying on the canvas in. */
export const DOWN_ANIMS: ReadonlySet<FighterAnim> = new Set(["kd", "down_loop", "ko"]);

export const PUNCH_ANIMS: ReadonlySet<FighterAnim> = new Set(["jab", "cross", "hook", "uppercut"]);

export function isFighterAnim(value: unknown): value is FighterAnim {
  return typeof value === "string" && (FIGHTER_ANIMS as readonly string[]).includes(value);
}

export type ResolvedAnim = {
  /** State whose frames are drawn. */
  anim: FighterAnim;
  /** Draw only that state's last frame (a looping state borrowing a held pose). */
  lastFrameOnly: boolean;
};

/**
 * Which state's frames to draw for `anim` given the states the art provides.
 * Follows the fallback chain; null when nothing in the chain exists (the
 * renderer then draws the procedural figure).
 */
export function resolveAnim(
  anim: FighterAnim,
  has: (anim: FighterAnim) => boolean,
): ResolvedAnim | null {
  const loops = ANIM_STATES[anim].end === "loop";
  const seen = new Set<FighterAnim>();
  let current: FighterAnim | null = anim;
  while (current && !seen.has(current)) {
    if (has(current)) {
      return {
        anim: current,
        lastFrameOnly: current !== anim && loops && ANIM_STATES[current].end !== "loop",
      };
    }
    seen.add(current);
    current = ANIM_STATES[current].fallback;
  }
  return null;
}
