/**
 * Flat comic stick-fight figure (PR2). Drawn facing right with feet at (0, 0);
 * the renderer mirrors boxer B. Solid colour blocks — no soft blobs.
 */
import type { Graphics } from "pixi.js";
import { DOWN_ANIMS, PUNCH_ANIMS } from "./animStates";
import type { AnimState } from "./animations";

export type ProceduralPose = {
  /** Torso shift towards the rival (px, negative = away). */
  lean: number;
  /** Lateral slip offset (px, positive = up on screen / “away from canvas floor lateral”). */
  slipY: number;
  /** Lead glove offset from the torso centre (px) and height above the feet. */
  gloveX: number;
  gloveY: number;
  /** Rear glove (guard hand). */
  rearGloveX: number;
  rearGloveY: number;
  /** Vertical bounce (px, positive = up). */
  bob: number;
  /** Crouch: how much the stance drops (0–1). */
  crouch: number;
  /** Impact squash: width scale (>1) and height scale (<1). */
  squashX: number;
  squashY: number;
  /** Lying on the canvas. */
  down: boolean;
};

const REACH = { jab: 38, cross: 44, hook: 30, uppercut: 24 } as const;

const LOW_GUARD: ProceduralPose = {
  lean: 2,
  slipY: 0,
  gloveX: 14,
  gloveY: 78,
  rearGloveX: 4,
  rearGloveY: 72,
  bob: 0,
  crouch: 0.55,
  squashX: 1,
  squashY: 1,
  down: false,
};

export function proceduralPose(state: AnimState): ProceduralPose {
  const n = Math.max(1, state.frames);
  const p = n > 1 ? state.frame / (n - 1) : 1;
  const t = 1 - p;
  const base: ProceduralPose = { ...LOW_GUARD };
  const anim = state.anim;
  if (DOWN_ANIMS.has(anim)) {
    return { ...base, down: true, crouch: 0, gloveX: 40, gloveY: 18, rearGloveX: 20, rearGloveY: 14 };
  }
  if (PUNCH_ANIMS.has(anim)) {
    const key = anim as keyof typeof REACH;
    const height = { jab: 76, cross: 74, hook: 80, uppercut: 58 + 28 * p }[key];
    return {
      ...base,
      lean: 10 * t,
      crouch: 0.45,
      gloveX: 16 + REACH[key] * t,
      gloveY: height,
      rearGloveX: 2,
      rearGloveY: 70,
      squashX: 1 + 0.06 * t,
      squashY: 1 - 0.05 * t,
    };
  }
  switch (anim) {
    case "stagger":
      return {
        ...base,
        lean: -10 * t,
        crouch: 0.35,
        gloveX: 10,
        gloveY: 64,
        rearGloveX: 0,
        rearGloveY: 60,
        squashX: 1.18 * (0.55 + 0.45 * t),
        squashY: 0.78 + 0.22 * (1 - t),
      };
    case "hit_body":
      return {
        ...base,
        lean: 4 * t,
        crouch: 0.75,
        gloveX: 12,
        gloveY: 58,
        rearGloveX: 2,
        rearGloveY: 54,
        bob: -6 * t,
        squashX: 1.22,
        squashY: 0.72,
      };
    case "wobble":
      return {
        ...base,
        lean: Math.sin(p * Math.PI * 3) * 9,
        crouch: 0.4,
        gloveX: 8,
        gloveY: 62,
        rearGloveX: -2,
        rearGloveY: 58,
        squashX: 1.08,
        squashY: 0.9,
      };
    case "dodge":
    case "dodge_pull":
      return {
        ...base,
        lean: -16 * t,
        crouch: 0.5,
        gloveX: 10,
        gloveY: 82,
        rearGloveX: 0,
        rearGloveY: 76,
        bob: -4 * t,
        squashX: 0.92,
        squashY: 1.06,
      };
    case "dodge_slip_l":
      return {
        ...base,
        lean: -4 * t,
        slipY: -14 * t,
        crouch: 0.6,
        gloveX: 12,
        gloveY: 70,
        rearGloveX: 2,
        rearGloveY: 66,
        squashX: 0.95,
        squashY: 1.05,
      };
    case "dodge_slip_r":
      return {
        ...base,
        lean: 2 * t,
        slipY: 12 * t,
        crouch: 0.55,
        gloveX: 18,
        gloveY: 74,
        rearGloveX: 6,
        rearGloveY: 70,
        squashX: 0.95,
        squashY: 1.05,
      };
    case "block":
    case "guard_up":
      return {
        ...base,
        crouch: 0.5,
        gloveX: 10,
        gloveY: 86,
        rearGloveX: 6,
        rearGloveY: 84,
        lean: -2,
      };
    case "clinch":
      return {
        ...base,
        lean: 14,
        crouch: 0.4,
        gloveX: 28,
        gloveY: 76,
        rearGloveX: 18,
        rearGloveY: 72,
      };
    case "breathe":
      return {
        ...base,
        crouch: 0.35,
        gloveY: 64,
        rearGloveY: 60,
        bob: Math.sin(p * Math.PI * 2) * 2,
      };
    case "walk":
      return {
        ...base,
        crouch: 0.4,
        bob: Math.abs(Math.sin(p * Math.PI * 2)) * 4,
        lean: Math.sin(p * Math.PI * 2) * 3,
      };
    case "victory":
      return {
        ...base,
        crouch: 0.15,
        gloveX: 6,
        gloveY: 112,
        rearGloveX: -4,
        rearGloveY: 108,
        bob: Math.abs(Math.sin((state.elapsedMs / 300) * Math.PI)) * 4,
      };
    case "defeat":
      return {
        ...base,
        lean: -6,
        crouch: 0.7,
        gloveX: 8,
        gloveY: 48,
        rearGloveX: 0,
        rearGloveY: 44,
        bob: -6,
        squashY: 0.92,
      };
    case "getup":
      return p < 0.4
        ? { ...base, down: true, crouch: 0 }
        : { ...base, lean: -6 * t, crouch: 0.5, gloveY: 64, rearGloveY: 60 };
    default:
      // Idle: low closed guard with light bob.
      return {
        ...base,
        bob: Math.sin((state.elapsedMs / 450) * Math.PI) * 1.8,
        gloveY: 78 + Math.sin((state.elapsedMs / 450) * Math.PI) * 1.2,
        rearGloveY: 72 + Math.sin((state.elapsedMs / 450) * Math.PI) * 1.2,
      };
  }
}

