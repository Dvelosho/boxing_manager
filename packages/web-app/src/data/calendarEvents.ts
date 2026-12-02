/**
 * Build the 7-day home calendar strip: today is the 3rd day
 * (window = [today-2 … today+4]).
 */
import { addDays, daysBetween } from "@boxing-manager/sim-core/training";
import type { ScoutMission } from "@boxing-manager/sim-core/scouting";
import type { StoryState } from "@boxing-manager/sim-core/storyEvents";
import type { ManagerEvent } from "./types";
import { formatGameDate } from "./trainingLabels";

export type CalendarItemKind = "fight" | "scout" | "mafia" | "training-gap";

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
  weekdayLabel: string;
  dateLabel: string;
  items: CalendarItem[];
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
  /** True when no fight/scout/mafia and the day has no planned training marker. */
  trainingMissing?: (date: string) => boolean;
};

/** Seven days with today as the third entry. */
export function weekCalendar(input: CalendarInput): CalendarDay[] {
  const days: CalendarDay[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(input.gameDate, i - 2);
    const items: CalendarItem[] = [];

    for (const e of input.events) {
      if (e.date !== date) continue;
      if (e.status === "done" || e.status === "withdrawn") continue;
      items.push({
        kind: "fight",
        label: fightLabel(e),
        detail: e.eventType,
        href: `/evento/${e.id}/prep`,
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

    if (items.length === 0) {
      const missing = input.trainingMissing?.(date) ?? true;
      if (missing && daysBetween(input.gameDate, date) >= 0) {
        items.push({
          kind: "training-gap",
          label: "Sin entrenamiento",
          detail: "No hay nada agendado",
          href: "/entrenamiento",
        });
      } else if (items.length === 0 && daysBetween(date, input.gameDate) > 0) {
        // Past empty days stay blank rather than shouting about training.
      }
    }

    days.push({
      date,
      index: i,
      isToday: i === 2,
      weekdayLabel: weekdayOf(date),
      dateLabel: formatGameDate(date),
      items,
    });
  }
  return days;
}
