import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { weightClassLabel } from "@boxing-manager/sim-core/body";
import {
  dayCalories,
  foodCostPerDay,
  getPlan,
  getQuality,
  nutritionConfig,
  nutritionistHireCost,
  nutritionistUnlocked,
  type NutritionScope,
  weightTrend,
} from "@boxing-manager/sim-core/nutrition";
import { discountAmount, daysBetween } from "@boxing-manager/sim-core/training";
import { foodSponsor } from "@boxing-manager/sim-core/sponsors";
import { formatKg } from "../../data/bodyLabels";
import { formatMoney } from "../../data/economyLabels";
import {
  formatKcal,
  nextWeighIn,
  planOptions,
  qualityOptions,
  weighStatus,
  weighStatusText,
} from "../../data/nutritionLabels";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { formatGameDate } from "../../data/trainingLabels";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { WeightChart } from "./WeightChart";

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

const SCOPE_OPTIONS: {
  id: NutritionScope;
  label: string;
  detail: string;
}[] = [
  {
    id: "hoy",
    label: "Solo hoy",
    detail: "El plan rige solo el día de juego actual; mañana vuelve a mantener peso.",
  },
  {
    id: "hasta_pelea",
    label: "Hasta la próxima pelea",
    detail: "Se mantiene hasta el día de la próxima pelea con pesaje (o pelea agendada).",
  },
  {
    id: "siempre",
    label: "Siempre",
    detail: "Queda activo hasta que lo cambies y lo vuelvas a guardar.",
  },
];

