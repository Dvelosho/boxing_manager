/**
 * Mobile haptic patterns (ÉPICA 8 B.11).
 * No-ops on desktop / when reduce-vibration is preferred.
 */

export type HapticPattern = "tap" | "impact" | "knockdown" | "count" | "ko";

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  impact: [15, 30, 15],
  knockdown: [40, 60, 40, 60, 80],
  count: 35,
  ko: [80, 40, 80, 40, 120, 60, 200],
};

function canVibrate(): boolean {
  if (typeof navigator === "undefined" || !("vibrate" in navigator)) {
    return false;
  }
  if (typeof window !== "undefined") {
    const reduce =
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ||
      window.localStorage?.getItem("bm.reduceVibration") === "1";
    if (reduce) return false;
  }
  return true;
}

/** Fire a named vibration pattern. Safe to call from any platform. */
export function haptic(pattern: HapticPattern): void {
  if (!canVibrate()) return;
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    /* ignore */
  }
}

export function setReduceVibration(enabled: boolean): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem("bm.reduceVibration", enabled ? "1" : "0");
}

export function isReduceVibration(): boolean {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("bm.reduceVibration") === "1";
}
