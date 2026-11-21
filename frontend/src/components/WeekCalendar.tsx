import { useId, useState } from "react";
import type { DashboardDay, DashboardEvent } from "../types";

type Props = {
  days: DashboardDay[];
  weekStart: string;
  weekEnd: string;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onThisWeek: () => void;
};

const WEEKDAY_ES: Record<string, string> = {
  Mon: "Lun",
  Tue: "Mar",
  Wed: "Mié",
  Thu: "Jue",
  Fri: "Vie",
  Sat: "Sáb",
  Sun: "Dom",
};

function formatWeekLabel(start: string, end: string): string {
  const fmt = (iso: string) => {
    const [, m, d] = iso.split("-");
    return `${Number(d)}/${Number(m)}`;
  };
  return `${fmt(start)} – ${fmt(end)}`;
}

function GloveMark() {
  return <span className="week-cal__glove" aria-hidden="true" title="Combate" />;
}

function DayCell({ day }: { day: DashboardDay }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();
  const label = WEEKDAY_ES[day.weekday] ?? day.weekday;
  const primary = day.events[0];

  return (
    <li
      className={[
        "week-cal__day",
        day.is_today ? "is-today" : "",
        day.has_fight ? "has-fight" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      onMouseEnter={() => day.has_fight && setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => day.has_fight && setOpen(true)}
      onBlur={() => setOpen(false)}
    >
      <button
        type="button"
        className="week-cal__day-btn"
        aria-describedby={day.has_fight ? tipId : undefined}
        aria-label={
          day.has_fight
            ? `${label} ${day.day}, combate programado`
            : `${label} ${day.day}`
        }
      >
        <span className="week-cal__weekday">{label}</span>
        <span className="week-cal__num">{day.day}</span>
        {day.has_fight ? (
          <span className="week-cal__marks">
            <span className="week-cal__dot" aria-hidden="true" />
            <GloveMark />
          </span>
        ) : (
          <span className="week-cal__marks week-cal__marks--empty" aria-hidden="true" />
        )}
      </button>
      {day.has_fight && open && primary ? (
        <div className="week-cal__tooltip" id={tipId} role="tooltip">
          {day.events.map((ev) => (
            <TooltipRow key={ev.id} event={ev} />
          ))}
        </div>
      ) : null}
    </li>
  );
}

function TooltipRow({ event }: { event: DashboardEvent }) {
  const setupHref =
    event.needs_setup || event.status === "pending"
      ? event.precombat_url
      : event.url;
  const setupLabel = event.config_locked
    ? "Ver preparación"
    : event.needs_setup
      ? "Preparar combate"
      : null;

  return (
    <div className="week-cal__tip-row">
      <a href={event.url}>
        <strong>{event.own_boxer.display_name}</strong>
        <span> vs {event.opponent.display_name}</span>
      </a>
      <span className="week-cal__tip-meta">
        {event.time} · {event.match_type_label}
        {event.config_locked ? " · listo" : event.needs_setup ? " · sin prep." : ""}
      </span>
      {setupLabel ? (
        <a className="week-cal__tip-setup" href={setupHref}>
          {setupLabel}
        </a>
      ) : null}
    </div>
  );
}

export function WeekCalendar({
  days,
  weekStart,
  weekEnd,
  onPrevWeek,
  onNextWeek,
  onThisWeek,
}: Props) {
  return (
    <section className="week-cal" aria-label="Calendario semanal de combates">
      <header className="week-cal__header">
        <h2 className="week-cal__title">Semana de combates</h2>
        <p className="week-cal__range">{formatWeekLabel(weekStart, weekEnd)}</p>
        <div className="week-cal__nav">
          <button type="button" className="week-cal__nav-btn" onClick={onPrevWeek}>
            ← Anterior
          </button>
          <button type="button" className="week-cal__nav-btn" onClick={onThisWeek}>
            Esta semana
          </button>
          <button type="button" className="week-cal__nav-btn" onClick={onNextWeek}>
            Siguiente →
          </button>
        </div>
      </header>
      <ol className="week-cal__grid">
        {days.map((day) => (
          <DayCell key={day.date} day={day} />
        ))}
      </ol>
    </section>
  );
}
