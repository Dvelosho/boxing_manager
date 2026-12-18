/**
 * Looping base track. Stops on fight routes and during the intro video.
 * Respects Configuración → Música and the music volume slider.
 */
import { getMusicVolume, isMusicEnabled } from "./audioPrefs";
import { unlockAudio } from "./sfx";

export const MUSIC_PATH = "/audio/base.mp3";
/** Quieter app mix; the settings slider scales this. */
export const MUSIC_VOLUME_APP = 0.22;

let el: HTMLAudioElement | null = null;
let fightSilent = false;
let introSilent = false;
let sessionReady = false;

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
  el.volume = MUSIC_VOLUME_APP * getMusicVolume();
}

export function setMusicFightSilent(silent: boolean): void {
  fightSilent = silent;
}

export function setMusicIntroSilent(silent: boolean): void {
  introSilent = silent;
}

export function setMusicSessionReady(ready: boolean): void {
  sessionReady = ready;
}

export function isFightMusicRoute(pathname: string): boolean {
  return pathname.includes("/pelea") || pathname.includes("/repeticion");
}

export function isGymCreateRoute(pathname: string): boolean {
  return pathname === "/gimnasio/nuevo" || pathname.startsWith("/gimnasio/");
}

export async function syncMusicPlayback(): Promise<void> {
  const audio = ensureEl();
  if (!audio) return;
  applyVolume();
  if (
    !sessionReady ||
    !isMusicEnabled() ||
    fightSilent ||
    introSilent ||
    getMusicVolume() <= 0
  ) {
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
