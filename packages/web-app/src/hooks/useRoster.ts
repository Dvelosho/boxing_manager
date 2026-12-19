import { useMemo } from "react";
import type { ManagerBoxer } from "../data/types";
import { useManagerStore } from "../stores/managerStore";

/** Owned boxers (excludes generated rivals). */
export function filterRoster(boxers: readonly ManagerBoxer[]): ManagerBoxer[] {
  return boxers.filter((b) => !b.isRival && !b.isOnboardingDemo);
}

/** Generated rivals only. */
export function filterRivals(boxers: readonly ManagerBoxer[]): ManagerBoxer[] {
  return boxers.filter((b) => b.isRival && !b.isOnboardingDemo);
}

/**
 * Roster list with a stable React subscription.
 * Prefer this over `useManagerStore((s) => s.roster())`, which allocates a new
 * array on every store update and forces re-renders even when `boxers` is unchanged.
 */
export function useRoster(): ManagerBoxer[] {
  const boxers = useManagerStore((s) => s.boxers);
  return useMemo(() => filterRoster(boxers), [boxers]);
}

/** Rival list with the same stable subscription pattern as `useRoster`. */
export function useRivals(): ManagerBoxer[] {
  const boxers = useManagerStore((s) => s.boxers);
  return useMemo(() => filterRivals(boxers), [boxers]);
}

/**
 * Roster size as a primitive selector result (Object.is-stable when unchanged).
 * Avoids allocating a filtered array inside the Zustand selector.
 */
export function useRosterSize(): number {
  return useManagerStore((s) =>
    s.boxers.reduce(
      (n, b) => n + (b.isRival || b.isOnboardingDemo ? 0 : 1),
      0,
    ),
  );
}

/** True when there are no owned boxers. */
export function useRosterEmpty(): boolean {
  return useManagerStore((s) =>
    s.boxers.every((b) => b.isRival || b.isOnboardingDemo),
  );
}
