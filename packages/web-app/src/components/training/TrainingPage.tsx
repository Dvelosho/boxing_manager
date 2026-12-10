import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  remainingBasicMoves,
  tutorialConfig,
  tutorialTrainingPending,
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
import { toProfile } from "../../data/boxerTraining";
import {
  formatGameDate,
  formatLevel,
  STAT_LABELS,
  targetLabel,
} from "../../data/trainingLabels";
import { formatMoney } from "../../data/economyLabels";
import { radarStats, RADAR_MAX } from "../../data/boxerStats";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { EconomyStrip } from "../economy/EconomyStrip";
import { bodyLine, weightClassLabel } from "../../data/bodyLabels";
import { Button } from "../common/Button";
import { StatRadar } from "../boxers/StatRadar";
import { NutritionPage } from "../nutrition/NutritionPage";
import { BonusCard } from "./BonusCard";
import { SessionPicker } from "./SessionPicker";
import { TrainingConfirm } from "./TrainingConfirm";
import type { BoxerFood } from "../../data/boxerNutrition";
import { TrainingSummary } from "./TrainingSummary";
import {
  parseTrainingSection,
  TrainingSectionBody,
  TrainingSectionNav,
  type TrainingSectionId,
} from "./TrainingSections";

type Slot = TrainingSession | null;

const PLAN_DAYS = 2;