export type ProceduralColors = { body: number; skin: number };

/** Standing torso height before crouch/squash (procedural units). */
const TORSO_H = 48;
const LEG_H = 28;
const HEAD_R = 11;

/** Head centre for a pose (blood, sparks, comic FX). */
export function proceduralHead(pose: ProceduralPose): { x: number; y: number } {
  if (pose.down) return { x: pose.lean + 42, y: -(14 + pose.bob) };
  const crouchDrop = pose.crouch * 10;
  const torso = TORSO_H * pose.squashY;
  return {
    x: pose.lean,
    y: -(LEG_H + torso + HEAD_R + pose.bob - crouchDrop) + pose.slipY,
  };
}

function fillRect(
  g: Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  color: number,
  alpha = 1,
): void {
  g.beginFill(color, alpha);
  g.drawRect(x, y, w, h);
  g.endFill();
}

/**
 * Draws a flat vector boxer: legs, torso, head, both gloves.
 * Returns the pose used (for FX anchors).
 */
export function drawProceduralFighter(
  g: Graphics,
  state: AnimState,
  colors: ProceduralColors,
  flash: number,
): ProceduralPose {
  const pose = proceduralPose(state);
  const flashOn = flash > 0.2;
  const body = flashOn ? 0xffffff : colors.body;
  const skin = flashOn ? 0xffffff : colors.skin;
  const alpha = flashOn ? Math.min(1, 0.55 + flash * 0.45) : 1;

  if (pose.down) {
    fillRect(g, pose.lean - 8, -22 - pose.bob, 70, 22, body, alpha);
    g.beginFill(skin, alpha);
    g.drawCircle(pose.lean + 48, -14 - pose.bob, HEAD_R);
    g.endFill();
    g.beginFill(body, alpha);
    g.drawCircle(pose.lean + pose.gloveX, -pose.gloveY, 7);
    g.drawCircle(pose.lean + pose.rearGloveX, -pose.rearGloveY, 6);
    g.endFill();
    return pose;
  }

  const crouchDrop = pose.crouch * 10;
  const legH = LEG_H * (1 - pose.crouch * 0.25);
  const torsoW = 28 * pose.squashX;
  const torsoH = TORSO_H * pose.squashY;
  const x = pose.lean;
  const yBase = -pose.bob + pose.slipY;

  // Back leg / front leg (flat quads).
  fillRect(g, x - 12, yBase - legH + crouchDrop * 0.3, 9, legH, body, alpha);
  fillRect(g, x + 2, yBase - legH + crouchDrop * 0.15, 9, legH, body, alpha);
  // Shoes
  fillRect(g, x - 14, yBase - 4, 12, 4, 0x222222, alpha);
  fillRect(g, x + 1, yBase - 4, 12, 4, 0x222222, alpha);

  // Torso
  const torsoBottom = yBase - legH + crouchDrop;
  fillRect(g, x - torsoW / 2, torsoBottom - torsoH, torsoW, torsoH, body, alpha);

  // Short trunks stripe
  fillRect(
    g,
    x - torsoW / 2,
    torsoBottom - 10,
    torsoW,
    10,
    flashOn ? body : darken(colors.body, 0.75),
    alpha,
  );

  // Head
  const headY = torsoBottom - torsoH - HEAD_R;
  g.beginFill(skin, alpha);
  g.drawCircle(x, headY, HEAD_R);
  g.endFill();
  // Flat “brow” line for comic read
  fillRect(g, x - 7, headY - 2, 14, 2, 0x1a1a1a, alpha * 0.85);

  // Rear then lead glove
  g.beginFill(body, alpha);
  g.drawCircle(x + pose.rearGloveX, yBase - pose.rearGloveY, 6);
  g.drawCircle(x + pose.gloveX, yBase - pose.gloveY, 7);
  g.endFill();

  // Thin arm lines (lead)
  g.lineStyle(3, body, alpha * 0.9);
  const shoulderY = torsoBottom - torsoH * 0.72;
  g.moveTo(x + torsoW * 0.35, shoulderY);
  g.lineTo(x + pose.gloveX, yBase - pose.gloveY);
  g.moveTo(x - torsoW * 0.25, shoulderY + 2);
  g.lineTo(x + pose.rearGloveX, yBase - pose.rearGloveY);
  g.lineStyle(0);

  return pose;
}

function darken(color: number, factor: number): number {
  const r = ((color >> 16) & 0xff) * factor;
  const g = ((color >> 8) & 0xff) * factor;
  const b = (color & 0xff) * factor;
  return ((Math.round(r) & 0xff) << 16) | ((Math.round(g) & 0xff) << 8) | (Math.round(b) & 0xff);
}
