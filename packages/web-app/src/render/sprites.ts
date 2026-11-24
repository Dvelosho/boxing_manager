/**
 * Sprite placeholders (ÉPICA 8).
 * Real spritesheets can replace these paths under /public/sprites/.
 * Until then, PixiRenderer draws procedural rectangles.
 */

export const SPRITE_PATHS = {
  ringBg: "/sprites/ring-bg.png",
  fighterSheet: "/sprites/fighter-sheet.png",
  icon192: "/sprites/icon-192.png",
  icon512: "/sprites/icon-512.png",
} as const;

export type FighterAnim =
  | "idle"
  | "jab"
  | "cross"
  | "hook"
  | "uppercut"
  | "block"
  | "dodge"
  | "stagger"
  | "kd"
  | "getup"
  | "walk";

export const ANIM_FRAME_COUNTS: Record<FighterAnim, number> = {
  idle: 4,
  jab: 3,
  cross: 4,
  hook: 4,
  uppercut: 5,
  block: 2,
  dodge: 3,
  stagger: 3,
  kd: 4,
  getup: 5,
  walk: 4,
};

/** Documented leftover: audio cues use silent placeholders until assets land. */
export const AUDIO_PATHS = {
  punch: "/audio/punch.mp3",
  block: "/audio/block.mp3",
  bell: "/audio/bell.mp3",
  crowd: "/audio/crowd.mp3",
} as const;

export const AUDIO_POOL_SIZE = 8;