const TABS = [
  { id: "plan", label: "Plan" },
  { id: "nutricion", label: "Nutrición" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function emptyPlan(days: number): Slot[][] {
  return Array.from({ length: days }, () =>
    Array.from({ length: slotsPerDay() }, () => null),
  );
}

function sessionLabel(s: TrainingSession): string {
  const base = trainingConfig.sessions[s.type]?.label ?? s.type;
  return s.target ? `${base} · ${targetLabel(s.target)}` : base;
}

function trainedToday(
  dayLog: { date: string; training: { boxerId: string }[] }[],
  gameDate: string,
  boxerId: string,
): boolean {
  const entry = dayLog.find((d) => d.date === gameDate);
  return !!entry?.training.some((t) => t.boxerId === boxerId);
}

export function TrainingPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const roster = useRoster();
  const gameDate = useManagerStore((s) => s.gameDate);
  const dayLog = useManagerStore((s) => s.dayLog);
  const events = useManagerStore((s) => s.events);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const nextEvent = useManagerStore((s) => s.nextEvent);
  const upcomingFightDates = useManagerStore((s) => s.upcomingFightDates);
  const trainBoxer = useManagerStore((s) => s.trainBoxer);
  const tutorial = useManagerStore((s) => s.tutorial);
  const runTutorialTraining = useManagerStore((s) => s.runTutorialTraining);
  const skipTutorial = useManagerStore((s) => s.skipTutorial);
  const cash = useManagerStore((s) => s.gymState.cash);
  const tutorialTraining = tutorialTrainingPending(tutorial);
  const tutorialRemaining = remainingBasicMoves(tutorial.chosenMoves);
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
  const trainSection: TrainingSectionId = parseTrainingSection(
    params.get("seccion"),
  );

  function setTrainSection(next: TrainingSectionId) {
    const nextParams = new URLSearchParams(params);
    if (next === "stats") nextParams.delete("seccion");
    else nextParams.set("seccion", next);
    setParams(nextParams, { replace: true });
  }

  const [boxerId, setBoxerId] = useState<string>(
    params.get("boxeador") ??
      (tutorialTraining ? tutorial.boxerId : null) ??
      roster[0]?.id ??
      "",
  );
  const boxer = getBoxer(boxerId) ?? roster[0];
  const activeId = boxer?.id ?? "";
  const inProgress = activeId
    ? trainedToday(dayLog, gameDate, activeId)
    : false;
  const tutorialMode =
    tutorialTraining && (!tutorial.boxerId || tutorial.boxerId === activeId);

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

  const horizon =
    maxDays !== null ? Math.min(PLAN_DAYS, Math.max(0, maxDays)) : PLAN_DAYS;
  const [plan, setPlan] = useState<Slot[][]>(() => emptyPlan(horizon || PLAN_DAYS));
  const [picker, setPicker] = useState<{ day: number; slot: number } | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [report, setReport] = useState<{
    report: TrainingRunReport;
    toDate: string;
    boxerName: string;
    weeklyReports: WeeklyReport[];
    departed: string[];
    food: BoxerFood[];
    scheduledDays: number;
  } | null>(null);

  useEffect(() => {
    setPlan(emptyPlan(horizon || PLAN_DAYS));
    setError(null);
  }, [activeId, horizon]);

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
        onAgain={() => {
          setReport(null);
          setPlan(emptyPlan(horizon || PLAN_DAYS));
        }}
      />
    );
  }

  const profile = toProfile(boxer);
  const stats = radarStats(boxer);

  function setSlot(day: number, slot: number, value: Slot) {
    if (inProgress) return;
    setPlan((prev) =>
      prev.map((d, i) =>
        i === day ? d.map((s, j) => (j === slot ? value : s)) : d,
      ),
    );
  }

  function repeatDay(day: number) {
    if (inProgress) return;
    setPlan((prev) =>
      prev.map((d, i) => {
        if (i <= day) return d;
        if (isPreFightDay(addDays(gameDate, i), fightDates)) return d;
        return prev[day]!.map((s) => (s ? { ...s } : null));
      }),
    );
  }

  const effectiveHorizon = horizon;
  const preFlags = Array.from({ length: effectiveHorizon }, (_, i) =>
    isPreFightDay(addDays(gameDate, i), fightDates),
  );
  const sessionsPlanned = plan
    .slice(0, effectiveHorizon)
    .reduce(
      (n, d, i) =>
        n +
        (preFlags[i]
          ? 0
          : d.filter((s) => s && s.type !== "descanso").length),
      0,
    );

  const planDays = plan.slice(0, effectiveHorizon).map((d, i) => ({
    sessions: preFlags[i]
      ? [{ type: "descanso" as const }]
      : d.filter((s): s is TrainingSession => s !== null),
  }));
  const sponsor = trainingSponsor(sponsorship, gymId, gameDate);
  const discount = sponsor
    ? { pct: sponsor.pct, label: sponsor.brandName }
    : null;
  const breakdown = planCostBreakdown(planDays, discount, freeSessions);
  const totalCost = breakdown.net;
  const budget = Math.max(0, cash);
  const overBudget = totalCost > budget;
  const pickedSlot = picker ? plan[picker.day]?.[picker.slot] : null;
  const pickedCost = pickedSlot ? sessionCost(pickedSlot, freeSessions) : 0;
  const availableForPicker =
    budget -
    totalCost +
    pickedCost -
    (discount ? discountAmount(pickedCost, discount.pct) : 0);
  const planEnd = addDays(gameDate, effectiveHorizon);
  const expiringOffers = openOffers(mailbox, gymId).filter(
    (m) => m.offer.expiresOn <= planEnd,
  );
  const expiring = {
    offers: expiringOffers.filter((m) => m.offer.kind === "nueva").length,
    renewals: expiringOffers.filter((m) => m.offer.kind === "renovacion")
      .length,
  };

  function continueTutorial() {
    const next = runTutorialTraining(tutorialRemaining);
    if (!next.ok) {
      setError(next.reason);
      return;
    }
    navigate(`/evento/${next.nextEventId}/prep`);
  }

  function confirm() {
    setConfirming(false);
    if (!boxer || effectiveHorizon <= 0 || inProgress) return;
    const res = trainBoxer(boxer.id, planDays);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    setError(null);
    if (tutorialMode) {
      continueTutorial();
      return;
    }
    setReport({
      report: res.report,
      toDate: res.toDate,
      boxerName: boxer.name,
      weeklyReports: res.weeklyReports,
      departed: res.departed,
      food: res.food,
      scheduledDays: res.scheduledDays,
    });
  }

  const pickerDay = picker ? picker.day : null;

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="training-page">
      <header>
        <h1 className="font-display text-2xl">Entrenamiento</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Plan de hoy y mañana · {slotsPerDay()} sesiones por día.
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
                onClick={continueTutorial}
                data-testid="tutorial-continue-after-train"
              >
                Seguir con el tutorial
              </Button>
            </div>
          ) : (
            <p>{tutorialConfig.copy.trainingExplain}</p>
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
      ) : (
        <>
          <TrainingSectionNav
            section={trainSection}
            onSectionChange={setTrainSection}
          />

          <TrainingSectionBody
            section={trainSection}
            profile={profile}
            onSectionChange={setTrainSection}
          />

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
                to={`/evento/${fightToday.id}/prep`}
                className="font-semibold text-brand-light underline"
              >
                Ir a la preparación
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-md border border-white/10 p-3">
            {roster.length > 1 && (
              <label className="flex flex-col gap-1.5 text-sm" htmlFor="train-boxer">
                <span className="font-semibold">Boxeador</span>
                <select
                  id="train-boxer"
                  className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
                  value={activeId}
                  onChange={(e) => setBoxerId(e.target.value)}
                >
                  {roster.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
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
          </div>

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

          {inProgress && !tutorialMode && (
            <div
              className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm"
              data-testid="training-in-progress"
              role="status"
            >
              Hay entrenamiento en curso para hoy. No puedes agregar más sesiones
              hasta avanzar el día.
            </div>
          )}

          {effectiveHorizon === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">
              No hay días por planificar: hoy es la pelea.
            </p>
          ) : (
            <ol className="flex flex-col gap-3" data-testid="agenda">
              {plan.slice(0, effectiveHorizon).map((day, i) => {
                const date = addDays(gameDate, i);
                const forced = preFlags[i]!;
                const dayLabel = i === 0 ? "Hoy" : "Mañana";
                return (
                  <li
                    key={date}
                    className="rounded-md border border-white/10 bg-white/5 p-3"
                    data-testid={`day-${i + 1}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display text-base">
                        {dayLabel}
                        <span className="ml-2 text-sm font-body text-[var(--color-muted)]">
                          {formatGameDate(date)}
                        </span>
                      </p>
                      {!forced && !inProgress && i < effectiveHorizon - 1 && (
                        <button
                          type="button"
                          className="min-h-touch px-2 text-xs text-brand-light underline"
                          onClick={() => repeatDay(i)}
                        >
                          Repetir mañana
                        </button>
                      )}
                    </div>
                    {forced ? (
                      <p
                        className="mt-2 rounded-md bg-white/10 px-3 py-3 text-sm"
                        data-testid={`day-${i + 1}-forced-rest`}
                      >
                        Descanso obligatorio: víspera de la pelea.
                      </p>
                    ) : (
                      <div className="mt-2 grid grid-cols-1 gap-2">
                        {day.map((slot, j) => (
                          <button
                            key={j}
                            type="button"
                            data-testid={`day-${i + 1}-slot-${j + 1}`}
                            disabled={inProgress}
                            className={`flex min-h-[52px] items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm disabled:opacity-60 ${
                              slot
                                ? "border-brand/60 bg-brand/15"
                                : "border-dashed border-white/25 bg-black/20 text-[var(--color-muted)]"
                            }`}
                            onClick={() => {
                              if (!inProgress) setPicker({ day: i, slot: j });
                            }}
                          >
                            <span className="min-w-0">
                              <span className="block text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                                Sesión {j + 1}
                              </span>
                              <span className="block truncate font-semibold">
                                {slot ? sessionLabel(slot) : "Elegir sesión"}
                              </span>
                            </span>
                            <span aria-hidden className="text-lg">
                              {slot ? "✎" : "+"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}

          {error && (
            <p className="text-sm text-brand-light" role="alert">
              {error}
            </p>
          )}

          {effectiveHorizon > 0 && !inProgress && (
            <div className="rounded-md border border-white/10 bg-white/5 p-3">
              <p className="mb-2 text-center text-xs text-[var(--color-muted)]">
                {sessionsPlanned} sesiones planificadas · los días vacíos cuentan
                como descanso
              </p>
              <p
                className={`mb-2 text-center text-xs ${overBudget ? "text-brand-light" : "text-[var(--color-muted)]"}`}
                data-testid="plan-cost"
              >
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
                disabled={overBudget}
                data-testid="confirm-training"
              >
                {tutorialMode
                  ? "Aplicar entrenamiento y seguir"
                  : `Aplicar plan · ${effectiveHorizon} ${
                      effectiveHorizon === 1 ? "día" : "días"
                    }`}
              </Button>
            </div>
          )}

          <SessionPicker
            open={picker !== null && !inProgress}
            profile={profile}
            bonuses={bonusSources}
            title={
              picker && pickerDay !== null
                ? `${picker.day === 0 ? "Hoy" : "Mañana"} · sesión ${picker.slot + 1}`
                : "Sesión"
            }
            current={picker ? (plan[picker.day]?.[picker.slot] ?? null) : null}
            available={availableForPicker}
            discount={discount}
            freeSessions={freeSessions}
            onClose={() => setPicker(null)}
            onPick={(session) => {
              if (picker) setSlot(picker.day, picker.slot, session);
              setPicker(null);
            }}
          />

          <TrainingConfirm
            open={confirming}
            boxerName={boxer.name}
            days={effectiveHorizon}
            sessions={sessionsPlanned}
            breakdown={breakdown}
            cash={cash}
            expiring={expiring}
            onConfirm={confirm}
            onCancel={() => setConfirming(false)}
          />
        </>
      )}
    </section>
  );
}
