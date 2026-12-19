/**
 * Build the 7-day home calendar strip: today is the 3rd day
 * (window = [today-2 … today+4]).
 *
 * Marks:
 * - − when at least one gym boxer can train that day
 * - ● when every gym boxer is busy (injured / fight / training)
 * - "pelea" label when a fight is scheduled that day
 */
import { addDays, daysBetween } from "@boxing-manager/sim-core/training";
import type { ScoutMission } from "@boxing-manager/sim-core/scouting";
import {
  injuryBlocksTraining,
  type BoxerInjury,
  type StoryState,
} from "@boxing-manager/sim-core/storyEvents";
import type { BoxerFaceSpec } from "./boxerFaces";
import type {
  DayLogEntry,
  ManagerEvent,
  ScheduledTraining,
} from "./types";
import { dayLogItemCopy } from "./dayReports";
import { formatGameDate } from "./trainingLabels";
import { eventTime } from "./fightClock";
import { hubPathForEvent } from "./eventFlow";
import type { TutorialState } from "@boxing-manager/sim-core/tutorial";

export type CalendarItemKind =
  | "fight"
  | "scout"
  | "mafia"
  | "training"
  | "idle"
  | "injured"
  | "training-gap"
  | "empty";

export type CalendarItem = {
  kind: CalendarItemKind;
  label: string;
  detail?: string;
  href?: string;
  /** Present on per-boxer training-gap items. */
  boxerId?: string;
  boxerName?: string;
};

/** Boxer who still needs a session (train or explicit rest) that day. */
export type TrainingGapBoxer = {
  boxerId: string;
  name: string;
  href?: string;
  face?: CalendarBoxer["face"];
  faceId?: string | null;
};

export type CalendarDay = {
  date: string;
  /** Index in the 7-day window (0…6); today is always 2. */
  index: number;
  isToday: boolean;
  isPast: boolean;
  weekdayLabel: string;
  dateLabel: string;
  /**
   * − (`empty`) = someone can still train;
   * ● (`event`) = everyone is busy.
   */
  marker: "event" | "empty";
  /** True when a fight is scheduled (or done) that day. */
  hasFight: boolean;
  /** True when a paid scout report arrives that day (green ?). */
  hasScoutReport: boolean;
  /** Tutorial isolated bubble marker on the frozen day. */
  hasTutorial?: boolean;
  items: CalendarItem[];
  /** One badge per gym boxer without train/rest that day. */
  trainingGaps: TrainingGapBoxer[];
  /** Short line for the strip under the marker. */
  summary: string;
};

export type CalendarBoxer = {
  id: string;
  name: string;
  injury?: BoxerInjury | null;
  isRival?: boolean;
  isOnboardingDemo?: boolean;
  face?: BoxerFaceSpec | null;
  faceId?: string | null;
};

/** Assign-training deep link for a gap badge. */
export function trainingGapHref(boxerId: string, date: string): string {
  return `/entrenamiento?boxeador=${boxerId}&dia=${date}`;
}

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function weekdayOf(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]!;
}

function fightLabel(event: ManagerEvent): string {
  if (event.specialEventId) {
    return event.eventType === "ranking" ? "Torneo / ranking" : "Torneo";
  }
  return event.eventType === "ranking" ? "Pelea de ranking" : "Pelea amistosa";
}

function isOpenEvent(e: ManagerEvent): boolean {
  return e.status !== "done" && e.status !== "withdrawn";
}

function logFor(
  dayLog: readonly DayLogEntry[] | undefined,
  date: string,
): DayLogEntry | undefined {
  return dayLog?.find((d) => d.date === date);
}

function hasTrainingOnDate(
  boxerId: string,
  date: string,
  dayLog: readonly DayLogEntry[] | undefined,
  schedule: readonly ScheduledTraining[] | undefined,
): boolean {
  const log = logFor(dayLog, date);
  if (
    log?.training.some(
      (t) =>
        t.boxerId === boxerId &&
        (t.status === "trained" || (t.status === undefined && t.sessions)),
    )
  ) {
    return true;
  }
  return (schedule ?? []).some(
    (p) => p.boxerId === boxerId && p.gameDate === date,
  );
}

