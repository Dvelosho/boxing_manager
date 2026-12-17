/**
 * Lightweight SFX playback for combat cues.
 * Respects Configuración → Sonidos (`isSoundsEnabled`).
 */
import { AUDIO_PATHS, AUDIO_POOL_SIZE } from "../render/sprites";
import { isSoundsEnabled } from "./audioPrefs";

export type SfxId = keyof typeof AUDIO_PATHS;

const pool: HTMLAudioElement[] = [];
let poolCursor = 0;

function nextSlot(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (pool.length < AUDIO_POOL_SIZE) {
    const el = new Audio();
    el.preload = "auto";
    pool.push(el);
    return el;
  }
  const el = pool[poolCursor % pool.length]!;
  poolCursor = (poolCursor + 1) % pool.length;
  return el;
}

/** Play a one-shot cue. No-ops when sounds are off or the browser blocks autoplay. */
export function playSfx(id: SfxId, volume = 0.85): void {
  if (!isSoundsEnabled()) return;
  const src = AUDIO_PATHS[id];
  if (!src) return;
  const el = nextSlot();
  if (!el) return;
  try {
    el.pause();
    el.currentTime = 0;
    el.src = src;
    el.volume = Math.min(1, Math.max(0, volume));
    void el.play().catch(() => {
      /* autoplay / missing file — ignore */
    });
  } catch {
    /* ignore */
  }
}
