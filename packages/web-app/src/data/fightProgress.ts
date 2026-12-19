const KEY = "bm-fight-progress";

export type FightProgress = {
  eventId: string;
  seekIndex: number;
  introDone: boolean;
};

export function readFightProgress(eventId: string): FightProgress | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as FightProgress;
    if (parsed.eventId !== eventId) return null;
    if (!Number.isFinite(parsed.seekIndex) || parsed.seekIndex < 0) return null;
    return {
      eventId,
      seekIndex: Math.floor(parsed.seekIndex),
      introDone: Boolean(parsed.introDone),
    };
  } catch {
    return null;
  }
}

export function writeFightProgress(progress: FightProgress): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearFightProgress(eventId?: string): void {
  try {
    if (!eventId) {
      sessionStorage.removeItem(KEY);
      return;
    }
    const current = readFightProgress(eventId);
    if (current) sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
