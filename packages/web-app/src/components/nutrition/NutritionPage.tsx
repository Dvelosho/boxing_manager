import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  canChangeClass,
  feasibleClassChanges,
  weightClassLabel,
  weightClassOfWeight,
} from "@boxing-manager/sim-core/body";
import {
  dayCalories,
  daysToReach,
  foodCostPerDay,
  getPlan,
  getQuality,
  nutritionConfig,
  nutritionistHireCost,
  nutritionistUnlocked,
  weightBounds,
  weightTrend,
} from "@boxing-manager/sim-core/nutrition";
import { discountAmount, daysBetween } from "@boxing-manager/sim-core/training";
import { foodSponsor } from "@boxing-manager/sim-core/sponsors";
import { classLimitText, formatKg } from "../../data/bodyLabels";
import { formatMoney } from "../../data/economyLabels";
import {
  formatKcal,
  nextWeighIn,
  planOptions,
  qualityOptions,
  signedKg,
  weighStatus,
  weighStatusText,
} from "../../data/nutritionLabels";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { formatGameDate } from "../../data/trainingLabels";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { WeightChart } from "./WeightChart";
import { EVENTS_PATH } from "../../data/navigation";

function Card({
  title,
  children,
  testId,
}: {
  title: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <section className="rounded-md border border-white/10 bg-white/5 p-3" data-testid={testId}>
      <h2 className="font-display text-lg">{title}</h2>
      <div className="mt-2 flex flex-col gap-2">{children}</div>
    </section>
  );
}

type NutritionPageProps = {
  /** When true, hide the standalone page title (used inside Entrenamiento tabs). */
  embedded?: boolean;
};

function Choice({
  selected,
  onClick,
  title,
  detail,
  testId,
}: {
  selected: boolean;
  onClick: () => void;
  title: string;
  detail: string;
  testId: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      data-testid={testId}
      className={`touch-target flex w-full flex-col items-start rounded-md border px-3 py-2 text-left text-sm transition ${
        selected ? "border-brand bg-brand/20" : "border-white/15 bg-black/20 hover:bg-white/10"
      }`}
    >
      <span className="font-semibold">{title}</span>
      <span className="text-xs text-[var(--color-muted)]">{detail}</span>
    </button>
  );
}

