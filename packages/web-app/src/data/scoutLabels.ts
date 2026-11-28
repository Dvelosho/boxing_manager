import { weightClassLabel } from "@boxing-manager/sim-core/body";
import {
  getScout,
  scoutingConfig,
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

export function formatRange([lo, hi]: Range): string {
  return `${lo}–${hi}`;
}

export function daysText(n: number): string {
  return `${n} ${n === 1 ? "día" : "días"}`;
}

export function scoutSummary(scout: ScoutDef): string {
  return `${formatMoney(scout.fee)} · ${daysText(scout.days)} · rangos de ${scout.statRange} puntos`;
}

/** Age bracket of the prospects ("17 a 19 años"). */
export function prospectAgeText(): string {
  const [lo, hi] = scoutingConfig.age;
  return `${lo} a ${hi} años`;
}

export function missionTarget(m: Pick<ScoutMission, "weightClass">): string {
  return m.weightClass === null ? "cualquier categoría" : `categoría ${weightClassLabel(m.weightClass)}`;
}

export function missionDaysLeft(m: Pick<ScoutMission, "returnsOn">, gameDate: string): string {
  const days = daysBetween(gameDate, m.returnsOn);
  return days <= 0 ? "Vuelve hoy" : `Vuelve en ${daysText(days)} (${formatGameDate(m.returnsOn)})`;
}
