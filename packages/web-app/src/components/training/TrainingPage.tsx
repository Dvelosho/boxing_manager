import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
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
import { toProfile } from "../../data/boxerTraining";
import {
  formatGameDate,
  formatLevel,
  STAT_LABELS,
  targetLabel,
} from "../../data/trainingLabels";
import { formatMoney } from "../../data/economyLabels";
import { useManagerStore } from "../../stores/managerStore";
import { EconomyStrip } from "../economy/EconomyStrip";
import { bodyLine, weightClassLabel } from "../../data/bodyLabels";
import { Button } from "../common/Button";
import { BonusCard } from "./BonusCard";
import { SessionPicker } from "./SessionPicker";
import { TrainingConfirm } from "./TrainingConfirm";
import type { BoxerFood } from "../../data/boxerNutrition";
import { TrainingSummary } from "./TrainingSummary";

type Slot = TrainingSession | null;

const PRESET_HORIZONS = [7, 14, 30];

function emptyPlan(days: number): Slot[][] {
  return Array.from({ length: days }, () =>
    Array.from({ length: slotsPerDay() }, () => null),
  );
}

function sessionLabel(s: TrainingSession): string {
  const base = trainingConfig.sessions[s.type]?.label ?? s.type;
  return s.target ? `${base} · ${targetLabel(s.target)}` : base;
}