function hasFightOnDate(
  boxerId: string,
  date: string,
  events: readonly ManagerEvent[],
): boolean {
  return events.some(
    (e) => e.boxerId === boxerId && e.date === date && isOpenEvent(e),
  );
}

/** True when the boxer cannot take a new training plan that day. */
export function boxerBusyOnDate(
  boxer: CalendarBoxer,
  date: string,
  events: readonly ManagerEvent[],
  dayLog?: readonly DayLogEntry[],
  schedule?: readonly ScheduledTraining[],
): boolean {
  if (injuryBlocksTraining(boxer.injury, date)) return true;
  if (hasFightOnDate(boxer.id, date, events)) return true;
  if (hasTrainingOnDate(boxer.id, date, dayLog, schedule)) return true;
  return false;
}

export type CalendarInput = {
  gameDate: string;
  events: readonly ManagerEvent[];
  missions: readonly ScoutMission[];
  story: Pick<StoryState, "mafiaStatus" | "mafia">;
  dayLog?: readonly DayLogEntry[];
  trainingSchedule?: readonly ScheduledTraining[];
  roster?: readonly CalendarBoxer[];
  /** Mark today with T while the tutorial time bubble is active. */
  tutorialActive?: boolean;
  gameTime?: string;
  tutorial?: TutorialState;
};

