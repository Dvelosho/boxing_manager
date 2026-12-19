/**
 * Looping base track, plus the fight theme.
 * Base music stops on fight routes and during the intro video.
 * Fight music starts with the boxer presentation and stops when the fight ends.
 * Respects Configuración → Música and the music volume slider.
 */
import { getMusicVolume, isMusicEnabled } from "./audioPrefs";
import { unlockAudio } from "./sfx";

export const MUSIC_PATH = "/audio/base.mp3";
export const BATTLE_MUSIC_PATH = "/audio/battle.mp3";
/** Quieter app mix; the settings slider scales this. */
export const MUSIC_VOLUME_APP = 0.22;

let el: HTMLAudioElement | null = null;
let battleEl: HTMLAudioElement | null = null;
let fightSilent = false;
let introSilent = false;
let sessionReady = false;
let battleActive = false;

function ensureEl(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!el) {
    el = new Audio(MUSIC_PATH);
    el.loop = true;
    el.preload = "auto";
  }
  return el;
}

function ensureBattleEl(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (!battleEl) {
    battleEl = new Audio(BATTLE_MUSIC_PATH);
    battleEl.loop = true;
    battleEl.preload = "auto";
  }
  return battleEl;
}

function applyVolume(): void {
  if (el) el.volume = MUSIC_VOLUME_APP * getMusicVolume();
  if (battleEl) battleEl.volume = MUSIC_VOLUME_APP * getMusicVolume();
}

function pauseAudio(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    audio.pause();
  } catch {
    /* jsdom and some browsers throw if media playback is unavailable */
  }
}

function rewindAudio(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    audio.currentTime = 0;
  } catch {
    /* ignore unset media */
  }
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

/**
 * Fight theme. `true` starts (or resumes) battle.mp3 from the presentation.
 * `false` stops it and rewinds so the next fight starts at the top.
 */
export function setBattleMusicActive(active: boolean): void {
  battleActive = active;
  if (!active && battleEl) {
    pauseAudio(battleEl);
    rewindAudio(battleEl);
  }
}

export function isFightMusicRoute(pathname: string): boolean {
  return pathname.includes("/pelea") || pathname.includes("/repeticion");
}

export function isGymCreateRoute(pathname: string): boolean {
  return pathname === "/gimnasio/nuevo" || pathname.startsWith("/gimnasio/");
}

function musicAllowed(): boolean {
  return (
    sessionReady &&
    isMusicEnabled() &&
    !introSilent &&
    getMusicVolume() > 0
  );
}

async function syncBattlePlayback(): Promise<void> {
  const audio = ensureBattleEl();
  if (!audio) return;
  applyVolume();
  if (!battleActive || !musicAllowed()) {
    pauseAudio(audio);
    return;
  }
  await unlockAudio();
  try {
    await audio.play();
  } catch {
    /* autoplay blocked until gesture, or battle.mp3 missing */
  }
}

export async function syncMusicPlayback(): Promise<void> {
  const audio = ensureEl();
  if (!audio) return;
  applyVolume();
  if (!musicAllowed() || fightSilent) {
    pauseAudio(audio);
  } else {
    await unlockAudio();
    try {
      await audio.play();
    } catch {
      /* autoplay blocked until gesture */
    }
  }
  await syncBattlePlayback();
}

export function stopMusic(): void {
  pauseAudio(el);
  setBattleMusicActive(false);
}