export function TrainingPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const roster = useManagerStore((s) => s.roster());
  const gameDate = useManagerStore((s) => s.gameDate);
  const events = useManagerStore((s) => s.events);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const nextEvent = useManagerStore((s) => s.nextEvent);
  const upcomingFightDates = useManagerStore((s) => s.upcomingFightDates);
  const trainBoxer = useManagerStore((s) => s.trainBoxer);
  const tutorial = useManagerStore((s) => s.tutorial);
  const runTutorialTraining = useManagerStore((s) => s.runTutorialTraining);
  const skipTutorial = useManagerStore((s) => s.skipTutorial);
  const cash = useManagerStore((s) => s.gymState.cash);
  const tutorialMode =
    params.get("tutorial") === "1" &&
    tutorial.status === "active" &&
    (tutorial.phase === "train1" || tutorial.phase === "train2");
  const sponsorship = useManagerStore((s) => s.sponsorship);
  const mailbox = useManagerStore((s) => s.mailbox);
  const gymId = useManagerStore((s) => s.gymId());
  const gymState = useManagerStore((s) => s.gymState);
  const bonusSources = useMemo(() => trainingBonusSources(gymState), [gymState]);

  const [boxerId, setBoxerId] = useState<string>(
    params.get("boxeador") ?? roster[0]?.id ?? "",
  );
  const boxer = getBoxer(boxerId) ?? roster[0];
  const activeId = boxer?.id ?? "";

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

  const defaultDays = maxDays !== null ? Math.min(maxDays, 14) : 7;
  const [horizon, setHorizon] = useState(defaultDays);
  const [plan, setPlan] = useState<Slot[][]>(() => emptyPlan(defaultDays));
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
  } | null>(null);

  const effectiveHorizon =
    maxDays !== null ? Math.min(horizon, maxDays) : horizon;

  useEffect(() => {
    setHorizon(defaultDays);
    setPlan(emptyPlan(defaultDays));
    setError(null);
  }, [activeId, defaultDays]);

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

  if (tutorialMode) {
    return (
      <section className="flex flex-col gap-4" data-testid="tutorial-training">
        <h1 className="font-display text-2xl">Entrenamiento (tutorial)</h1>
        <p className="text-sm text-[var(--color-muted)]">
          {formatGameDate(gameDate)} · {boxer.name}
        </p>
        <aside className="rounded-md border border-amber-400/30 bg-amber-500/10 p-4 text-sm">
          <p>{tutorialConfig.copy.trainingExplain}</p>
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            {tutorialConfig.copy.nutritionLocked}
          </p>
        </aside>
        {error && (
          <p className="text-sm text-brand-light" role="alert">
            {error}
          </p>
        )}
        <Button
          onClick={() => {
            const res = runTutorialTraining();
            if (!res.ok) {
              setError(res.reason);
              return;
            }
            navigate(`/evento/${res.nextEventId}/prep`);
          }}
          data-testid="tutorial-train-confirm"
        >
          Entrenar {tutorialConfig.daysBetweenFights} días y seguir
        </Button>
        <Button
          variant="secondary"
          onClick={() => {
            skipTutorial();
            navigate("/");
          }}
          data-testid="tutorial-skip-train"
        >
          Saltar tutorial
        </Button>
        <Link to="/nutricion" className="text-sm text-[var(--color-muted)] underline">
          Ver nutrición (bloqueada)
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
        fightEventId={fightToday?.id ?? null}
        onAgain={() => {
          setReport(null);
          setPlan(emptyPlan(defaultDays));
        }}
      />
    );
  }

  const profile = toProfile(boxer);
  const chips = [
    ...PRESET_HORIZONS.filter((d) => maxDays === null || d < maxDays),
    ...(maxDays !== null ? [maxDays] : []),
  ];

  function setHorizonDays(days: number) {
    setHorizon(days);
    setPlan((prev) => {
      const next = emptyPlan(days);
      for (let i = 0; i < Math.min(days, prev.length); i++) {
        next[i] = prev[i]!;
      }
      return next;
    });
  }

  function setSlot(day: number, slot: number, value: Slot) {
    setPlan((prev) =>
      prev.map((d, i) =>
        i === day ? d.map((s, j) => (j === slot ? value : s)) : d,
      ),
    );
  }

  function repeatDay(day: number) {
    setPlan((prev) =>
      prev.map((d, i) => {
        if (i <= day) return d;
        if (isPreFightDay(addDays(gameDate, i), fightDates)) return d;
        return prev[day]!.map((s) => (s ? { ...s } : null));
      }),
    );
  }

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
  const breakdown = planCostBreakdown(planDays, discount);
  const totalCost = breakdown.net;
  const budget = Math.max(0, cash);
  const overBudget = totalCost > budget;
  const pickedSlot = picker ? plan[picker.day]?.[picker.slot] : null;
  const pickedCost = pickedSlot ? sessionCost(pickedSlot) : 0;
  const availableForPicker =
    budget -
    totalCost +
    pickedCost -
    (discount ? discountAmount(pickedCost, discount.pct) : 0);
  const planEnd = addDays(gameDate, effectiveHorizon);
  const expiringOffers = openOffers(mailbox, gymId).filter(
    (m) => m.offer.expiresOn < planEnd,
  );
  const expiring = {
    offers: expiringOffers.filter((m) => m.offer.kind === "nueva").length,
    renewals: expiringOffers.filter((m) => m.offer.kind === "renovacion")
      .length,
  };

  function confirm() {
    setConfirming(false);
    if (!boxer || effectiveHorizon <= 0) return;
    const res = trainBoxer(boxer.id, planDays);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    setError(null);
    setReport({
      report: res.report,
      toDate: res.toDate,
      boxerName: boxer.name,
      weeklyReports: res.weeklyReports,
      departed: res.departed,
      food: res.food,
    });
  }

  const pickerDay = picker ? picker.day : null;

  return (
    <section className="flex flex-col gap-4 pb-36" data-testid="training-page">
      <header>
        <h1 className="font-display text-2xl">Entrenamiento</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Planifica la agenda: {slotsPerDay()} sesiones por día.
        </p>
      </header>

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

      <BonusCard sources={bonusSources} />

      {maxDays === 0 ? null : (
        <div className="flex flex-col gap-2" data-testid="horizon-picker">
          <p className="text-sm font-semibold">Días a planificar</p>
          <div className="flex flex-wrap gap-2">
            {chips.map((d) => (
              <Button
                key={d}
                variant={effectiveHorizon === d ? "primary" : "secondary"}
                className="!min-h-touch text-xs"
                onClick={() => setHorizonDays(d)}
              >
                {d === maxDays ? `Hasta la pelea (${d})` : `${d} días`}
              </Button>
            ))}
          </div>
        </div>
      )}

      {maxDays === 0 || effectiveHorizon === 0 ? (
        <p className="text-sm text-[var(--color-muted)]">
          No hay días por planificar: hoy es la pelea.
        </p>
      ) : (
        <ol className="flex flex-col gap-3" data-testid="agenda">
          {plan.slice(0, effectiveHorizon).map((day, i) => {
            const date = addDays(gameDate, i);
            const forced = preFlags[i]!;
            return (
              <li
                key={date}
                className="rounded-md border border-white/10 bg-white/5 p-3"
                data-testid={`day-${i + 1}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-display text-base">
                    Día {i + 1}
                    <span className="ml-2 text-sm font-body text-[var(--color-muted)]">
                      {formatGameDate(date)}
                    </span>
                  </p>
                  {!forced && i < effectiveHorizon - 1 && (
                    <button
                      type="button"
                      className="min-h-touch px-2 text-xs text-brand-light underline"
                      onClick={() => repeatDay(i)}
                    >
                      Repetir en los siguientes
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
                        className={`flex min-h-[52px] items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${
                          slot
                            ? "border-brand/60 bg-brand/15"
                            : "border-dashed border-white/25 bg-black/20 text-[var(--color-muted)]"
                        }`}
                        onClick={() => setPicker({ day: i, slot: j })}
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

      {effectiveHorizon > 0 && (
        <div className="fixed bottom-nav left-0 right-0 z-30 border-t border-white/10 bg-[var(--color-surface)] p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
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
            Guardar entrenamiento · {effectiveHorizon}{" "}
            {effectiveHorizon === 1 ? "día" : "días"}
          </Button>
        </div>
      )}

      <SessionPicker
        open={picker !== null}
        profile={profile}
        bonuses={bonusSources}
        title={
          picker && pickerDay !== null
            ? `Día ${picker.day + 1} · sesión ${picker.slot + 1}`
            : "Sesión"
        }
        current={picker ? (plan[picker.day]?.[picker.slot] ?? null) : null}
        available={availableForPicker}
        discount={discount}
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
    </section>
  );
}
