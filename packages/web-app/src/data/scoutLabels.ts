import { weightClassLabel } from "@boxing-manager/sim-core/body";
import {
  getScout,
  qualityLabel,
  scoutingConfig,
  type QualityCap,
  type Range,
  type ScoutDef,
  type ScoutMission,
} from "@boxing-manager/sim-core/scouting";
import { daysBetween } from "@boxing-manager/sim-core/training";
import { formatMoney } from "./economyLabels";
import { formatGameDate } from "./trainingLabels";

export function scoutLabel(id: string): string {
  return getScout(id)?.label ?? "Ojeador";
}

/** Sidebar / tabs: available to search vs already out. */
export function scoutNavStatus(missionCount: number): string {
  return missionCount > 0 ? "en búsqueda" : "disponible para buscar";
}

export function formatRange([lo, hi]: Range): string {
  return `${lo}–${hi}`;
}

export function daysText(n: number): string {
  return `${n} ${n === 1 ? "día" : "días"}`;
}

export function scoutSummary(scout: ScoutDef): string {
  return `${formatMoney(scout.fee)} · ${daysText(scout.days)} · rangos de ${scout.statRange} puntos`;
}

/** Prospect age range from config (kept for tests / future age-tier scouts). */
export function prospectAgeText(): string {
  const [lo, hi] = scoutingConfig.age;
  return `${lo} a ${hi} años`;
}

/** Player-facing scout pitch without a fixed age range. */
export function prospectTalentText(): string {
  return "un boxeador con talento";
}

/** Gym fame as the cap needs it: a whole number, or one decimal when it matters (9,6). */
export function formatFame(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1).replace(".", ",");
}

/** "Destacado · stats hasta 155" */
export function capText(cap: Pick<QualityCap, "quality" | "maxStatTotal">): string {
  return `${qualityLabel(cap.quality)} · stats hasta ${cap.maxStatTotal}`;
}

export function missionTarget(m: Pick<ScoutMission, "weightClass">): string {
  return m.weightClass === null ? "cualquier categoría" : `categoría ${weightClassLabel(m.weightClass)}`;
}

export function missionDaysLeft(m: Pick<ScoutMission, "returnsOn">, gameDate: string): string {
  const days = daysBetween(gameDate, m.returnsOn);
  return days <= 0 ? "Vuelve hoy" : `Vuelve en ${daysText(days)} (${formatGameDate(m.returnsOn)})`;
}
