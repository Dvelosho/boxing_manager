/**
 * Fight graphics preference. The comic rig stays the default.
 * Pixel demo uses the sliced atlas under /sprites/fighters/pixel-demo.
 */

const KEY = "bm.fightPixelDemo";

export function isPixelDemoGraphicsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function setPixelDemoGraphicsEnabled(on: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* ignore quota / private mode */
  }
}
