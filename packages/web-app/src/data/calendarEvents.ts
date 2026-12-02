/**
 * Build the 7-day home calendar strip: today is the 3rd day
 * (window = [today-2 … today+4]).
 *
 * Symbols: blue ● when there is a fight/scout/mafia/training; red − otherwise.
 * Tap opens the day detail (past: training report or “nada que informar”).
 */
import { addDays, daysBetween } from "@boxing-manager/sim-core/training";
import type { ScoutMission } from "@boxing-manager/sim-core/scouting";
import type { StoryState } from "@boxing-manager/sim-core/storyEvents";
import type { DayLogEntry, ManagerEvent } from "./types";
import { formatGameDate } from "./trainingLabels";
import { eventTime } from "./fightClock";

export type CalendarItemKind =
  | "fight"
  | "scout"
  | "mafia"
  | "training"
  | "training-gap"
  | "empty";

export type CalendarItem = {
  kind: CalendarItemKind;
  label: string;
  detail?: string;
  href?: string;
};

export type CalendarDay = {
  date: string;
  /** Index in the 7-day window (0…6); today is always 2. */
  index: number;
  isToday: boolean;
  isPast: boolean;
  weekdayLabel: string;
  dateLabel: string;
  /** Blue ● when something is on; red − when empty / no training. */
  marker: "event" | "empty";
  items: CalendarItem[];
  /** Short line for the strip under the marker. */
  summary: string;
};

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

export type CalendarInput = {
  gameDate: string;
  events: readonly ManagerEvent[];
  missions: readonly ScoutMission[];
  story: Pick<StoryState, "mafiaStatus" | "mafia">;
  dayLog?: readonly DayLogEntry[];
};

function logFor(
  dayLog: readonly DayLogEntry[] | undefined,
  date: string,
): DayLogEntry | undefined {
  return dayLog?.find((d) => d.date === date);
}

/** Seven days with today as the third entry. */
export function weekCalendar(input: CalendarInput): CalendarDay[] {
  const days: CalendarDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(input.gameDate, i - 2);
    const isPast = daysBetween(date, input.gameDate) > 0;
    const isToday = i === 2;
    const items: CalendarItem[] = [];

    for (const e of input.events) {
      if (e.date !== date) continue;
      if (e.status === "done" || e.status === "withdrawn") {
        if (isPast) {
          items.push({
            kind: "fight",
            label: `${fightLabel(e)} (hecha)`,
            detail: `${eventTime(e)}${e.result ? ` · ${e.result.outcome}` : ""}`,
            href: `/evento/${e.id}/resultado`,
          });
        }
        continue;
      }
      const ready = e.preparation && date <= input.gameDate;
      items.push({
        kind: "fight",
        label: `${fightLabel(e)} · ${eventTime(e)}`,
        detail: e.eventType,
        href: ready
          ? e.weightLimit && !e.weighIn
            ? `/evento/${e.id}/pesaje`
            : `/evento/${e.id}/pelea`
          : `/evento/${e.id}/prep`,
      });
    }

    for (const m of input.missions) {
      if (m.returnsOn !== date) continue;
      items.push({
        kind: "scout",
        label: "Cita ojeador",
        detail: "Vuelve con informe",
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
        items.push({
          kind: "training",
          label: `Ent. ${t.boxerName}`,
          detail:
            t.sessions.length > 0
              ? t.sessions.join(", ")
              : "Día de entrenamiento",
          href: `/entrenamiento?boxeador=${t.boxerId}`,
        });
      }
    }

    const hasReal =
      items.some((it) => it.kind !== "training-gap" && it.kind !== "empty");

    if (!hasReal) {
      if (isPast) {
        items.push({
          kind: "empty",
          label: "Nada que informar",
          detail: "Sin entrenamiento ni eventos ese día",
        });
      } else {
        items.push({
          kind: "training-gap",
          label: "Sin entrenamiento",
          detail: "No hay nada agendado",
          href: "/entrenamiento",
        });
      }
    }

    const marker: CalendarDay["marker"] = hasReal ? "event" : "empty";
    const summary = hasReal
      ? items
          .filter((it) => it.kind !== "empty" && it.kind !== "training-gap")
          .map((it) => it.label)
          .slice(0, 2)
          .join(" · ")
      : isPast
        ? "Nada que informar"
        : "Sin ent.";

    days.push({
      date,
      index: i,
      isToday,
      isPast,
      weekdayLabel: weekdayOf(date),
      dateLabel: formatGameDate(date),
      marker,
      items,
      summary,
    });
  }
  return days;
}