function scopeLabel(scope: NutritionScope | undefined): string {
  if (!scope || scope === "siempre") return "Siempre";
  return SCOPE_OPTIONS.find((o) => o.id === scope)?.label ?? "Siempre";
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
  const hireNutritionist = useManagerStore((s) => s.hireNutritionist);
  const nutritionLocked = useManagerStore((s) => s.tutorial.nutritionLocked);

  const [boxerId, setBoxerId] = useState(params.get("boxeador") ?? roster[0]?.id ?? "");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [hireDays, setHireDays] = useState(3);
  const [draftPlan, setDraftPlan] = useState<string | null>(null);
  const [draftQuality, setDraftQuality] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [scopePick, setScopePick] = useState<NutritionScope>("siempre");
  const boxer = roster.find((b) => b.id === boxerId) ?? roster[0];

  useEffect(() => {
    setDraftPlan(null);
    setDraftQuality(null);
    setSaving(false);
    setScopePick("siempre");
    setMessage(null);
  }, [boxer?.id]);

  const event = boxer ? nextWeighIn(events, boxer.id, gameDate) : undefined;
  const nextFight = boxer
    ? events
        .filter(
          (e) =>
            e.boxerId === boxer.id &&
            (e.status === "scheduled" || e.status === "prep" || e.status === "fight") &&
            e.date >= gameDate,
        )
        .sort((a, b) => a.date.localeCompare(b.date))[0]
    : undefined;
  const trend = useMemo(() => {
    if (!boxer) return [];
    const until = event?.date ?? gameDate;
    const horizon = daysBetween(gameDate, until) > 0 ? until : gameDate;
    const preview = {
      ...boxer,
      nutrition: {
        ...boxer.nutrition,
        plan: draftPlan ?? boxer.nutrition.plan,
        quality: draftQuality ?? boxer.nutrition.quality,
      },
    };
    return weightTrend(preview, horizon);
  }, [boxer, event, gameDate, draftPlan, draftQuality]);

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
  const planId = draftPlan ?? nutrition.plan;
  const qualityId = draftQuality ?? nutrition.quality;
  const rest = dayCalories(body, planId, []);
  const trained = dayCalories(body, planId, ["saco", "sparring"]);
  const costOf = (q: string) => {
    const gross = foodCostPerDay(q);
    return gross - (sponsor ? discountAmount(gross, sponsor.pct) : 0);
  };
  const dailyTotal = roster.reduce(
    (n, b) => n + costOf(b.id === boxer.id ? qualityId : b.nutrition.quality),
    0,
  );
  const unlocked = nutritionistUnlocked(gymPopularity);
  const nutriDaysLeft =
    nutritionistUntil && nutritionistUntil > gameDate
      ? daysBetween(gameDate, nutritionistUntil)
      : 0;
  const dirty = planId !== nutrition.plan || qualityId !== nutrition.quality;

  function saveWithScope(scope: NutritionScope) {
    const scopeEndsOn =
      scope === "hoy"
        ? gameDate
        : scope === "hasta_pelea"
          ? (nextFight?.date ?? event?.date)
          : undefined;
    if (scope === "hasta_pelea" && !scopeEndsOn) {
      setMessage({
        ok: false,
        text: "No hay una pelea agendada: elige Solo hoy o Siempre, o agenda una pelea primero.",
      });
      return;
    }
    const res = setNutrition(boxer!.id, {
      plan: planId,
      quality: qualityId,
      scope,
      ...(scopeEndsOn ? { scopeEndsOn } : {}),
    });
    if (res.ok) {
      setDraftPlan(null);
      setDraftQuality(null);
      setSaving(false);
      setMessage({
        ok: true,
        text: `Plan guardado (${scopeLabel(scope)}${
          scopeEndsOn ? ` · hasta ${formatGameDate(scopeEndsOn)}` : ""
        }).`,
      });
    } else {
      setMessage({ ok: false, text: res.reason });
    }
  }

  return (
    <section
      className={`flex flex-col gap-4 ${embedded ? "pb-2" : "pb-8"}`}
      data-testid="nutrition-page"
    >
      <header>
        {!embedded && <h1 className="font-display text-2xl">Nutrición</h1>}
        <p className={`text-sm text-[var(--color-muted)] ${embedded ? "" : "mt-1"}`}>
          Lo que come tu boxeador mueve su peso día a día. La comida sale de la caja del gym. Elige el
          plan y pulsa Guardar para dejarlo activo.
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
            {getPlan(nutrition.plan).label}
            <br />
            comida {getQuality(nutrition.quality).label.toLowerCase()}
            <br />
            <span data-testid="nutrition-scope-active">{scopeLabel(nutrition.scope)}</span>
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
        {dirty ? (
          <p
            className="text-xs text-[var(--color-muted)]"
            data-testid="nutrition-preview-note"
          >
            Vista previa del plan sin guardar. La línea de peso ya muestra cómo
            cambiaría.
          </p>
        ) : null}
      </Card>

      <Card title="Plan diario" testId="nutrition-plan">
        <div className="grid grid-cols-1 gap-2">
          {planOptions().map((p) => (
            <Choice
              key={p.id}
              selected={planId === p.id}
              onClick={() => setDraftPlan(p.id)}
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
              selected={qualityId === q.id}
              onClick={() => setDraftQuality(q.id)}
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

      <Card title="Guardar plan" testId="nutrition-save">
        {!saving ? (
          <>
            <p className="text-sm text-[var(--color-muted)]">
              {dirty
                ? "Hay cambios sin guardar. Elige Guardar y el alcance del plan."
                : "Puedes volver a guardar para cambiar el alcance del plan activo."}
            </p>
            <Button
              className="w-full"
              data-testid="nutrition-save-btn"
              onClick={() => {
                setSaving(true);
                setScopePick(nutrition.scope ?? "siempre");
                setMessage(null);
              }}
            >
              Guardar
            </Button>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold">¿Hasta cuándo aplica este plan?</p>
            <div className="grid grid-cols-1 gap-2" data-testid="nutrition-scope-options">
              {SCOPE_OPTIONS.map((o) => (
                <Choice
                  key={o.id}
                  selected={scopePick === o.id}
                  onClick={() => setScopePick(o.id)}
                  title={o.label}
                  detail={o.detail}
                  testId={`scope-${o.id}`}
                />
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                className="w-full"
                data-testid="nutrition-save-confirm"
                onClick={() => saveWithScope(scopePick)}
              >
                Confirmar · {SCOPE_OPTIONS.find((o) => o.id === scopePick)?.label}
              </Button>
              <Button
                variant="secondary"
                className="w-full"
                data-testid="nutrition-save-cancel"
                onClick={() => setSaving(false)}
              >
                Cancelar
              </Button>
            </div>
          </>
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
