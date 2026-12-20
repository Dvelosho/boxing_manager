import { classLimitKg, weightOnDay } from "@boxing-manager/sim-core/body";
import {
  foodCostPerDay,
  getPlan,
  getQuality,
  planIds,
  qualityIds,
  type NutritionStop,
} from "@boxing-manager/sim-core/nutrition";
import { daysBetween } from "@boxing-manager/sim-core/training";
import { weighInConfig } from "@boxing-manager/sim-core/weighIn";
import { formatKg } from "./bodyLabels";
import { eventNeedsWeighIn } from "./eventFlow";
import type { ManagerBoxer, ManagerEvent } from "./types";

export function formatKcal(kcal: number): string {
  return `${Math.round(kcal).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")} kcal`;
}

export function planOptions(): { id: string; label: string; description: string }[] {
  return planIds().map((id) => ({
    id,
    label: getPlan(id).label,
    description: getPlan(id).description,
  }));
}

export function qualityOptions(): {
  id: string;
  label: string;
  description: string;
  cost: number;
}[] {
  return qualityIds().map((id) => ({
    id,
    label: getQuality(id).label,
    description: getQuality(id).description,
    cost: foodCostPerDay(id),
  }));
}

/** Signed kilos with a comma: "-1,2 kg", "+0,4 kg". */
export function signedKg(kg: number): string {
  const v = Math.round(kg * 10) / 10;
  return `${v > 0 ? "+" : v < 0 ? "-" : ""}${Math.abs(v).toFixed(1).replace(".", ",")} kg`;
}

export function stopText(reason: NutritionStop, boxerName: string): string {
  return reason === "meta"
    ? `${boxerName} llegó a su peso objetivo y vuelve a mantener el peso.`
    : `${boxerName} llegó al límite de peso saludable para su altura y vuelve a mantener el peso.`;
}

/** Open fight of the boxer with a weight limit he has not weighed in for yet. */
export function nextWeighIn(
  events: readonly ManagerEvent[],
  boxerId: string,
  gameDate: string,
): ManagerEvent | undefined {
  return events
    .filter(
      (e) =>
        e.boxerId === boxerId &&
        eventNeedsWeighIn(e) &&
        e.weighIn === undefined &&
        (e.status === "scheduled" || e.status === "prep" || e.status === "fight") &&
        e.date >= gameDate,
    )
    .sort((a, b) => a.date.localeCompare(b.date))[0];
}

export type WeighStatus = {
  classId: string;
  limitKg: number | null;
  daysLeft: number;
  projectedKg: number;
  /** Kilos over the limit (negative: kilos to spare). */
  overKg: number;
  makesWeight: boolean;
};

/** How far the boxer is from making weight for an event, on the day of the weigh-in. */
export function weighStatus(
  boxer: ManagerBoxer,
  event: ManagerEvent,
  gameDate: string,
): WeighStatus | null {
  const limit = event.weightLimit;
  if (!limit) return null;
  const limitKg = classLimitKg(limit.classId);
  const projectedKg = weightOnDay(boxer, event.date);
  const overKg = limitKg === null ? -Infinity : Math.round((projectedKg - limitKg) * 10) / 10;
  return {
    classId: limit.classId,
    limitKg,
    daysLeft: Math.max(0, daysBetween(gameDate, event.date)),
    projectedKg,
    overKg,
    makesWeight: overKg <= weighInConfig.toleranceKg,
  };
}

export function weighStatusText(s: WeighStatus): string {
  if (s.limitKg === null) return "Categoría abierta: no hay peso que dar.";
  const need = Math.abs(s.overKg).toFixed(1).replace(".", ",");
  if (!s.makesWeight) {
    return `Te faltan ${need} kg para dar el peso (${formatKg(s.projectedKg)} de ${s.limitKg} kg).`;
  }
  if (s.overKg > 0) {
    return `Das el peso dentro de la tolerancia (${formatKg(s.projectedKg)} de ${s.limitKg} kg).`;
  }
  return `Das el peso con ${need} kg de margen (${formatKg(s.projectedKg)} de ${s.limitKg} kg).`;
}
