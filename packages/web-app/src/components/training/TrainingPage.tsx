import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  remainingBasicMoves,
  tutorialConfig,
  tutorialForceEsquivaTraining,
  tutorialFreeTraining,
  tutorialRestCadenceTipPending,
  tutorialTrainingPending,
  isTutorialEvent,
} from "@boxing-manager/sim-core/tutorial";
import {
  addDays,
  daysBetween,
  discountAmount,
  isPreFightDay,
  planCostBreakdown,
  sessionCost,
  slotsPerDay,
  trainingConfig,
  type TrainingRunReport,
  type TrainingSession,
} from "@boxing-manager/sim-core/training";
import type { WeeklyReport } from "@boxing-manager/sim-core/gym";
import { trainingBonusSources } from "@boxing-manager/sim-core/gymStaff";
import { openOffers } from "@boxing-manager/sim-core/mail";
import { trainingSponsor } from "@boxing-manager/sim-core/sponsors";
import { freeSessionsFromFacilities } from "@boxing-manager/sim-core/staff";
import { injuryBlocksTraining } from "@boxing-manager/sim-core/storyEvents";
import {
  fatigueBand,
  fatigueConfig,
  injuryChance,
  previewDayFatigue,
} from "@boxing-manager/sim-core/fatigue";
import { toProfile } from "../../data/boxerTraining";
import {
  fatigueWarningText,
  multText,
  projectFatigue,
} from "../../data/boxerFatigue";
import { FatigueMeter } from "../boxers/FatigueMeter";
import {
  formatGameDate,
  formatLevel,
  STAT_LABELS,
  targetLabel,
} from "../../data/trainingLabels";
import { formatMoney } from "../../data/economyLabels";
import { radarStats, RADAR_MAX } from "../../data/boxerStats";
import { dayLogItemCopy } from "../../data/dayReports";
import {
  trainingGapsForDate,
  type TrainingGapBoxer,
} from "../../data/calendarEvents";
import {
  dayChipLabel,
  scheduledOn,
  trainingCalendarDays,
  trainingDateBlock,
} from "../../data/trainingSchedule";
import type { DayLogBoxerEntry, DayLogEntry } from "../../data/types";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { EconomyStrip } from "../economy/EconomyStrip";
import { bodyLine, weightClassLabel } from "../../data/bodyLabels";
import { Button } from "../common/Button";
import { StatRadar } from "../boxers/StatRadar";
import { NutritionPage } from "../nutrition/NutritionPage";
import { BonusCard } from "./BonusCard";
import { SessionPicker } from "./SessionPicker";
import { TrainingCalendar, type CalendarMark } from "./TrainingCalendar";
import { TrainingConfirm } from "./TrainingConfirm";
import type { BoxerFood } from "../../data/boxerNutrition";
import { TrainingSummary } from "./TrainingSummary";
import { DayChangePopup } from "../tutorial/DayChangePopup";

type Slot = TrainingSession | null;

