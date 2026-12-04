/**
 * Build and format end-of-day calendar reports for gym boxers.
 */
import {
  daysLeftOnInjury,
  injuryBlocksTraining,
} from "@boxing-manager/sim-core/storyEvents";
import type { TrainingRunReport } from "@boxing-manager/sim-core/training";
import { trainingConfig } from "@boxing-manager/sim-core/training";
import {
  aptitudeLabel,
  MOVE_LABELS,
  STAT_LABELS,
  targetLabel,
} from "./trainingLabels";
import type {
  DayLogBoxerEntry,
  DayLogDelta,
  DayLogEntry,
  ManagerBoxer,
} from "./types";

function sessionLabel(type: string): string {
  return trainingConfig.sessions[type]?.label ?? type;
}

function deltasFromMap(
  map: Record<string, { from: number; to: number }>,
): DayLogDelta[] {
  return Object.entries(map).map(([id, v]) => ({
    id,
    from: v.from,
    to: v.to,
  }));
}

function skillName(id: string): string {
  return MOVE_LABELS[id] ?? id.replace(/_/g, " ");
}

function formatDeltaList(
  deltas: DayLogDelta[] | undefined,
  labelOf: (id: string) => string,
): string {
  if (!deltas || deltas.length === 0) return "";
  return deltas
    .map((d) => {
      const delta = d.to - d.from;
      const sign = delta >= 0 ? "+" : "";
      return `${labelOf(d.id)} ${d.from.toFixed(1)}→${d.to.toFixed(1)} (${sign}${delta.toFixed(1)})`;
    })
    .join("; ");
}

/** Build a trained-day line from a single-day training run report. */
export function trainedDayEntry(
  boxer: Pick<ManagerBoxer, "id" | "name">,
  report: TrainingRunReport,
): DayLogBoxerEntry {
  const day = report.days[0];
  const raw = day?.sessions ?? [];
  const sessions = raw
    .filter((s) => s.type !== "descanso")
    .map((s) =>
      s.target
        ? `${sessionLabel(s.type)} · ${targetLabel(s.target)}`
        : sessionLabel(s.type),
    );
  return {
    boxerId: boxer.id,
    boxerName: boxer.name,
    status: "trained",
    sessions,
    sessionTypes: raw.map((s) => s.type),
    skillDeltas: deltasFromMap(report.skills),
    statDeltas: deltasFromMap(report.stats),
    aptitudeDeltas: deltasFromMap(report.aptitudes),
  };
}

/**
 * Fill a day report with every gym boxer: keep trained lines, mark injured
 * with remaining days, and mark the rest as idle ("no hizo nada").
 */
export function finalizeDayLogEntry(
  date: string,
  roster: readonly ManagerBoxer[],
  existing: DayLogEntry | undefined,
  /** Date after this day ends (for injury remaining progress). */
  nextDate: string,
): DayLogEntry {
  const byId = new Map(
    (existing?.training ?? []).map((t) => [t.boxerId, t] as const),
  );
  const training: DayLogBoxerEntry[] = [];
  for (const b of roster) {
    if (b.isRival) continue;
    const logged = byId.get(b.id);
    const status = logged?.status ?? (logged ? "trained" : undefined);
    if (logged && status === "trained") {
      training.push({ ...logged, status: "trained" });
      continue;
    }
    if (injuryBlocksTraining(b.injury, date) && b.injury) {
      const before = daysLeftOnInjury(b.injury, date);
      const after = daysLeftOnInjury(b.injury, nextDate);
      training.push({
        boxerId: b.id,
        boxerName: b.name,
        status: "injured",
        sessions: [],
        injurySeverity: b.injury.severity,
        injuryDaysLeftBefore: before,
        injuryDaysLeftAfter: after,
      });
      continue;
    }
    training.push({
      boxerId: b.id,
      boxerName: b.name,
      status: "idle",
      sessions: [],
    });
  }
  return { date, training };
}

/** Format numeric deltas for the daily training correo. */
export function formatTrainDeltas(
  deltas: DayLogDelta[] | undefined,
  labelOf: (id: string) => string,
): string {
  return formatDeltaList(deltas, labelOf);
}

export function trainMailBodyLines(
  boxers: readonly {
    boxerName: string;
    sessions: string[];
    skillDeltas?: DayLogDelta[];
    statDeltas?: DayLogDelta[];
    aptitudeDeltas?: DayLogDelta[];
  }[],
): string {
  const blocks = boxers.map((b) => {
    const sessions =
      b.sessions.length > 0 ? b.sessions.join(", ") : "Descanso";
    const parts = [
      `${b.boxerName}: ${sessions}`,
      formatDeltaList(b.statDeltas, (id) => STAT_LABELS[id] ?? id),
      formatDeltaList(b.skillDeltas, skillName),
      formatDeltaList(b.aptitudeDeltas, aptitudeLabel),
    ].filter(Boolean);
    return parts.join(" · ");
  });
  return blocks.join("\n");
}

/** Spanish label + detail for a day-log boxer line (calendar modal). */
export function dayLogItemCopy(entry: DayLogBoxerEntry): {
  label: string;
  detail: string;
} {
  const status = entry.status ?? "trained";
  if (status === "idle") {
    return {
      label: entry.boxerName,
      detail: "No hizo nada",
    };
  }
  if (status === "injured") {
    const before = entry.injuryDaysLeftBefore;
    const after = entry.injuryDaysLeftAfter;
    const progress =
      before !== undefined && after !== undefined
        ? ` · lesión ${before}→${after} día${after === 1 ? "" : "s"}`
        : before !== undefined
          ? ` · ${before} día${before === 1 ? "" : "s"} de lesión`
          : "";
    return {
      label: entry.boxerName,
      detail: `Lesionado (${entry.injurySeverity ?? "—"})${progress}`,
    };
  }
  const sessions =
    entry.sessions.length > 0 ? entry.sessions.join(", ") : "Descanso";
  const parts = [
    `Entrenó: ${sessions}`,
    formatDeltaList(entry.statDeltas, (id) => STAT_LABELS[id] ?? id),
    formatDeltaList(entry.skillDeltas, skillName),
    formatDeltaList(entry.aptitudeDeltas, aptitudeLabel),
  ].filter(Boolean);
  return {
    label: entry.boxerName,
    detail: parts.join(" · "),
  };
}
