/**
 * Static asset paths (ÉPICA 8). Combat art lives under /sprites/fighters and is
 * described by its manifest (see public/sprites/fighters/README.md); the
 * renderer draws procedural figures for anything missing.
 */

/**
 * Hash of /public/sprites, /public/audio and /public/video, computed by vite.config.ts.
 * Appended as `?v=` to art URLs and part of the service worker cache name, so
 * replacing a file under the same name reaches players.
 */
export const ASSETS_VERSION: string =
  typeof __BM_ASSETS_VERSION__ === "string" ? __BM_ASSETS_VERSION__ : "";

export const FIGHTER_ART_BASE = "/sprites/fighters/";
export const FIGHTER_ART_MANIFEST = "fighters.json";
/** Demo pixel pack sliced from art-src. Same-color boxers; not the layered contract. */
export const FIGHTER_PIXEL_DEMO_BASE = "/sprites/fighters/pixel-demo/";

export const SPRITE_PATHS = {
  fighterManifest: `${FIGHTER_ART_BASE}${FIGHTER_ART_MANIFEST}`,
  icon192: "/sprites/icon-192.png",
  icon512: "/sprites/icon-512.png",
} as const;

export type { FighterAnim } from "./animStates";

/** Documented leftover: audio cues use silent placeholders until assets land. */
export const AUDIO_PATHS = {
  punch: "/audio/punch.mp3",
  /** Stronger impact (cross / hook / uppercut, counters, heavy damage). */
  punchf: "/audio/punchf.mp3",
  block: "/audio/block.mp3",
  /** Successful dodge by either boxer. Drop `public/audio/evasion.mp3`. */
  evasion: "/audio/evasion.mp3",
  /** Round bell — `public/audio/bell.wav` (friendlyjoe / Freesound). */
  bell: "/audio/bell.wav",
} as const;

export const AUDIO_POOL_SIZE = 8;