const TABS = [
  { id: "plan", label: "Plan" },
  { id: "nutricion", label: "Nutrición" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function emptySlots(): Slot[] {
  return Array.from({ length: slotsPerDay() }, () => null);
}

function sessionLabel(s: TrainingSession): string {
  const base = trainingConfig.sessions[s.type]?.label ?? s.type;
  return s.target ? `${base} · ${targetLabel(s.target)}` : base;
}

function sessionTrainsMove(s: TrainingSession, moveId: string): boolean {
  return s.target?.kind === "move" && s.target.id === moveId;
}

function boxerLogOn(
  dayLog: readonly DayLogEntry[],
  date: string,
  boxerId: string,
): DayLogBoxerEntry | undefined {
  return dayLog
    .find((d) => d.date === date)
    ?.training.find((t) => t.boxerId === boxerId);
}

function trainedOn(
  dayLog: readonly DayLogEntry[],
  date: string,
  boxerId: string,
): boolean {
  const entry = boxerLogOn(dayLog, date, boxerId);
  return !!entry && (entry.status ?? "trained") === "trained";
}

export function TrainingPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const roster = useRoster();
  const gameDate = useManagerStore((s) => s.gameDate);
  const dayLog = useManagerStore((s) => s.dayLog);
  const schedule = useManagerStore((s) => s.trainingSchedule);
  const events = useManagerStore((s) => s.events);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const nextEvent = useManagerStore((s) => s.nextEvent);
  const upcomingFightDates = useManagerStore((s) => s.upcomingFightDates);
  const trainBoxer = useManagerStore((s) => s.trainBoxer);
  const scheduleTraining = useManagerStore((s) => s.scheduleTraining);
  const cancelScheduledTraining = useManagerStore(
    (s) => s.cancelScheduledTraining,
  );
  const tutorial = useManagerStore((s) => s.tutorial);
  const runTutorialTraining = useManagerStore((s) => s.runTutorialTraining);
  const skipTutorial = useManagerStore((s) => s.skipTutorial);
  const markTutorialRestCadenceTipShown = useManagerStore(
    (s) => s.markTutorialRestCadenceTipShown,
  );
  const restCadenceTipPending = tutorialRestCadenceTipPending(tutorial);
  const [restCadenceTipOpen, setRestCadenceTipOpen] = useState(
    restCadenceTipPending,
  );
  const cash = useManagerStore((s) => s.gymState.cash);
  const tutorialTraining = tutorialTrainingPending(tutorial);
  const tutorialCalendar = tutorial.status === "active";
  const forceEsquiva = tutorialForceEsquivaTraining(tutorial);
  const freeTutorialTrain = tutorialFreeTraining(tutorial);
  const tutorialRemaining = forceEsquiva
    ? [tutorialConfig.forceTrainMove]
    : remainingBasicMoves(tutorial.chosenMoves);
  const [dayChange, setDayChange] = useState<{
    body: string;
    posterSrc: string;
  } | null>(null);
  const [skillUnlockOpen, setSkillUnlockOpen] = useState(forceEsquiva);
  const sponsorship = useManagerStore((s) => s.sponsorship);
  const mailbox = useManagerStore((s) => s.mailbox);
  const gymId = useManagerStore((s) => s.gymId());
  const gymState = useManagerStore((s) => s.gymState);
  const bonusSources = useMemo(() => trainingBonusSources(gymState), [gymState]);
  const freeSessions = useMemo(
    () => freeSessionsFromFacilities(gymState.facilities),
    [gymState.facilities],
  );

  const tab: TabId =
    TABS.find((t) => t.id === params.get("tab"))?.id ?? "plan";

  const queryBoxerId = params.get("boxeador");
  const [boxerPicked, setBoxerPicked] = useState(
    roster.length <= 1 || Boolean(queryBoxerId) || tutorialTraining,
  );
  const [boxerId, setBoxerId] = useState<string>(
    queryBoxerId ??
      (tutorialTraining ? tutorial.boxerId : null) ??
      roster[0]?.id ??
      "",
  );
  const boxer = getBoxer(boxerId) ?? roster[0];
  const activeId = boxer?.id ?? "";
  const tutorialMode =
    tutorialTraining && (!tutorial.boxerId || tutorial.boxerId === activeId);

  const calendarDays = useMemo(
    () => trainingCalendarDays(gameDate, tutorialCalendar),
    [gameDate, tutorialCalendar],
  );
  const initialDay = params.get("dia");
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    initialDay &&
    ISO_DAY.test(initialDay) &&
    calendarDays.some((d) => d.date === initialDay)
      ? initialDay
      : gameDate,
  );
  useEffect(() => {
    setSelectedDate((prev) =>
      calendarDays.some((d) => d.date === prev) ? prev : gameDate,
    );
  }, [calendarDays, gameDate]);

  const fight = activeId ? nextEvent(activeId) : undefined;
  const rival = fight ? getBoxer(fight.rivalId) : undefined;
  const fightDates = useMemo(
    () => (activeId ? upcomingFightDates(activeId) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [activeId, events, gameDate, upcomingFightDates],
  );
  const maxDays = fight ? daysBetween(gameDate, fight.date) : null;
  const fightToday = events.find(
    (e) =>
      e.boxerId === activeId &&
      e.status !== "done" &&
      e.status !== "withdrawn" &&
      e.date === gameDate,
  );

  const [slots, setSlots] = useState<Slot[]>(emptySlots);
  const [picker, setPicker] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [saved, setSaved] = useState<{ date: string; cost: number } | null>(
    null,
  );
  const [report, setReport] = useState<{
    report: TrainingRunReport;
    date: string;
    toDate: string;
    boxerName: string;
    weeklyReports: WeeklyReport[];
    departed: string[];
    food: BoxerFood[];
    scheduledDays: number;
  } | null>(null);

  useEffect(() => {
    setSlots(emptySlots());
    setPicker(null);
    setError(null);
  }, [activeId, selectedDate]);

  useEffect(() => {
    if (restCadenceTipPending && tutorialMode) setRestCadenceTipOpen(true);
  }, [restCadenceTipPending, tutorialMode]);

  useEffect(() => {
    if (!tutorialMode || !restCadenceTipOpen || !restCadenceTipPending) return;
    markTutorialRestCadenceTipShown();
  }, [
    tutorialMode,
    restCadenceTipOpen,
    restCadenceTipPending,
    markTutorialRestCadenceTipShown,
  ]);

  if (roster.length === 0 || !boxer) {
    return (
      <section className="flex flex-col gap-4" data-testid="training-empty">
        <h1 className="font-display text-2xl">Entrenamiento</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Primero crea un boxeador en tu plantilla para entrenarlo.
        </p>
        <Link
          to="/boxeadores/nuevo"
          className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          Crear boxeador
        </Link>
      </section>
    );
  }

  const offset = daysBetween(gameDate, selectedDate);
  const nextDate = addDays(selectedDate, 1);
  const canAddNextDay =
    !tutorialCalendar &&
    trainingDateBlock(gameDate, nextDate, fightDates) === null &&
    !scheduledOn(schedule, activeId, nextDate) &&
    !injuryBlocksTraining(boxer.injury, nextDate);

  function addNextDay() {
    setReport(null);
    setSaved(null);
    setSelectedDate(nextDate);
  }

  if (report) {
    return (
      <TrainingSummary
        report={report.report}
        toDate={report.toDate}
        boxerName={report.boxerName}
        weeklyReports={report.weeklyReports}
        departed={report.departed}
        food={report.food}
        scheduledDays={report.scheduledDays}
        fightEventId={fightToday?.id ?? null}
        fightHref={
          fightToday
            ? isTutorialEvent(tutorial, fightToday.id)
              ? `/evento/${fightToday.id}`
              : `/evento/${fightToday.id}`
            : null
        }
        onNextDay={canAddNextDay ? addNextDay : undefined}
        onAgain={() => {
          setReport(null);
          setSlots(emptySlots());
        }}
      />
    );
  }

  const profile = toProfile(boxer);
  const stats = radarStats(boxer);

  const selectedLog = boxerLogOn(dayLog, selectedDate, activeId);
  // Train2 is a second tutorial session on the frozen calendar day after train1.
  const trainedSelected =
    !freeTutorialTrain && trainedOn(dayLog, selectedDate, activeId);
  const inProgress = !freeTutorialTrain && trainedOn(dayLog, gameDate, activeId);
  const scheduled = scheduledOn(schedule, activeId, selectedDate);
  const forcedRest = isPreFightDay(selectedDate, fightDates);
  const injured = injuryBlocksTraining(boxer.injury, selectedDate);

  let blocked: string | null = null;
  if (offset === 0) {
    if (fightToday) blocked = "Hoy es día de pelea: no se entrena.";
  } else if (offset > 0) {
    if (tutorialCalendar) {
      blocked = "Podrás programar días futuros cuando termines el tutorial.";
    } else {
      blocked = trainingDateBlock(gameDate, selectedDate, fightDates);
    }
  }
  if (!blocked && offset >= 0 && injured && !trainedSelected) {
    blocked = `${boxer.name} está lesionado hasta el ${formatGameDate(boxer.injury!.untilDate)}.`;
  }
  const editable =
    offset >= 0 && !blocked && !forcedRest && !trainedSelected && !scheduled;

  const marks: Record<string, CalendarMark> = {};
  for (const d of calendarDays) {
    if (trainedOn(dayLog, d.date, activeId)) marks[d.date] = "trained";
    else if (scheduledOn(schedule, activeId, d.date)) marks[d.date] = "scheduled";
    else if (
      fightDates.includes(d.date) ||
      (d.date === gameDate && fightToday)
    ) {
      marks[d.date] = "fight";
    } else if (d.kind !== "past" && isPreFightDay(d.date, fightDates)) {
      marks[d.date] = "rest";
    }
  }

  const gapsByDate: Record<string, TrainingGapBoxer[]> = {};
  for (const d of calendarDays) {
    gapsByDate[d.date] = trainingGapsForDate({
      date: d.date,
      events,
      dayLog,
      trainingSchedule: schedule,
      roster,
      linkable: d.kind !== "past",
    });
  }

  function selectGapBoxer(gap: TrainingGapBoxer, date: string) {
    setBoxerId(gap.boxerId);
    setSelectedDate(date);
    setSaved(null);
    const next = new URLSearchParams(params);
    next.set("boxeador", gap.boxerId);
    next.set("dia", date);
    setParams(next, { replace: true });
  }

  const draft = slots.filter((x): x is TrainingSession => x !== null);
  const sessionsPlanned = draft.filter((x) => x.type !== "descanso").length;

  const fatigueBands: Record<string, string> = {};
  if (!tutorialCalendar) {
    for (const d of calendarDays) {
      if (d.kind === "past") continue;
      const projected = projectFatigue(boxer, { gameDate, date: d.date, dayLog, schedule });
      fatigueBands[d.date] = fatigueBand(projected.fatigue).id;
    }
  }
  const forecast =
    offset >= 0
      ? projectFatigue(boxer, { gameDate, date: selectedDate, dayLog, schedule })
      : null;
  const draftFatigue = forecast
    ? previewDayFatigue(
        forecast.fatigue,
        draft.map((x) => x.type),
        forecast.rested,
      )
    : null;
  const fatigueWarning =
    editable && forecast && draftFatigue
      ? fatigueWarningText(
          forecast.fatigue,
          draftFatigue.after,
          sessionsPlanned > 0
            ? Math.max(0, ...draftFatigue.injuryChances)
            : injuryChance(forecast.fatigue, "saco"),
        )
      : null;
  const sponsor = trainingSponsor(sponsorship, gymId, gameDate);
  const discount = sponsor
    ? { pct: sponsor.pct, label: sponsor.brandName }
    : null;
  const breakdown = planCostBreakdown([{ sessions: draft }], discount, freeSessions);
  const totalCost = breakdown.net;
  const budget = Math.max(0, cash);
  const overBudget = totalCost > budget;
  const pickedSlot = picker !== null ? slots[picker] : null;
  const pickedCost = pickedSlot ? sessionCost(pickedSlot, freeSessions) : 0;
  const availableForPicker =
    budget -
    totalCost +
    pickedCost -
    (discount ? discountAmount(pickedCost, discount.pct) : 0);
  const expiringOffers = openOffers(mailbox, gymId).filter(
    (m) => m.offer.expiresOn <= nextDate,
  );
  const expiring = {
    offers: expiringOffers.filter((m) => m.offer.kind === "nueva").length,
    renewals: expiringOffers.filter((m) => m.offer.kind === "renovacion")
      .length,
  };
  const dayTitle = `${dayChipLabel(offset, selectedDate).replace("Mañ.", "Mañana")} · ${formatGameDate(selectedDate)}`;

  function setSlot(slot: number, value: Slot) {
    if (!editable) return;
    setSlots((prev) => prev.map((x, j) => (j === slot ? value : x)));
  }

  function selectDay(date: string) {
    setSaved(null);
    setSelectedDate(date);
  }

  function showTutorialDayChange() {
    setDayChange({
      body: freeTutorialTrain
        ? tutorialConfig.copy.dayChangeFight3Body
        : tutorialConfig.copy.dayChangeBody,
      posterSrc: freeTutorialTrain
        ? "/images/posters/poster2.jpg"
        : "/images/posters/victory.jpg",
    });
  }

  function continueTutorial() {
    const next = runTutorialTraining(tutorialRemaining);
    if (!next.ok) {
      setError(next.reason);
      return;
    }
    setDayChange(null);
    navigate(
      isTutorialEvent(useManagerStore.getState().tutorial, next.nextEventId)
        ? `/evento/${next.nextEventId}`
        : `/evento/${next.nextEventId}`,
    );
  }

  function confirm() {
    setConfirming(false);
    if (!boxer || !editable || draft.length === 0) return;
    const forceMove = tutorialConfig.forceTrainMove;
    if (
      forceEsquiva &&
      !draft.some((s) => sessionTrainsMove(s, forceMove))
    ) {
      setError(
        `En este paso solo puedes entrenar ${targetLabel({ kind: "move", id: forceMove })}.`,
      );
      return;
    }
    if (offset > 0) {
      const res = scheduleTraining(boxer.id, selectedDate, draft);
      if (!res.ok) {
        setError(res.reason);
        return;
      }
      setError(null);
      setSlots(emptySlots());
      setSaved({ date: selectedDate, cost: res.entry.paid });
      return;
    }
    const sessions =
      forceEsquiva
        ? draft.filter((s) => sessionTrainsMove(s, forceMove))
        : draft;
    if (sessions.length === 0) return;
    const res = trainBoxer(boxer.id, [{ sessions }]);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    setError(null);
    if (tutorialMode) {
      showTutorialDayChange();
      return;
    }
    setReport({
      report: res.report,
      date: selectedDate,
      toDate: res.toDate,
      boxerName: boxer.name,
      weeklyReports: res.weeklyReports,
      departed: res.departed,
      food: res.food,
      scheduledDays: res.scheduledDays,
    });
  }

  function cancelScheduled() {
    const res = cancelScheduledTraining(activeId, selectedDate);
    if (!res.ok) setError(res.reason);
    else setError(null);
  }

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="training-page">
      <header>
        <h1 className="font-display text-2xl">Entrenamiento</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Elige un día y agrega hasta {slotsPerDay()} sesiones.
        </p>
      </header>

      {tutorialMode && (
        <aside
          className="rounded-md border border-amber-400/30 bg-amber-500/10 p-3 text-sm"
          data-testid="tutorial-training-hint"
        >
          {inProgress ? (
            <div data-testid="tutorial-trained-today" role="status">
              <p>{tutorialConfig.copy.trainingDoneContinue}</p>
              <Button
                className="mt-3 w-full"
                onClick={showTutorialDayChange}
                data-testid="tutorial-continue-after-train"
              >
                Seguir con el tutorial
              </Button>
            </div>
          ) : (
            <p>
              {freeTutorialTrain
                ? tutorialConfig.copy.trainingFreeExplain
                : tutorialConfig.copy.trainingExplain}
            </p>
          )}
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            {tutorialConfig.copy.nutritionLocked}
          </p>
          <Button
            variant="secondary"
            className="mt-3 !min-h-touch text-xs"
            onClick={() => {
              skipTutorial();
              navigate("/");
            }}
            data-testid="tutorial-skip-train"
          >
            Saltar tutorial
          </Button>
        </aside>
      )}

      {skillUnlockOpen && forceEsquiva && (
        <aside
          className="rounded-md border border-sky-400/30 bg-sky-500/10 p-3 text-sm"
          data-testid="tutorial-skill-unlock-popup"
          role="dialog"
        >
          <p>{tutorialConfig.copy.trainingSkillUnlockPopup}</p>
          <Button
            className="mt-3 w-full"
            onClick={() => setSkillUnlockOpen(false)}
            data-testid="tutorial-skill-unlock-ok"
          >
            Entendido
          </Button>
        </aside>
      )}

      <DayChangePopup
        open={Boolean(dayChange)}
        title={tutorialConfig.copy.dayChangeTitle}
        body={dayChange?.body ?? ""}
        posterSrc={dayChange?.posterSrc ?? "/images/posters/victory.jpg"}
        onContinue={() => {
          if (!dayChange) return;
          continueTutorial();
        }}
      />

      {tutorialMode && restCadenceTipOpen && (
        <aside
          className="rounded-md border border-sky-400/30 bg-sky-500/10 p-3 text-sm"
          data-testid="tutorial-rest-cadence-tip"
          role="status"
        >
          <p>{tutorialConfig.copy.restCadenceTip}</p>
        </aside>
      )}

      <div
        role="tablist"
        aria-label="Secciones de entrenamiento"
        className="grid grid-cols-2 gap-1 rounded-md bg-white/5 p-1"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            data-testid={`training-tab-${t.id}`}
            className={`touch-target rounded px-1 text-sm font-semibold transition ${
              tab === t.id
                ? "bg-brand text-white"
                : "text-white/70 hover:bg-white/10"
            }`}
            onClick={() => {
              if (tutorialMode && t.id === "nutricion") return;
              const next = new URLSearchParams(params);
              if (t.id === "plan") next.delete("tab");
              else next.set("tab", t.id);
              setParams(next, { replace: true });
            }}
            disabled={tutorialMode && t.id === "nutricion"}
            title={
              tutorialMode && t.id === "nutricion"
                ? tutorialConfig.copy.nutritionLocked
                : undefined
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "nutricion" ? (
        tutorialMode ? (
          <aside
            className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
            data-testid="tutorial-nutrition-locked"
          >
            {tutorialConfig.copy.nutritionLocked}
          </aside>
        ) : (
          <NutritionPage embedded />
        )
      ) : !boxerPicked ? (
        <div className="flex flex-col gap-2" data-testid="train-boxer-picker">
          <p className="text-sm text-[var(--color-muted)]">
            Elige el boxeador que vas a entrenar.
          </p>
          {roster.map((b) => (
            <button
              key={b.id}
              type="button"
              data-testid={`train-pick-${b.id}`}
              className="flex min-h-[72px] flex-col items-start rounded-md border border-white/15 bg-white/5 px-3 py-3 text-left"
              onClick={() => {
                setBoxerId(b.id);
                setBoxerPicked(true);
                const next = new URLSearchParams(params);
                next.set("boxeador", b.id);
                setParams(next, { replace: true });
              }}
            >
              <span className="font-display text-lg leading-tight">{b.name}</span>
              <span className="text-xs text-[var(--color-muted)]">
                {b.age} años · {weightClassLabel(b.weightClass)} · {bodyLine(b)}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-3 rounded-md border border-white/10 p-3">
            {roster.length > 1 && (
              <button
                type="button"
                className="self-start text-sm font-semibold text-brand-light underline"
                data-testid="train-change-boxer"
                onClick={() => {
                  setBoxerPicked(false);
                  const next = new URLSearchParams(params);
                  next.delete("boxeador");
                  setParams(next, { replace: true });
                }}
              >
                Cambiar boxeador
              </button>
            )}
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-display text-lg leading-tight">{boxer.name}</p>
                <p className="text-xs text-[var(--color-muted)]">
                  {boxer.age} años · {weightClassLabel(boxer.weightClass)}
                </p>
                <p className="text-xs text-[var(--color-muted)]" data-testid="train-body">
                  {bodyLine(boxer)}
                </p>
              </div>
              <p className="text-right text-xs" data-testid="train-stats">
                {(["fuerza", "agilidad", "vitalidad"] as const).map((k) => (
                  <span key={k} className="block">
                    {STAT_LABELS[k]} {formatLevel(boxer[k])}
                  </span>
                ))}
              </p>
            </div>
            <FatigueMeter fatigue={boxer.fatigue ?? 0} testId="train-fatigue" />
          </div>

          <div
            className="rounded-md border border-white/10 bg-white/5 p-3"
            data-testid="career-calendar"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  Fecha del juego
                </p>
                <p className="font-display text-xl" data-testid="game-date">
                  {formatGameDate(gameDate)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
                  Próxima pelea
                </p>
                {fight && maxDays !== null ? (
                  <p className="text-sm font-semibold" data-testid="days-to-fight">
                    En {maxDays} {maxDays === 1 ? "día" : "días"}
                    <span className="block text-xs font-normal text-[var(--color-muted)]">
                      {formatGameDate(fight.date)}
                      {rival ? ` · vs ${rival.name}` : ""}
                    </span>
                  </p>
                ) : (
                  <p className="text-sm text-[var(--color-muted)]">Sin pelea</p>
                )}
              </div>
            </div>
            {!tutorialMode && (
              <div className="mt-3">
                <TrainingCalendar
                  days={calendarDays}
                  selected={selectedDate}
                  marks={marks}
                  tutorial={tutorialCalendar}
                  fatigue={fatigueBands}
                  gapsByDate={gapsByDate}
                  onSelect={selectDay}
                  onGapSelect={selectGapBoxer}
                />
              </div>
            )}
          </div>

          <EconomyStrip
            cash={cash}
            popularity={boxer.popularity}
            popularityLabel={`Popularidad de ${boxer.name}`}
            testId="train-economy"
          />

          {fightToday && (
            <div
              className="rounded-md border border-brand/50 bg-brand/10 p-3 text-sm"
              data-testid="fight-today"
            >
              Hoy es día de pelea.{" "}
              <Link
                to={
                  isTutorialEvent(tutorial, fightToday.id)
                    ? `/evento/${fightToday.id}`
                    : `/evento/${fightToday.id}`
                }
                className="font-semibold text-brand-light underline"
              >
                Ver evento
              </Link>
            </div>
          )}

          <section
            className="rounded-md border border-white/10 bg-white/5 p-3"
            data-testid="train-day"
            data-date={selectedDate}
            aria-labelledby="train-day-title"
          >
            <h2 id="train-day-title" className="font-display text-lg">
              {dayTitle}
            </h2>

            {offset < 0 ? (
              <div data-testid="train-day-past" className="mt-2 text-sm">
                {selectedLog ? (
                  <p>{dayLogItemCopy(selectedLog).detail}</p>
                ) : (
                  <p className="text-[var(--color-muted)]">
                    Sin entrenamiento ese día.
                  </p>
                )}
                <p className="mt-2 text-xs text-[var(--color-muted)]">
                  Los días pasados solo se pueden ver.
                </p>
              </div>
            ) : blocked ? (
              <p
                className="mt-2 rounded-md bg-white/10 px-3 py-3 text-sm"
                data-testid={
                  tutorialCalendar && offset > 0
                    ? "train-day-tutorial-locked"
                    : "train-day-blocked"
                }
              >
                {blocked}
              </p>
            ) : trainedSelected ? (
              <div className="mt-2 flex flex-col gap-2 text-sm">
                {selectedLog && <p>{dayLogItemCopy(selectedLog).detail}</p>}
                {!tutorialMode && (
                  <p
                    className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3"
                    data-testid="training-in-progress"
                    role="status"
                  >
                    Hay entrenamiento en curso para hoy. No puedes agregar más
                    sesiones hasta avanzar el día.
                  </p>
                )}
              </div>
            ) : scheduled ? (
              <div className="mt-2 flex flex-col gap-2" data-testid="train-day-scheduled">
                <ul className="flex flex-col gap-1 text-sm">
                  {scheduled.sessions.map((x, i) => (
                    <li
                      key={i}
                      className="rounded-md border border-brand/60 bg-brand/15 px-3 py-2"
                    >
                      <span className="block text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                        Sesión {i + 1}
                      </span>
                      <span className="font-semibold">{sessionLabel(x)}</span>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-[var(--color-muted)]">
                  Se aplica cuando llegue ese día.
                </p>
                <Button
                  variant="secondary"
                  onClick={cancelScheduled}
                  data-testid="train-cancel-scheduled"
                >
                  {scheduled.paid > 0
                    ? `Quitar entrenamiento (se devuelven ${formatMoney(scheduled.paid)})`
                    : "Quitar entrenamiento"}
                </Button>
              </div>
            ) : forcedRest ? (
              <p
                className="mt-2 rounded-md bg-white/10 px-3 py-3 text-sm"
                data-testid="train-day-forced-rest"
              >
                Descanso obligatorio: víspera de la pelea.
              </p>
            ) : (
              <div className="mt-2 grid grid-cols-1 gap-2">
                {(forceEsquiva ? slots.slice(0, 1) : slots).map((slot, j) => (
                  <button
                    key={j}
                    type="button"
                    data-testid={`train-slot-${j + 1}`}
                    className={`flex min-h-[88px] items-center justify-between gap-2 rounded-md border px-4 py-4 text-left text-sm ${
                      slot
                        ? "border-brand/60 bg-brand/15"
                        : "border-dashed border-white/25 bg-black/20 text-[var(--color-muted)]"
                    }`}
                    onClick={() => setPicker(j)}
                  >
                    <span className="min-w-0">
                      <span className="block text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                        Sesión {j + 1}
                      </span>
                      <span className="block truncate font-semibold">
                        {slot
                          ? sessionLabel(slot)
                          : forceEsquiva
                            ? `Agregar ${targetLabel({ kind: "move", id: tutorialConfig.forceTrainMove })}`
                            : "Agregar entrenamiento"}
                      </span>
                    </span>
                    <span aria-hidden className="text-lg">
                      {slot ? "✎" : "+"}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {editable && forecast && draftFatigue && (
              <div
                className="mt-3 flex flex-col gap-1 rounded-md border border-white/10 bg-black/20 p-3 text-xs"
                data-testid="train-fatigue-forecast"
              >
                <p>
                  Fatiga al empezar el día:{" "}
                  <span className="font-semibold">
                    {Math.round(forecast.fatigue)} ({fatigueBand(forecast.fatigue).label})
                  </span>
                  {offset > 0 ? " (estimada)" : ""}
                </p>
                {sessionsPlanned > 0 && (
                  <p data-testid="train-fatigue-after">
                    Con estas sesiones: {Math.round(forecast.fatigue)} →{" "}
                    {Math.round(draftFatigue.after)} · rinde{" "}
                    {draftFatigue.mults
                      .filter((_, i) => draft[i]?.type !== "descanso")
                      .map(multText)
                      .join(" / ")}
                  </p>
                )}
                {forecast.rested && (
                  <p className="text-green-300" data-testid="train-rested">
                    Viene de descansar: la primera sesión rinde +
                    {Math.round((fatigueConfig.gain.restedBonus - 1) * 100)} %.
                  </p>
                )}
                {fatigueWarning && (
                  <p
                    className="rounded-md border border-orange-400/50 bg-orange-500/10 p-2"
                    data-testid="train-fatigue-warning"
                    role="status"
                  >
                    {fatigueWarning}
                  </p>
                )}
              </div>
            )}

            {saved && saved.date === selectedDate && (
              <div
                className="mt-3 rounded-md border border-green-400/40 bg-green-500/10 p-3 text-sm"
                data-testid="train-day-saved"
                role="status"
              >
                Entrenamiento programado para {formatGameDate(saved.date)}
                {saved.cost > 0 ? ` · pagaste ${formatMoney(saved.cost)}` : ""}.
                {canAddNextDay && (
                  <Button
                    className="mt-2 w-full"
                    onClick={addNextDay}
                    data-testid="train-add-next-day"
                  >
                    Agregar entrenamiento para el día siguiente
                  </Button>
                )}
              </div>
            )}
          </section>

          {error && (
            <p className="text-sm text-brand-light" role="alert">
              {error}
            </p>
          )}

          {editable && (
            <div className="rounded-md border border-white/10 bg-white/5 p-3">
              <p
                className={`mb-2 text-center text-xs ${overBudget ? "text-brand-light" : "text-[var(--color-muted)]"}`}
                data-testid="plan-cost"
              >
                {sessionsPlanned} {sessionsPlanned === 1 ? "sesión" : "sesiones"} ·{" "}
                {totalCost > 0
                  ? `Costo: ${formatMoney(totalCost)} · en caja quedan ${formatMoney(cash - totalCost)}`
                  : "Costo: gratis"}
                {breakdown.discount
                  ? ` · ${breakdown.discount.label} paga ${formatMoney(breakdown.discount.amount)}`
                  : ""}
              </p>
              <Button
                className="h-14 w-full !min-h-[56px] text-base"
                onClick={() => setConfirming(true)}
                disabled={overBudget || draft.length === 0}
                data-testid="confirm-training"
              >
                {tutorialMode
                  ? "Aplicar entrenamiento y seguir"
                  : offset === 0
                    ? "Entrenar hoy"
                    : `Programar ${formatGameDate(selectedDate)}`}
              </Button>
            </div>
          )}

          {!forceEsquiva && (
            <>
              <section
                aria-labelledby="train-radar-title"
                className="rounded-md border border-white/10 p-3"
                data-testid="train-stat-radar"
              >
                <h2 id="train-radar-title" className="font-display text-lg">
                  Stats de combate
                </h2>
                <p className="text-xs text-[var(--color-muted)]">
                  Mismo gráfico del perfil del boxeador.
                </p>
                <StatRadar stats={stats} max={RADAR_MAX} />
              </section>

              <BonusCard sources={bonusSources} />
            </>
          )}

          <SessionPicker
            open={picker !== null && editable}
            profile={profile}
            bonuses={bonusSources}
            title={
              picker !== null ? `${dayTitle} · sesión ${picker + 1}` : "Sesión"
            }
            current={picker !== null ? (slots[picker] ?? null) : null}
            available={availableForPicker}
            discount={discount}
            freeSessions={freeSessions}
            onlyMoveId={
              forceEsquiva ? tutorialConfig.forceTrainMove : null
            }
            onClose={() => setPicker(null)}
            onPick={(session) => {
              if (picker !== null) {
                if (
                  forceEsquiva &&
                  session &&
                  !sessionTrainsMove(session, tutorialConfig.forceTrainMove)
                ) {
                  setError(
                    `En este paso solo puedes entrenar ${targetLabel({
                      kind: "move",
                      id: tutorialConfig.forceTrainMove,
                    })}.`,
                  );
                  setPicker(null);
                  return;
                }
                setSlot(picker, session);
              }
              setPicker(null);
            }}
          />

          <TrainingConfirm
            open={confirming}
            boxerName={boxer.name}
            when={dayTitle}
            days={1}
            sessions={sessionsPlanned}
            breakdown={breakdown}
            cash={cash}
            expiring={expiring}
            fatigueWarning={fatigueWarning}
            onConfirm={confirm}
            onCancel={() => setConfirming(false)}
          />
        </>
      )}
    </section>
  );
}
