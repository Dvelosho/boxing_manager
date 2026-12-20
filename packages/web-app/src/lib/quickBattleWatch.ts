const WATCHED_KEY = "bm-quick-battle-watched";

/** Remember that this browser already finished watching the bout playback. */
export function markQuickBattleWatched(battleId: string): void {
  try {
    sessionStorage.setItem(WATCHED_KEY, battleId);
  } catch {
    // Private mode or blocked storage: the lobby still stays idle after clear.
  }
}

export function quickBattleWasWatched(battleId: string): boolean {
  try {
    return sessionStorage.getItem(WATCHED_KEY) === battleId;
  } catch {
    return false;
  }
}

/**
 * A finished bout stays on the fight doc. The lobby should only reopen
 * playback while that viewing is still in progress.
 */
export function quickBattleShouldResumeFight(
  status: string | undefined,
  battleId: string | undefined,
): boolean {
  return status === "fight" && Boolean(battleId) && !quickBattleWasWatched(battleId!);
}
