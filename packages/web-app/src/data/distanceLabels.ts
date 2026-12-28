import type { CombatDistance } from "@boxing-manager/sim-core/types";

const ORDER: CombatDistance[] = ["close", "mid", "long"];

export const DISTANCE_LABEL: Record<CombatDistance, string> = {
  close: "Cerca",
  mid: "Media",
  long: "Lejos",
};

/** Short range for a move or combo. Empty or all three distances means every range. */
export function distanceRangeLabel(
  distances: readonly string[] | null | undefined,
): string {
  if (!distances || distances.length === 0) return "Todas";
  const set = new Set(
    distances.map((d) => (d === "medium" ? "mid" : d)),
  );
  const picked = ORDER.filter((d) => set.has(d));
  if (picked.length === 0 || picked.length === ORDER.length) return "Todas";
  return picked.map((d) => DISTANCE_LABEL[d]).join(" · ");
}

export function distanceLabel(distance: CombatDistance | null | undefined): string {
  if (distance === "close" || distance === "long") return DISTANCE_LABEL[distance];
  return DISTANCE_LABEL.mid;
}
