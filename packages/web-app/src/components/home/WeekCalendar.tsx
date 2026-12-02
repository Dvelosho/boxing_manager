import { Link } from "react-router-dom";
import type { CalendarDay } from "../../data/calendarEvents";

type Props = {
  days: CalendarDay[];
};

export function WeekCalendar({ days }: Props) {
  return (
    <div
      className="grid grid-cols-7 gap-1 sm:gap-1.5"
      data-testid="week-calendar"
      role="list"
      aria-label="Calendario de 7 días"
    >
      {days.map((day) => (
        <article
          key={day.date}
          role="listitem"
          data-testid={`calendar-day-${day.index}`}
          data-today={day.isToday ? "true" : "false"}
          className={`flex min-h-[5.5rem] flex-col rounded-md border p-1.5 text-[10px] leading-tight sm:text-xs ${
            day.isToday
              ? "border-brand bg-brand/15"
              : "border-white/10 bg-black/20"
          }`}
        >
          <p
            className={`font-semibold uppercase tracking-wide ${
              day.isToday ? "text-brand-light" : "text-[var(--color-muted)]"
            }`}
          >
            {day.weekdayLabel}
          </p>
          <p className="mt-0.5 font-display text-sm sm:text-base">
            {day.date.split("-")[2]}
          </p>
          <ul className="mt-1 flex flex-1 flex-col gap-0.5">
            {day.items.map((item, i) => {
              const body = (
                <span
                  className={
                    item.kind === "training-gap"
                      ? "text-amber-200/90"
                      : item.kind === "mafia"
                        ? "text-red-200"
                        : "text-white/90"
                  }
                >
                  {item.label}
                </span>
              );
              return (
                <li key={`${item.kind}-${i}`} data-testid={`calendar-item-${item.kind}`}>
                  {item.href ? (
                    <Link to={item.href} className="underline-offset-2 hover:underline">
                      {body}
                    </Link>
                  ) : (
                    body
                  )}
                </li>
              );
            })}
          </ul>
        </article>
      ))}
    </div>
  );
}
