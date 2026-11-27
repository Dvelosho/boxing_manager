import {
  conditionLabel,
  tierDef,
  type SponsorCondition,
} from "@boxing-manager/sim-core/sponsors";

/** "$1.250": dot as thousands separator, independent of the runtime locale. */
export function formatMoney(n: number): string {
  const rounded = Math.round(n);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}$${String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function formatPopularity(n: number): string {
  return String(Math.round(n));
}

export function formatDelta(n: number): string {
  const v = Math.round(n * 10) / 10;
  return `${v >= 0 ? "+" : "−"}${Math.abs(v)}`;
}

export function tierLabel(tierId: string): string {
  return tierDef(tierId)?.label ?? tierId;
}

export function conditionsText(conditions: readonly SponsorCondition[]): string[] {
  return conditions.length > 0
    ? conditions.map(conditionLabel)
    : ["Sin condiciones: cobras en cada pelea"];
}

export const OUTCOME_LABELS = {
  win: "Victoria",
  loss: "Derrota",
  draw: "Empate",
} as const;
