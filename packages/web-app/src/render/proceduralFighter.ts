/**
 * Fallback boxer drawn with shapes when the art (or a state of it) is missing.
 * Drawn facing right with the feet at (0, 0); the renderer mirrors boxer B.
 */
import type { Graphics } from "pixi.js";
import { DOWN_ANIMS, PUNCH_ANIMS } from "./animStates";
import type { AnimState } from "./animations";

export type ProceduralPose = {
  /** Torso shift towards the rival (px, negative = away). */
  lean: number;
  /** Lead glove offset from the torso centre (px) and height above the feet. */
  gloveX: number;
  gloveY: number;
  /** Vertical bounce (px, positive = up). */
  bob: number;
  /** Lying on the canvas. */
  down: boolean;
};

const REACH = { jab: 34, cross: 40, hook: 28, uppercut: 22 } as const;

export function proceduralPose(state: AnimState): ProceduralPose {
  const n = Math.max(1, state.frames);
  const p = n > 1 ? state.frame / (n - 1) : 1;
  const t = 1 - p;
  const base: ProceduralPose = { lean: 0, gloveX: 16, gloveY: 66, bob: 0, down: false };
  const anim = state.anim;
  if (DOWN_ANIMS.has(anim)) return { ...base, down: true };
  if (PUNCH_ANIMS.has(anim)) {
    const key = anim as keyof typeof REACH;
    const height = { jab: 72, cross: 70, hook: 76, uppercut: 60 + 24 * p }[key];
    return { ...base, lean: 8 * t, gloveX: 18 + REACH[key] * t, gloveY: height };
  }
  switch (anim) {
    case "stagger":
      return { ...base, lean: -8 * t, gloveX: 14, gloveY: 64 };
    case "hit_body":
      return { ...base, lean: 5 * t, gloveX: 12, gloveY: 52 };
    case "wobble":
      return { ...base, lean: Math.sin(p * Math.PI * 3) * 7, gloveX: 10, gloveY: 58 };
    case "dodge":
      return { ...base, lean: -12 * t, gloveX: 12, gloveY: 78, bob: -8 * t };
    case "block":
    case "guard_up":
      return { ...base, gloveX: 12, gloveY: 82 };
    case "clinch":
      return { ...base, lean: 10, gloveX: 24, gloveY: 74 };
    case "breathe":
      return { ...base, gloveY: 58, bob: Math.sin(p * Math.PI * 2) * 2 };
    case "walk":
      return { ...base, bob: Math.abs(Math.sin(p * Math.PI * 2)) * 3 };
    case "victory":
      return { ...base, gloveX: 4, gloveY: 106, bob: Math.abs(Math.sin((state.elapsedMs / 300) * Math.PI)) * 3 };
    case "defeat":
      return { ...base, lean: -4, gloveX: 10, gloveY: 48, bob: -4 };
    case "getup":
      return p < 0.4 ? { ...base, down: true } : { ...base, lean: -6 * t, gloveY: 60 };
    default:
      return { ...base, bob: Math.sin((state.elapsedMs / 450) * Math.PI) * 1.5 };
  }
}

export type ProceduralColors = { body: number; skin: number };

/** Head centre for a pose (blood, sparks). */
export function proceduralHead(pose: ProceduralPose): { x: number; y: number } {
  if (pose.down) return { x: pose.lean + 45, y: -(14 + pose.bob) };
  return { x: pose.lean, y: -(70 + 12 + pose.bob) };
}

export function drawProceduralFighter(
  g: Graphics,
  state: AnimState,
  colors: ProceduralColors,
  flash: number,
): ProceduralPose {
  const pose = proceduralPose(state);
  const h = pose.down ? 28 : 70;
  const w = pose.down ? 70 : 36;
  const x = pose.lean;
  const y = -pose.bob;
  const body = flash > 0.2 ? 0xffffff : colors.body;
  g.beginFill(body, flash > 0.2 ? flash : 1);
  g.drawRoundedRect(x - w / 2, y - h, w, h, 6);
  g.endFill();
  if (pose.down) {
    g.beginFill(colors.skin);
    g.drawCircle(x + w / 2 + 10, y - 14, 13);
    g.endFill();
    return pose;
  }
  g.beginFill(colors.skin);
  g.drawCircle(x, y - h - 12, 14);
  g.endFill();
  g.beginFill(colors.body);
  g.drawCircle(x + pose.gloveX, y - pose.gloveY, 7);
  g.endFill();
  return pose;
}
