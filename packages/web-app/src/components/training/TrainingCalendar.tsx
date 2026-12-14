import { useEffect, useRef } from "react";
import type { TrainingGapBoxer } from "../../data/calendarEvents";
import type { TrainingCalendarDay } from "../../data/trainingSchedule";
import { fatigueBandColor } from "../boxers/FatigueMeter";
import { TrainingGapBadges } from "./TrainingGapBadges";

export type CalendarMark = "trained" | "scheduled" | "fight" | "rest" | null;

type Props = {
  days: readonly TrainingCalendarDay[];
  selected: string;
  marks: Readonly<Record<string, CalendarMark>>;
  tutorial: boolean;
  /** Projected fatigue band id at the start of each day (today and future). */
  fatigue?: Readonly<Record<string, string>>;
  /** Per-date badges for boxers still missing a session. */
  gapsByDate?: Readonly<Record<string, readonly TrainingGapBoxer[]>>;
  onSelect: (date: string) => void;
  onGapSelect?: (gap: TrainingGapBoxer, date: string) => void;
};

const MARK_TEXT: Record<Exclude<CalendarMark, null>, string> = {
  trained: "Entrenó",
  scheduled: "Prog.",
  fight: "Pelea",
  rest: "Desc.",
};

function dayNumber(iso: string): string {
  return String(Number(iso.slice(8, 10)));
}

/** Day strip of the training page: past days are view-only. */
export function TrainingCalendar({
  days,
  selected,
  marks,
  tutorial,
  fatigue = {},
  gapsByDate = {},
  onSelect,
  onGapSelect,
}: Props) {
  const todayRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    todayRef.current?.scrollIntoView?.({ block: "nearest", inline: "center" });
  }, []);

  return (
    <div
      role="tablist"
      aria-label="Días de entrenamiento"
      data-testid="train-calendar"
      data-mode={tutorial ? "tutorial" : "normal"}
      className={
        tutorial
          ? "grid grid-cols-3 gap-2"
          : "-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1"
      }
    >
      {days.map((d) => {
        const active = d.date === selected;
        const mark = marks[d.date] ?? null;
        const band = fatigue[d.date];
        const gaps = gapsByDate[d.date] ?? [];
        return (
          <div
            key={d.date}
            className={`flex shrink-0 snap-center flex-col items-center ${
              tutorial ? "" : "min-w-[56px]"
            }`}
          >
            <button
              ref={d.kind === "today" ? todayRef : undefined}
              type="button"
              role="tab"
              aria-selected={active}
              aria-label={`${d.label} ${d.date}${d.kind === "past" ? " (solo ver)" : ""}`}
              data-testid={`train-cal-${d.date}`}
              data-kind={d.kind}
              onClick={() => onSelect(d.date)}
              className={`flex min-h-[56px] w-full flex-col items-center justify-center rounded-md border px-2 py-1 text-center transition ${
                active
                  ? "border-brand bg-brand text-white"
                  : d.kind === "past"
                    ? "border-white/10 bg-black/20 text-white/60"
                    : "border-white/15 bg-white/5 hover:bg-white/10"
              }`}
            >
              <span className="text-[11px] font-semibold uppercase leading-tight">
                {d.label}
              </span>
              {!tutorial && d.offset !== 0 && d.offset !== 1 && d.offset !== -1 ? null : (
                <span className="text-[11px] leading-tight opacity-80">
                  {dayNumber(d.date)}
                </span>
              )}
              <span
                className={`mt-0.5 text-[10px] leading-tight ${
                  active ? "text-white" : "text-[var(--color-muted)]"
                }`}
                data-testid={`train-cal-mark-${d.date}`}
              >
                {mark ? MARK_TEXT[mark] : "·"}
              </span>
              {band && (
                <span
                  aria-hidden
                  className={`mt-0.5 inline-block h-1.5 w-1.5 rounded-full ${fatigueBandColor(band).bar}`}
                  data-testid={`train-cal-fatigue-${d.date}`}
                  data-band={band}
                />
              )}
            </button>
            {!tutorial && gaps.length > 0 && (
              <TrainingGapBadges
                gaps={gaps}
                testIdPrefix={`train-cal-gap-${d.date}`}
                onSelect={
                  onGapSelect
                    ? (gap) => onGapSelect(gap, d.date)
                    : undefined
                }
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
