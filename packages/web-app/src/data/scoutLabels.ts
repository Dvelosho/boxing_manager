import { weightClassLabel } from "@boxing-manager/sim-core/body";
import { holidayOn, nextHoliday } from "@boxing-manager/sim-core/holidays";
import {
  getScout,
  qualityIds,
  qualityLabel,
  scoutingConfig,
  type Potential,
  type QualityCap,
  type ScoutReport,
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

export const GYM_SEARCH_SENDER = "Tu gym";

export function reportSender(report: Pick<ScoutReport, "scoutId" | "source">): string {
  return report.source === "gym" ? GYM_SEARCH_SENDER : scoutLabel(report.scoutId);
}

const POTENTIAL_LABELS: Record<Potential, string> = {
  alto: "Mucho potencial",
  medio: "Potencial medio",
  bajo: "Poco potencial · posible declive",
};

export function potentialLabel(p: Potential): string {
  return POTENTIAL_LABELS[p];
}

/** "Flojo a Destacado": the qualities a gym search can bring with these odds. */
export function qualitySpanText(odds: Record<string, number>): string {
  const possible = qualityIds().filter((id) => (odds[id] ?? 0) > 0);
  const lo = qualityLabel(possible[0]!);
  const hi = qualityLabel(possible[possible.length - 1]!);
  return lo === hi ? lo : `${lo} a ${hi}`;
}

/** "Hoy es Navidad del Ring" or the next holiday of the game calendar. */
export function holidayText(date: string): string {
  const today = holidayOn(date);
  if (today) return `Hoy es feriado: ${today.label}. ${today.blurb}`;
  const next = nextHoliday(date);
  return `Hoy no es feriado. Próximo: ${next.holiday.label} (${formatGameDate(next.date)}, en ${daysText(next.daysLeft)}).`;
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
