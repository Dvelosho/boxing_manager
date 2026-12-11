/**
 * Per-day training calendar: every scheduled training carries the game date
 * it resolves on. The game clock is local for now (Dev / pasar día); a server
 * clock can later resolve the same entries by date.
 */
import {
  addDays,
  daysBetween,
  isPreFightDay,
  trainingHorizon,
  type TrainingDay,
  type TrainingSession,
} from "@boxing-manager/sim-core/training";
import type { PendingTrainingPlan, ScheduledTraining } from "./types";

/** Future days the player can schedule, counted from today. */
export const TRAINING_LOOKAHEAD_DAYS = 7;
/** Past days the calendar shows (view only). */
export const TRAINING_PAST_DAYS = 7;

export type TrainingDayKind = "past" | "today" | "future";

export type TrainingCalendarDay = {
  date: string;
  /** Days from today (negative in the past). */
  offset: number;
  kind: TrainingDayKind;
  /** Short chip label ("Hoy", "Mañ.", "lun 12"). */
  label: string;
};

const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

function weekdayDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]!;
  return `${wd} ${d}`;
}

export function dayChipLabel(offset: number, date: string): string {
  if (offset === 0) return "Hoy";
  if (offset === 1) return "Mañ.";
  if (offset === -1) return "Ayer";
  return weekdayDay(date);
}

function dayKind(offset: number): TrainingDayKind {
  return offset < 0 ? "past" : offset === 0 ? "today" : "future";
}

/**
 * Days of the training calendar. The tutorial only teaches Ayer / Hoy / Mañ.;
 * the normal calendar shows the past week and the next seven days.
 */
export function trainingCalendarDays(
  gameDate: string,
  tutorial = false,
): TrainingCalendarDay[] {
  const from = tutorial ? -1 : -TRAINING_PAST_DAYS;
  const to = tutorial ? 1 : TRAINING_LOOKAHEAD_DAYS;
  const out: TrainingCalendarDay[] = [];
  for (let offset = from; offset <= to; offset++) {
    const date = addDays(gameDate, offset);
    out.push({ date, offset, kind: dayKind(offset), label: dayChipLabel(offset, date) });
  }
  return out;
}

/** Why a day cannot take new training; null when it can. */
export function trainingDateBlock(
  gameDate: string,
  date: string,
  fightDates: readonly string[],
): string | null {
  const offset = daysBetween(gameDate, date);
  if (offset < 0) return "Los días pasados solo se pueden ver";
  if (offset > TRAINING_LOOKAHEAD_DAYS) {
    return `Solo puedes programar hasta ${TRAINING_LOOKAHEAD_DAYS} días hacia adelante`;
  }
  if (fightDates.includes(date)) return "Ese día hay pelea";
  const horizon = trainingHorizon(gameDate, fightDates);
  if (horizon !== null && offset >= horizon) {
    return "Primero tiene que pelear: no se puede programar después de la pelea";
  }
  return null;
}

/** True on the day before a fight: only rest is allowed. */
export function forcedRestOn(
  date: string,
  fightDates: readonly string[],
): boolean {
  return isPreFightDay(date, fightDates);
}

export function scheduledOn(
  schedule: readonly ScheduledTraining[],
  boxerId: string,
  date: string,
): ScheduledTraining | undefined {
  return schedule.find((s) => s.boxerId === boxerId && s.gameDate === date);
}

export function withScheduled(
  schedule: readonly ScheduledTraining[],
  entry: ScheduledTraining,
): ScheduledTraining[] {
  return [
    ...schedule.filter(
      (s) => !(s.boxerId === entry.boxerId && s.gameDate === entry.gameDate),
    ),
    entry,
  ].sort(
    (a, b) =>
      a.gameDate.localeCompare(b.gameDate) || a.boxerId.localeCompare(b.boxerId),
  );
}

export function withoutScheduled(
  schedule: readonly ScheduledTraining[],
  boxerId: string,
  date: string,
): ScheduledTraining[] {
  return schedule.filter((s) => !(s.boxerId === boxerId && s.gameDate === date));
}

/** Sessions that actually train (rest does not count). */
export function activeSessions(
  sessions: readonly TrainingSession[],
): TrainingSession[] {
  return sessions.filter((s) => s.type !== "descanso");
}

export function scheduledDay(entry: ScheduledTraining): TrainingDay {
  return { sessions: entry.sessions };
}

/**
 * Saves made before the per-day calendar kept the remaining days of a plan
 * as `{ days, nextDate }`. Each day becomes a dated entry; it was already
 * paid when the plan was made, so nothing is refunded later.
 */
export function migrateLegacyPending(
  legacy: readonly PendingTrainingPlan[] | undefined,
  schedule: readonly ScheduledTraining[] | undefined,
): ScheduledTraining[] {
  let out = [...(schedule ?? [])];
  for (const plan of legacy ?? []) {
    plan.days.forEach((day, i) => {
      if (day.sessions.length === 0) return;
      const gameDate = addDays(plan.nextDate, i);
      if (scheduledOn(out, plan.boxerId, gameDate)) return;
      out = withScheduled(out, {
        boxerId: plan.boxerId,
        gameDate,
        sessions: day.sessions,
        paid: 0,
      });
    });
  }
  return out;
}
