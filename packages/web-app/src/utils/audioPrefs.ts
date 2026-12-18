/**
 * Audio preferences (Configuración).
 * Persist enable/disable and volume for music and SFX.
 */

const MUSIC_KEY = "bm.musicEnabled";
const SOUNDS_KEY = "bm.soundsEnabled";
const MUSIC_VOLUME_KEY = "bm.musicVolume";
const SOUNDS_VOLUME_KEY = "bm.soundsVolume";

function readFlag(key: string, defaultValue: boolean): boolean {
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultValue;
    return raw === "1";
  } catch {
    return defaultValue;
  }
}

function writeFlag(key: string, enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, enabled ? "1" : "0");
  } catch {
    /* ignore quota / private mode */
  }
}

function readVolume(key: string, defaultValue: number): number {
  if (typeof window === "undefined") return defaultValue;
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return defaultValue;
    const n = Number(raw);
    if (!Number.isFinite(n)) return defaultValue;
    return Math.min(1, Math.max(0, n));
  } catch {
    return defaultValue;
  }
}

function writeVolume(key: string, volume: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, String(Math.min(1, Math.max(0, volume))));
  } catch {
    /* ignore quota / private mode */
  }
}

function notifyPrefs(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("bm-audio-prefs"));
  }
}

/** Whether background music should play when tracks are wired. Default on. */
export function isMusicEnabled(): boolean {
  return readFlag(MUSIC_KEY, true);
}

export function setMusicEnabled(enabled: boolean): void {
  writeFlag(MUSIC_KEY, enabled);
  notifyPrefs();
}

/** Whether sound effects should play when tracks are wired. Default on. */
export function isSoundsEnabled(): boolean {
  return readFlag(SOUNDS_KEY, true);
}

export function setSoundsEnabled(enabled: boolean): void {
  writeFlag(SOUNDS_KEY, enabled);
  notifyPrefs();
}

/** User music volume 0–1. Default full of the app mix. */
export function getMusicVolume(): number {
  return readVolume(MUSIC_VOLUME_KEY, 1);
}

export function setMusicVolume(volume: number): void {
  writeVolume(MUSIC_VOLUME_KEY, volume);
  notifyPrefs();
}

/** User SFX volume 0–1. Default full. */
export function getSoundsVolume(): number {
  return readVolume(SOUNDS_VOLUME_KEY, 1);
}

export function setSoundsVolume(volume: number): void {
  writeVolume(SOUNDS_VOLUME_KEY, volume);
  notifyPrefs();
}
