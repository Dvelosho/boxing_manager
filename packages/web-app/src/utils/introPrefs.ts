const INTRO_SEEN_KEY = "bm.introSeen";
export const INTRO_REPLAY_EVENT = "bm-replay-intro";

export function hasSeenIntro(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(INTRO_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markIntroSeen(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(INTRO_SEEN_KEY, "1");
  } catch {
    /* ignore quota / private mode */
  }
}

/** Settings → “Ver intro”: shows the overlay again without wiping other prefs. */
export function requestIntroReplay(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(INTRO_REPLAY_EVENT));
}
