/**
 * Looping base track. Volume ducks on fight routes so punches stay audible.
 * Respects Configuración → Música.
 */
import { isMusicEnabled } from "./audioPrefs";
import { unlockAudio } from "./sfx";

export const MUSIC_PATH = "/audio/base.mp3";
export const MUSIC_VOLUME_APP = 0.32;
export const MUSIC_VOLUME_FIGHT = 0.08;

let el: HTMLAudioElement | null = null;
let fightDuck = false;

function ensureEl(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!el) {
    el = new Audio(MUSIC_PATH);
    el.loop = true;
    el.preload = "auto";
  }
  return el;
}

function applyVolume(): void {
  if (!el) return;
  el.volume = fightDuck ? MUSIC_VOLUME_FIGHT : MUSIC_VOLUME_APP;
}

export function setMusicFightDuck(duck: boolean): void {
  fightDuck = duck;
  applyVolume();
}

export function isFightMusicRoute(pathname: string): boolean {
  return pathname.includes("/pelea") || pathname.includes("/repeticion");
}

export async function syncMusicPlayback(): Promise<void> {
  const audio = ensureEl();
  if (!audio) return;
  applyVolume();
  if (!isMusicEnabled()) {
    audio.pause();
    return;
  }
  await unlockAudio();
  try {
    await audio.play();
  } catch {
    /* autoplay blocked until gesture */
  }
}

export function stopMusic(): void {
  el?.pause();
}