/** Seven days with today as the third entry. */
export function weekCalendar(input: CalendarInput): CalendarDay[] {
  const roster = (input.roster ?? []).filter(
    (b) => !b.isRival && !b.isOnboardingDemo,
  );
  const days: CalendarDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(input.gameDate, i - 2);
    const isPast = daysBetween(date, input.gameDate) > 0;
    const isToday = i === 2;
    const items: CalendarItem[] = [];

    let hasFight = false;
    for (const e of input.events) {
      if (e.date !== date) continue;
      if (e.status === "done" || e.status === "withdrawn") {
        if (isPast) {
          hasFight = true;
          items.push({
            kind: "fight",
            label: `${fightLabel(e)} (hecha)`,
            detail: `${eventTime(e)}${e.result ? ` · ${e.result.outcome}` : ""}`,
            href: `/evento/${e.id}/resultado`,
          });
        }
        continue;
      }
      hasFight = true;
      const tutorial = input.tutorial;
      items.push({
        kind: "fight",
        label: `${fightLabel(e)} · ${eventTime(e)}`,
        detail: e.eventType,
        href: tutorial
          ? hubPathForEvent(
              e,
              tutorial,
              input.gameDate,
              input.gameTime ?? "08:00",
            )
          : `/evento/${e.id}`,
      });
    }

    let hasScoutReport = false;
    for (const m of input.missions) {
      if (m.returnsOn !== date) continue;
      hasScoutReport = true;
      items.push({
        kind: "scout",
        label: "Informe del ojeador",
        detail: "Llega el informe (marca ? verde)",
        href: "/ojeador",
      });
    }

    if (
      input.story.mafiaStatus === "active" &&
      input.story.mafia &&
      input.story.mafia.dueDate === date
    ) {
      items.push({
        kind: "mafia",
        label: "Cobro mafioso",
        detail: "Vence el préstamo",
        href: "/correo",
      });
    }

    const log = logFor(input.dayLog, date);
    if (log && log.training.length > 0) {
      for (const t of log.training) {
        const copy = dayLogItemCopy(t);
        const status = t.status ?? "trained";
        items.push({
          kind:
            status === "idle"
              ? "idle"
              : status === "injured"
                ? "injured"
                : "training",
          label: copy.label,
          detail: copy.detail,
          href:
            status === "trained"
              ? `/entrenamiento?boxeador=${t.boxerId}`
              : undefined,
        });
      }
    }

    if (!isPast) {
      for (const entry of input.trainingSchedule ?? []) {
        if (entry.gameDate !== date) continue;
        const name = roster.find((b) => b.id === entry.boxerId)?.name;
        if (!name) continue;
        items.push({
          kind: "training",
          label: `${name}: entrenamiento programado`,
          detail: `${entry.sessions.length} ${entry.sessions.length === 1 ? "sesión" : "sesiones"}`,
          href: `/entrenamiento?boxeador=${entry.boxerId}&dia=${date}`,
        });
      }
    }

    const trainingGaps: TrainingGapBoxer[] = [];
    for (const b of roster) {
      if (
        boxerBusyOnDate(
          b,
          date,
          input.events,
          input.dayLog,
          input.trainingSchedule,
        )
      ) {
        continue;
      }
      const href = isPast ? undefined : trainingGapHref(b.id, date);
      trainingGaps.push({
        boxerId: b.id,
        name: b.name,
        href,
        face: b.face,
        faceId: b.faceId,
      });
      items.push({
        kind: "training-gap",
        label: `${b.name}: falta entrenamiento`,
        detail: isPast
          ? "Sin sesión ese día"
          : "Toca para asignar entrenamiento o descanso",
        href,
        boxerId: b.id,
        boxerName: b.name,
      });
    }

    const canTrainAnyone =
      roster.length === 0 ? !hasFight : trainingGaps.length > 0;
    // − = someone can train; ● = everyone busy.
    const marker: CalendarDay["marker"] = canTrainAnyone ? "empty" : "event";

    if (items.length === 0) {
      if (isPast) {
        items.push({
          kind: "empty",
          label: "Nada que informar",
          detail: "Sin entrenamiento ni eventos ese día",
        });
      } else {
        items.push({
          kind: "empty",
          label: "Todos ocupados",
          detail: "Nadie puede entrenar este día",
        });
      }
    }

    const hasTutorial = Boolean(input.tutorialActive && isToday);
    if (hasTutorial) {
      items.unshift({
        kind: "empty",
        label: "Tutorial (T)",
        detail: "El tutorial ocurre en una burbuja de tiempo aparte del calendario normal",
      });
    }

    const summary = hasTutorial
      ? "T"
      : hasFight
        ? "pelea"
        : canTrainAnyone
          ? isPast
            ? log && log.training.some((t) => (t.status ?? "trained") === "trained")
              ? "Ent."
              : "Sin ent."
            : "Disp."
          : "Ocupados";

    days.push({
      date,
      index: i,
      isToday,
      isPast,
      weekdayLabel: weekdayOf(date),
      dateLabel: formatGameDate(date),
      marker,
      hasFight,
      hasScoutReport,
      hasTutorial,
      items,
      trainingGaps,
      summary,
    });
  }
  return days;
}

/**
 * Gym boxers without a train/rest session on `date` (same rule as home calendar).
 * Used by the training-page calendar strip.
 */
export function trainingGapsForDate(input: {
  date: string;
  events: readonly ManagerEvent[];
  dayLog?: readonly DayLogEntry[];
  trainingSchedule?: readonly ScheduledTraining[];
  roster: readonly CalendarBoxer[];
  /** Past days are view-only: gaps have no assign href. */
  linkable?: boolean;
}): TrainingGapBoxer[] {
  const roster = input.roster.filter((b) => !b.isRival && !b.isOnboardingDemo);
  const gaps: TrainingGapBoxer[] = [];
  for (const b of roster) {
    if (
      boxerBusyOnDate(
        b,
        input.date,
        input.events,
        input.dayLog,
        input.trainingSchedule,
      )
    ) {
      continue;
    }
    gaps.push({
      boxerId: b.id,
      name: b.name,
      href: input.linkable === false ? undefined : trainingGapHref(b.id, input.date),
      face: b.face,
      faceId: b.faceId,
    });
  }
  return gaps;
}
