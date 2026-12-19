const INTRO_SEEN_KEY = "bm.introSeen";
export const INTRO_REPLAY_EVENT = "bm-replay-intro";
export const INTRO_STATE_EVENT = "bm-intro-state";

function seenKey(uid?: string | null): string {
  return uid ? `${INTRO_SEEN_KEY}.${uid}` : INTRO_SEEN_KEY;
}

export function hasSeenIntro(uid?: string | null): boolean {
  if (typeof window === "undefined") return true;
  try {
    // A logged-in account only counts its own flag. The old global key
    // would hide the intro for a new Google account on the same browser.
    if (uid) return window.localStorage.getItem(seenKey(uid)) === "1";
    return window.localStorage.getItem(INTRO_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markIntroSeen(uid?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(seenKey(uid), "1");
    if (!uid) window.localStorage.setItem(INTRO_SEEN_KEY, "1");
  } catch {
    /* ignore quota / private mode */
  }
}

/** Settings → “Ver intro”: shows the overlay again without wiping other prefs. */
export function requestIntroReplay(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(INTRO_REPLAY_EVENT));
}

export function notifyIntroState(open: boolean): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent(INTRO_STATE_EVENT, { detail: { open } }),
  );
}
