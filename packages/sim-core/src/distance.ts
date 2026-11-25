/**
 * Shared bout distance: close | mid | long.
 * `medium` is accepted as a legacy alias for mid.
 */

export const COMBAT_DISTANCES = ["close", "mid", "long"] as const;
export type CombatDistance = (typeof COMBAT_DISTANCES)[number];

/** Legacy AI / phase-event alias. */
export type DistanceInput = CombatDistance | "medium";

const ORDER: CombatDistance[] = ["close", "mid", "long"];

export function normalizeDistance(
  distance: DistanceInput | string | undefined | null,
  fallback: CombatDistance = "mid",
): CombatDistance {
  if (distance === "medium" || distance === "mid") return "mid";
  if (distance === "close" || distance === "long") return distance;
  return fallback;
}

export function distanceIndex(distance: DistanceInput): number {
  return ORDER.indexOf(normalizeDistance(distance));
}

/**
 * Shift shared distance by delta (−1 closer, +1 farther). Clamped.
 */
export function shiftDistance(
  current: DistanceInput,
  delta: number,
): CombatDistance {
  const idx = distanceIndex(current);
  const next = Math.min(ORDER.length - 1, Math.max(0, idx + Math.trunc(delta)));
  return ORDER[next]!;
}

export function isDistanceValidForAction(
  validDistances: readonly string[] | undefined,
  current: DistanceInput,
): boolean {
  if (!validDistances || validDistances.length === 0) return true;
  const d = normalizeDistance(current);
  return validDistances.some((v) => normalizeDistance(v as DistanceInput) === d);
}

/** Preferred direction to move toward a style preference (−1 / 0 / +1). */
export function footworkDeltaToward(
  current: DistanceInput,
  preferred: DistanceInput | undefined,
): number {
  if (!preferred) return 0;
  const cur = distanceIndex(current);
  const want = distanceIndex(preferred);
  if (want < cur) return -1;
  if (want > cur) return 1;
  return 0;
}