export function NutritionPage({ embedded = false }: NutritionPageProps) {
  const [params] = useSearchParams();
  const roster = useRoster();
  const events = useManagerStore((s) => s.events);
  const gameDate = useManagerStore((s) => s.gameDate);
  const cash = useManagerStore((s) => s.gymState.cash);
  const gymPopularity = useManagerStore((s) => s.gymState.popularity);
  const nutritionistUntil = useManagerStore((s) => s.gymState.nutritionistUntil);
  const sponsorship = useManagerStore((s) => s.sponsorship);
  const gymId = useManagerStore((s) => s.gymId());
  const setNutrition = useManagerStore((s) => s.setNutrition);
  const startClassChange = useManagerStore((s) => s.startClassChange);
  const cancelClassChange = useManagerStore((s) => s.cancelClassChange);
  const changeWeightClass = useManagerStore((s) => s.changeWeightClass);
  const hireNutritionist = useManagerStore((s) => s.hireNutritionist);
  const nutritionLocked = useManagerStore((s) => s.tutorial.nutritionLocked);

  const [boxerId, setBoxerId] = useState(params.get("boxeador") ?? roster[0]?.id ?? "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [changed, setChanged] = useState<{
    name: string;
    from: string;
    to: string;
    openEvents: number;
  } | null>(null);
  const [rankingConfirm, setRankingConfirm] = useState<{
    target: string;
    message: string;
  } | null>(null);
  const [hireDays, setHireDays] = useState(3);
  const boxer = roster.find((b) => b.id === boxerId) ?? roster[0];

  const event = boxer ? nextWeighIn(events, boxer.id, gameDate) : undefined;
  const trend = useMemo(() => {
    if (!boxer) return [];
    const until = event?.date ?? gameDate;
    const horizon = daysBetween(gameDate, until) > 0 ? until : gameDate;
    return weightTrend(boxer, horizon);
  }, [boxer, event, gameDate]);

  if (!boxer) {
    return (
      <section className="flex flex-col gap-4" data-testid="nutrition-empty">
        {!embedded && <h1 className="font-display text-2xl">Nutrición</h1>}
        <p className="text-sm text-[var(--color-muted)]">
          Primero crea un boxeador para planificar su comida.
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

  if (nutritionLocked) {
    return (
      <section className="flex flex-col gap-4" data-testid="nutrition-locked">
        {!embedded && <h1 className="font-display text-2xl">Nutrición</h1>}
        <aside className="rounded-md border border-amber-400/30 bg-amber-500/10 p-4 text-sm">
          {tutorialConfig.copy.nutritionLocked}
        </aside>
        <Link
          to={`/entrenamiento?boxeador=${boxer.id}&tutorial=1`}
          className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          Volver al entrenamiento del tutorial
        </Link>
      </section>
    );
  }

  const sponsor = foodSponsor(sponsorship, gymId, gameDate);
  const sponsorContract = sponsor
    ? sponsorship.contracts.find((c) => c.id === sponsor.contractId)
    : undefined;
  const status = event ? weighStatus(boxer, event, gameDate) : null;
  const body = { heightCm: boxer.heightCm, weightKg: boxer.weightKg, age: boxer.age };
  const { nutrition } = boxer;
  const plan = getPlan(nutrition.plan);
  const quality = getQuality(nutrition.quality);
  const rest = dayCalories(body, nutrition.plan, []);
  const trained = dayCalories(body, nutrition.plan, ["saco", "sparring"]);
  const costOf = (q: string) => {
    const gross = foodCostPerDay(q);
    return gross - (sponsor ? discountAmount(gross, sponsor.pct) : 0);
  };
  const dailyTotal = roster.reduce((n, b) => n + costOf(b.nutrition.quality), 0);
  const nutriActive =
    !!nutritionistUntil && nutritionistUntil > gameDate
      ? nutritionConfig.nutritionist.efficiencyMult
      : 1;
  const goalDays =
    nutrition.goalKg !== undefined
      ? daysToReach(body, nutrition, nutrition.goalKg, nutriActive)
      : null;
  const feasible = feasibleClassChanges({
    currentClass: boxer.weightClass,
    heightCm: boxer.heightCm,
    age: boxer.age,
    complexion: boxer.complexion,
  });
  const bounds = weightBounds(boxer.heightCm);
  const insideOther = weightClassOfWeight(boxer.weightKg);
  const unlocked = nutritionistUnlocked(gymPopularity);
  const nutriDaysLeft =
    nutritionistUntil && nutritionistUntil > gameDate
      ? daysBetween(gameDate, nutritionistUntil)
      : 0;

  function pick(patch: Parameters<typeof setNutrition>[1]) {
    const res = setNutrition(boxer!.id, patch);
    setMessage(res.ok ? null : { ok: false, text: res.reason });
  }

  function tryStartClass(target: string, confirmLeaveRanking = false) {
    const res = startClassChange(boxer!.id, target, { confirmLeaveRanking });
    if ("needsConfirm" in res && res.needsConfirm) {
      setRankingConfirm({ target, message: res.message });
      return;
    }
    setRankingConfirm(null);
    if (res.ok) {
      setMessage({
        ok: true,
        text: `Plan listo: meta ${formatKg(res.goalKg)}${
          res.days ? `, unos ${res.days} días sin entrenar` : ""
        }${res.leftRanking ? " · Saliste del ranking." : ""}.`,
      });
    } else {
      setMessage({
        ok: false,
        text: "reason" in res ? res.reason : res.message,
      });
    }
  }

  function classOption(option: (typeof feasible)[number]) {
    const { id: target, direction, goalKg } = option;
    const heading = nutrition.targetClass === target;
    const ready = canChangeClass(boxer!.weightKg, target);
    const previewDays = daysToReach(
      body,
      {
        plan: direction === "down" ? "bajar" : "subir",
        quality: nutrition.quality,
        goalKg,
        targetClass: target,
      },
      goalKg,
      nutriActive,
    );
    return (
      <div
        key={target}
        className="flex flex-col gap-2 rounded-md border border-white/10 bg-black/20 p-3"
        data-testid={`class-${direction}-${target}`}
      >
        <p className="text-sm font-semibold">
          {direction === "down" ? "Bajar a" : "Subir a"} {weightClassLabel(target)}
        </p>
        <p className="text-xs text-[var(--color-muted)]">
          {classLimitText(target)} · meta {formatKg(goalKg)}
          {previewDays !== null
            ? ` · unos ${previewDays} ${previewDays === 1 ? "día" : "días"}`
            : ""}
        </p>
        {heading && !ready && (
          <p className="text-xs" data-testid="class-progress">
            En camino: faltan {signedKg(Math.abs(boxer!.weightKg - goalKg)).replace(/^[+-]/, "")}
            {goalDays !== null && goalDays > 0 ? `, unos ${goalDays} días sin entrenar` : ""}.
          </p>
        )}
        {ready ? (
          <Button
            onClick={() => {
              const res = changeWeightClass(boxer!.id, target);
              if (res.ok) {
                setMessage(null);
                setChanged({
                  name: boxer!.name,
                  from: res.from,
                  to: res.to,
                  openEvents: res.openEvents,
                });
              } else setMessage({ ok: false, text: res.reason });
            }}
            data-testid={`class-confirm-${target}`}
          >
            Pasar a {weightClassLabel(target)}
          </Button>
        ) : heading ? (
          <Button
            variant="secondary"
            onClick={() => {
              cancelClassChange(boxer!.id);
              setMessage({
                ok: true,
                text: "Cancelaste el cambio: no llegarás al peso pedido.",
              });
            }}
            data-testid="class-cancel"
          >
            Cancelar cambio de categoría
          </Button>
        ) : (
          <Button
            variant="secondary"
            onClick={() => tryStartClass(target)}
            data-testid={`class-start-${target}`}
          >
            {direction === "down" ? "Empezar a bajar de peso" : "Empezar a subir de peso"}
          </Button>
        )}
      </div>
    );
  }

  return (
    <section
      className={`flex flex-col gap-4 ${embedded ? "pb-2" : "pb-8"}`}
      data-testid="nutrition-page"
    >
      <header>
        {!embedded && <h1 className="font-display text-2xl">Nutrición</h1>}
        <p className={`text-sm text-[var(--color-muted)] ${embedded ? "" : "mt-1"}`}>
          Lo que come tu boxeador mueve su peso día a día. La comida sale de la caja del gym.
        </p>
      </header>

      {roster.length > 1 && (
        <label className="flex flex-col gap-1.5 text-sm" htmlFor="nutrition-boxer">
          <span className="font-semibold">Boxeador</span>
          <select
            id="nutrition-boxer"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={boxer.id}
            onChange={(e) => {
              setBoxerId(e.target.value);
              setMessage(null);
              setChanged(null);
              setRankingConfirm(null);
            }}
          >
            {roster.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <Card title="Peso de hoy" testId="nutrition-weight">
        <div className="flex items-end justify-between gap-2">
          <div>
            <p className="font-display text-3xl leading-none" data-testid="nutrition-kg">
              {formatKg(boxer.weightKg)}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {boxer.name} · {weightClassLabel(boxer.weightClass)} · {boxer.heightCm} cm ·{" "}
              {boxer.age} años
            </p>
          </div>
          <p className="text-right text-xs text-[var(--color-muted)]">
            {plan.label}
            <br />
            comida {quality.label.toLowerCase()}
          </p>
        </div>
        {status ? (
          <div
            className={`rounded-md border p-3 text-sm ${
              status.makesWeight
                ? "border-green-400/40 bg-green-500/10"
                : "border-red-400/50 bg-red-500/10"
            }`}
            data-testid="nutrition-weigh-status"
          >
            <p className="font-semibold">
              {status.makesWeight ? "Das el peso" : "Todavía no das el peso"}
            </p>
            <p className="mt-0.5">{weighStatusText(status)}</p>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Pesaje el {formatGameDate(event!.date)}
              {status.daysLeft > 0
                ? `, en ${status.daysLeft} ${status.daysLeft === 1 ? "día" : "días"}`
                : ", hoy"}
              . Con tu plan actual y sin entrenar.
            </p>
          </div>
        ) : (
          <p className="text-xs text-[var(--color-muted)]" data-testid="nutrition-no-weigh">
            No tienes una pelea con límite de peso. Cuando crees una, aquí verás cuánto te falta.
          </p>
        )}
        <WeightChart
          points={trend}
          limitKg={status?.limitKg ?? null}
          goalKg={nutrition.goalKg ?? null}
        />
      </Card>

      <Card title="Plan diario" testId="nutrition-plan">
        <div className="grid grid-cols-1 gap-2">
          {planOptions().map((p) => (
            <Choice
              key={p.id}
              selected={nutrition.plan === p.id}
              onClick={() => pick({ plan: p.id })}
              title={p.label}
              detail={p.description}
              testId={`plan-${p.id}`}
            />
          ))}
        </div>
        <ul className="text-sm" data-testid="nutrition-kcal">
          <li className="flex justify-between gap-2">
            <span>Día de descanso</span>
            <span className="tabular-nums">
              come {formatKcal(rest.targetKcal)} · gasta {formatKcal(rest.maintenanceKcal)}
            </span>
          </li>
          <li className="flex justify-between gap-2">
            <span>Día con 2 sesiones</span>
            <span className="tabular-nums">
              come {formatKcal(trained.targetKcal)} · gasta {formatKcal(trained.maintenanceKcal)}
            </span>
          </li>
        </ul>
        <p className="text-xs text-[var(--color-muted)]">
          Calculado con su altura, peso, edad y el entrenamiento de cada día. Cuanto mejor la comida,
          más rápido sigue el plan.
        </p>
      </Card>

      <Card title="Calidad de la comida" testId="nutrition-quality">
        {sponsor && (
          <p
            className="rounded-md border border-green-400/40 bg-green-500/10 p-2 text-sm"
            data-testid="nutrition-sponsor"
          >
            {sponsor.brandName} te da {Math.round(sponsor.pct * 100)}% de descuento en la comida
            {sponsorContract
              ? ` mientras dure el contrato (hasta el ${formatGameDate(sponsorContract.expiresOn)})`
              : ""}
            .
          </p>
        )}
        <div className="grid grid-cols-1 gap-2">
          {qualityOptions().map((q) => (
            <Choice
              key={q.id}
              selected={nutrition.quality === q.id}
              onClick={() => pick({ quality: q.id })}
              title={`${q.label} · ${formatMoney(costOf(q.id))} por día`}
              detail={`${q.description}${
                sponsor ? ` (sin descuento ${formatMoney(q.cost)})` : ""
              }`}
              testId={`quality-${q.id}`}
            />
          ))}
        </div>
        <p className="text-sm" data-testid="nutrition-cost">
          Comida del gym por día: {formatMoney(dailyTotal)} ({roster.length}{" "}
          {roster.length === 1 ? "boxeador" : "boxeadores"}). Caja: {formatMoney(cash)}.
        </p>
        {cash < dailyTotal * 7 && (
          <p className="text-xs text-amber-200">
            La caja no alcanza para una semana de comida: la comida se cobra igual y puede dejar
            deuda.
          </p>
        )}
      </Card>

      <Card title="Nutricionista" testId="nutrition-nutritionist">
        {!unlocked ? (
          <p className="text-sm text-[var(--color-muted)]" data-testid="nutritionist-locked">
            Se desbloquea con fama {nutritionConfig.nutritionist.fameUnlock} del gym (tienes{" "}
            {Math.floor(gymPopularity)}). Contrátalo por día para acelerar subir o bajar de peso.
          </p>
        ) : (
          <>
            <p className="text-sm">
              Acelera el cambio de peso ×{nutritionConfig.nutritionist.efficiencyMult} mientras esté
              contratado.
              {nutriDaysLeft > 0
                ? ` Activo ${nutriDaysLeft} ${nutriDaysLeft === 1 ? "día" : "días"} más (hasta ${formatGameDate(nutritionistUntil!)}).`
                : " Ahora mismo no hay contrato activo."}
            </p>
            <label className="flex flex-col gap-1.5 text-sm" htmlFor="nutritionist-days">
              <span className="font-semibold">Días a contratar</span>
              <input
                id="nutritionist-days"
                type="number"
                min={1}
                max={nutritionConfig.nutritionist.maxHireDays}
                value={hireDays}
                onChange={(e) => setHireDays(Number(e.target.value))}
                className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
              />
            </label>
            <Button
              data-testid="hire-nutritionist"
              onClick={() => {
                const res = hireNutritionist(hireDays);
                setMessage(
                  res.ok
                    ? {
                        ok: true,
                        text: `Nutricionista contratado hasta ${formatGameDate(res.until)} (−${formatMoney(res.cost)}).`,
                      }
                    : { ok: false, text: res.reason },
                );
              }}
            >
              Contratar · {formatMoney(nutritionistHireCost(hireDays))}
            </Button>
          </>
        )}
      </Card>

      <Card title="Categoría de peso" testId="nutrition-class">
        <p className="text-sm">
          Hoy peleas en <strong>{weightClassLabel(boxer.weightClass)}</strong> (
          {classLimitText(boxer.weightClass)}). Rango saludable con su altura: {formatKg(bounds.minKg)}{" "}
          – {formatKg(bounds.maxKg)}.
          {insideOther !== boxer.weightClass &&
            ` Con ${formatKg(boxer.weightKg)} ya estás en ${weightClassLabel(insideOther)}.`}
        </p>
        {rankingConfirm && (
          <div
            className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm"
            data-testid="ranking-leave-confirm"
            role="alertdialog"
          >
            <p>{rankingConfirm.message}</p>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <Button
                data-testid="ranking-leave-yes"
                onClick={() => tryStartClass(rankingConfirm.target, true)}
              >
                Continuar
              </Button>
              <Button
                variant="secondary"
                data-testid="ranking-leave-no"
                onClick={() => setRankingConfirm(null)}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
        {changed && (
          <div
            className="rounded-md border border-green-400/40 bg-green-500/10 p-3 text-sm"
            data-testid="class-changed"
          >
            <p className="font-semibold">
              {changed.name} ahora pelea en {weightClassLabel(changed.to)}
            </p>
            <ul className="mt-1 list-disc pl-5 text-xs">
              <li>Su límite de pesaje pasa a {classLimitText(changed.to)}.</li>
              <li>Los rivales nuevos se buscan en {weightClassLabel(changed.to)}.</li>
              <li>Vuelve al plan de mantener el peso.</li>
              {changed.openEvents > 0 && (
                <li>
                  {changed.openEvents === 1
                    ? "Una pelea pendiente conserva"
                    : `${changed.openEvents} peleas pendientes conservan`}{" "}
                  el límite pactado.
                </li>
              )}
            </ul>
            <Link to={EVENTS_PATH} className="mt-2 inline-block text-brand-light underline">
              Buscar eventos en la nueva categoría
            </Link>
          </div>
        )}
        {feasible.map((f) => classOption(f))}
        {feasible.length === 0 && (
          <p className="text-sm text-[var(--color-muted)]">
            No hay categorías viables con su altura.
          </p>
        )}
      </Card>

      {message && (
        <p
          className={`rounded-md border p-3 text-sm ${
            message.ok
              ? "border-green-400/40 bg-green-500/10"
              : "border-red-400/50 bg-red-500/10"
          }`}
          role={message.ok ? "status" : "alert"}
          data-testid="nutrition-message"
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
