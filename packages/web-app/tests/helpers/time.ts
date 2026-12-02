import { useManagerStore } from "../../src/stores/managerStore";

/** Advance the game clock N days via Dev / pass-day (not via training). */
export function passDays(n: number): void {
  for (let i = 0; i < n; i++) {
    const res = useManagerStore.getState().advanceToNextDay();
    if (!res.ok) throw new Error(res.reason);
  }
}
