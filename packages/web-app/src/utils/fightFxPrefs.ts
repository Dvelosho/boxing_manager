/**
 * In-fight presentation prefs (UI only). Independent from device vibration.
 * Spanish copy lives in MatchPlayer.
 */

const SHAKE_KEY = "bm.fightShake";
const FX_KEY = "bm.fightFx";

function readFlag(key: string, defaultOn: boolean): boolean {
  if (typeof window === "undefined") return defaultOn;
  const raw = window.localStorage.getItem(key);
  if (raw === null) return defaultOn;
  return raw === "1";
}

function writeFlag(key: string, on: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, on ? "1" : "0");
}

/** Screen shake on the ring (default on). */
export function isFightShakeEnabled(): boolean {
  return readFlag(SHAKE_KEY, true);
}

export function setFightShakeEnabled(on: boolean): void {
  writeFlag(SHAKE_KEY, on);
}

/**
 * Comic fight FX + hard camera cuts (default on).
 * When off, MatchPlayer treats motion like prefers-reduced-motion for the ring.
 */
export function isFightFxEnabled(): boolean {
  return readFlag(FX_KEY, true);
}

export function setFightFxEnabled(on: boolean): void {
  writeFlag(FX_KEY, on);
}
