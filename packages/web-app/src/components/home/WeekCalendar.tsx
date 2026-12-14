import { useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import type { CalendarDay } from "../../data/calendarEvents";
import { Modal } from "../common/Modal";
import { TrainingGapBadges } from "../training/TrainingGapBadges";

type Props = {
  days: CalendarDay[];
  /** Called when the player opens a day marked with tutorial T. */
  onTutorialDayOpen?: (day: CalendarDay) => void;
};

export function WeekCalendar({ days, onTutorialDayOpen }: Props) {
  const [open, setOpen] = useState<CalendarDay | null>(null);

  function openDay(day: CalendarDay) {
    setOpen(day);
    if (day.hasTutorial) onTutorialDayOpen?.(day);
  }

  function onDayKeyDown(e: KeyboardEvent<HTMLDivElement>, day: CalendarDay) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openDay(day);
    }
  }

  return (
    <>
      <div
        className="grid grid-cols-7 gap-1 sm:gap-1.5"
        data-testid="week-calendar"
        role="list"
        aria-label="Calendario de 7 días"
      >
        {days.map((day) => (
          <div
            key={day.date}
            role="listitem"
            tabIndex={0}
            data-testid={`calendar-day-${day.index}`}
            data-today={day.isToday ? "true" : "false"}
            data-marker={day.marker}
            data-has-fight={day.hasFight ? "true" : "false"}
            data-tutorial={day.hasTutorial ? "true" : "false"}
            data-gaps={day.trainingGaps.length}
            aria-label={`${day.dateLabel}: ${day.summary}`}
            className={`flex min-h-[5.5rem] cursor-pointer flex-col rounded-md border p-1.5 text-left text-[10px] leading-tight sm:text-xs ${
              day.isToday
                ? "border-brand bg-brand/15"
                : "border-white/10 bg-black/20"
            }`}
            onClick={() => openDay(day)}
            onKeyDown={(e) => onDayKeyDown(e, day)}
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
            {day.hasTutorial && (
              <p
                className="mt-1 text-center font-display text-lg leading-none text-amber-300"
                data-testid={`calendar-tutorial-${day.index}`}
              >
                T
              </p>
            )}
            {day.hasFight && !day.hasTutorial && (
              <p
                className="mt-1 text-center text-[9px] font-semibold uppercase tracking-wide text-amber-300 sm:text-[10px]"
                data-testid={`calendar-pelea-${day.index}`}
              >
                pelea
              </p>
            )}
            {day.hasScoutReport && (
              <p
                className="mt-1 text-center font-display text-base leading-none text-green-400"
                data-testid={`calendar-scout-${day.index}`}
                title="Informe del ojeador"
                aria-label="Informe del ojeador"
              >
                ?
              </p>
            )}
            {!day.hasTutorial && day.trainingGaps.length > 0 && (
              <div
                className="mt-1"
                data-testid={`calendar-gaps-${day.index}`}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <TrainingGapBadges
                  gaps={day.trainingGaps}
                  testIdPrefix={`calendar-gap-${day.date}`}
                />
              </div>
            )}
            {!day.hasTutorial && (
              <p
                className={`mt-auto pt-1 text-center font-display text-lg leading-none ${
                  day.marker === "event" ? "text-sky-400" : "text-red-400"
                }`}
                data-testid={`calendar-marker-${day.index}`}
                aria-hidden
              >
                {day.marker === "event" ? "●" : "−"}
              </p>
            )}
          </div>
        ))}
      </div>

      <Modal
        open={open !== null}
        title={open?.dateLabel ?? ""}
        onClose={() => setOpen(null)}
      >
        <ul className="flex flex-col gap-2 text-sm" data-testid="calendar-detail-items">
          {(open?.items ?? []).map((item, i) => {
            const body = (
              <span>
                <span className="font-semibold">{item.label}</span>
                {item.detail && (
                  <span className="mt-0.5 block text-xs text-[var(--color-muted)]">
                    {item.detail}
                  </span>
                )}
              </span>
            );
            return (
              <li
                key={`${item.kind}-${item.boxerId ?? i}`}
                data-testid={`calendar-item-${item.kind}`}
                data-boxer-id={item.boxerId}
                className="rounded-md border border-white/10 bg-white/5 px-3 py-2"
              >
                {item.href ? (
                  <Link
                    to={item.href}
                    className="block underline-offset-2 hover:underline"
                    onClick={() => setOpen(null)}
                  >
                    {body}
                  </Link>
                ) : (
                  body
                )}
              </li>
            );
          })}
        </ul>
      </Modal>
    </>
  );
}
