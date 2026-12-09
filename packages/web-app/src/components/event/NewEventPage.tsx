import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  MATCH_EVENT_ROUNDS,
  type MatchEventType,
} from "@boxing-manager/sim-core/types";
import {
  fightPrize,
  fighterRating,
  getSpecialEvent,
  listSpecialEvents,
  specialEventBlock,
} from "@boxing-manager/sim-core/career";
import { weightOnDay } from "@boxing-manager/sim-core/body";
import { rivalsConfig } from "@boxing-manager/sim-core/rivals";
import {
  resolveWeighIn,
  weightLimitFor,
} from "@boxing-manager/sim-core/weighIn";
import { assessEventWeight } from "@boxing-manager/sim-core/eventWeight";
import { daysBetween } from "@boxing-manager/sim-core/training";
import {
  classLimitText,
  difficultyLabel,
  difficultyOptions,
  weighInText,
  weighRuleLabel,
  weightClassLabel,
  weightClassOptions,
} from "../../data/bodyLabels";
import { formatMoney } from "../../data/economyLabels";
import { DEFAULT_FIGHT_TIME } from "../../data/fightClock";
import type { ManagerBoxer } from "../../data/types";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

function estimatePrize(
  boxer: ManagerBoxer | undefined,
  rival: ManagerBoxer | undefined,
  eventType: MatchEventType,
  specialEventId: string,
) {
  if (!boxer || !rival) return null;
  const common = {
    method: "decision" as const,
    eventType,
    ...(specialEventId ? { specialEventId } : {}),
    popularity: boxer.popularity,
    rivalRating: fighterRating({
      baseStats: {
        fuerza: rival.fuerza,
        agilidad: rival.agilidad,
        vitalidad: rival.vitalidad,
      },
      skills: rival.skills,
    }),
  };
  return {
    win: fightPrize({ ...common, outcome: "win" }),
    loss: fightPrize({ ...common, outcome: "loss" }),
  };
}

export function NewEventPage() {
  const roster = useRoster();
  const rivals = useRivals();
  const createEvent = useManagerStore((s) => s.createEvent);
  const setNutrition = useManagerStore((s) => s.setNutrition);
  const rankingEntryBlock = useManagerStore((s) => s.rankingEntryBlock);
  const navigate = useNavigate();

  const gameDate = useManagerStore((s) => s.gameDate);
  const gameTime = useManagerStore((s) => s.gameTime);
  const [date, setDate] = useState(gameDate);
  const [time, setTime] = useState(gameTime || DEFAULT_FIGHT_TIME);
  const [eventType, setEventType] = useState<MatchEventType>("friendly");
  const [rounds, setRounds] = useState(MATCH_EVENT_ROUNDS.friendly);
  const [boxerId, setBoxerId] = useState(roster[0]?.id ?? "");
  const [rivalId, setRivalId] = useState(rivals[0]?.id ?? "");
  const [specialId, setSpecialId] = useState("");
  const [limitClass, setLimitClass] = useState("");
  const [randomClass, setRandomClass] = useState("");
  const [randomDifficulty, setRandomDifficulty] = useState(
    rivalsConfig.difficulties[0]!.id,
  );
  const generateRivals = useManagerStore((s) => s.generateRivals);
  const [error, setError] = useState<string | null>(null);

  const selectedBoxer = roster.find((b) => b.id === boxerId);
  const special = specialId ? getSpecialEvent(specialId) : undefined;
  const weightLimit = weightLimitFor({
    eventType: special?.eventType ?? eventType,
    ...(special ? { specialEventId: special.id } : {}),
    ...(limitClass ? { weightClass: limitClass } : {}),
  });
  const weighPreview =
    weightLimit && selectedBoxer
      ? resolveWeighIn(weightLimit, weightOnDay(selectedBoxer, date))
      : null;
  const weightGate =
    weightLimit && selectedBoxer
      ? assessEventWeight({
          body: {
            heightCm: selectedBoxer.heightCm,
            weightKg: selectedBoxer.weightKg,
            age: selectedBoxer.age,
            weightClass: selectedBoxer.weightClass,
            weightDate: selectedBoxer.weightDate,
            nutrition: selectedBoxer.nutrition,
          },
          limit: weightLimit,
          fromDate: gameDate,
          daysAvailable: Math.max(0, daysBetween(gameDate, date)),
        })
      : null;
  const circuit = rivals.filter((r) => r.difficulty === undefined);
  const generated = rivals.filter((r) => r.difficulty !== undefined);
  const randomTarget = randomClass || weightLimit?.classId || selectedBoxer?.weightClass || "ligero";
  const estimate = estimatePrize(
    selectedBoxer,
    rivals.find((r) => r.id === rivalId),
    special?.eventType ?? eventType,
    specialId,
  );

  function onTypeChange(next: MatchEventType) {
    setEventType(next);
    setRounds(MATCH_EVENT_ROUNDS[next]);
  }

  function onSpecialChange(next: string) {
    setSpecialId(next);
    const def = next ? getSpecialEvent(next) : undefined;
    if (def) {
      setEventType(def.eventType);
      setRounds(def.rounds);
    }
  }

  function onGenerateRivals() {
    const batch = generateRivals({
      weightClass: randomTarget,
      difficulty: randomDifficulty,
    });
    if (batch[0]) setRivalId(batch[0].id);
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!boxerId) {
      setError("Necesitas al menos un boxeador en plantilla.");
      return;
    }
    if (!rivalId) {
      setError("Elige un rival.");
      return;
    }
    if (specialId) {
      const block = specialEventBlock(specialId, selectedBoxer?.popularity ?? 0);
      if (block) {
        setError(block);
        return;
      }
    }
    const effectiveType = special?.eventType ?? eventType;
    if (effectiveType === "ranking") {
      const block = rankingEntryBlock(boxerId);
      if (block) {
        setError(block);
        return;
      }
    }
    if (weightGate?.status === "impossible") {
      setError(weightGate.message);
      return;
    }
    if (weightGate?.status === "needs_plan" && weightGate.recommended) {
      const applied = setNutrition(boxerId, weightGate.recommended);
      if (!applied.ok) {
        setError(applied.reason);
        return;
      }
    }
    try {
      const event = createEvent({
        date,
        time,
        eventType,
        rounds,
        boxerId,
        rivalId,
        ...(specialId ? { specialEventId: specialId } : {}),
        ...(!specialId && limitClass ? { weightClass: limitClass } : {}),
      });
      navigate(`/evento/${event.id}/prep`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la pelea");
    }
  }

  if (roster.length === 0) {
    return (
      <section className="flex flex-col gap-4">
        <h1 className="font-display text-2xl">Pelea libre</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Primero crea un boxeador en tu plantilla.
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

  return (
    <section className="flex flex-col gap-4">
      <h1 className="font-display text-2xl">Pelea libre</h1>
      <p className="text-sm text-[var(--color-muted)]">
        Fecha, tipo/rounds y rival. Luego preparación y combate.
      </p>

      <form className="flex flex-col gap-4" onSubmit={onSubmit}>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5 text-sm" htmlFor="event-date">
            <span className="font-semibold">Fecha</span>
            <input
              id="event-date"
              type="date"
              required
              min={gameDate}
              value={date}
              onChange={(e) => {
                const next = e.target.value;
                setDate(next);
                if (next === gameDate) setTime(gameTime || DEFAULT_FIGHT_TIME);
                else if (time === gameTime) setTime(DEFAULT_FIGHT_TIME);
              }}
              className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm" htmlFor="event-time">
            <span className="font-semibold">Hora</span>
            <input
              id="event-time"
              type="time"
              required
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
              data-testid="event-time"
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5 text-sm" htmlFor="event-special">
          <span className="font-semibold">Evento especial</span>
          <select
            id="event-special"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={specialId}
            onChange={(e) => onSpecialChange(e.target.value)}
          >
            <option value="">Ninguno (pelea normal)</option>
            {listSpecialEvents().map((ev) => {
              const block = specialEventBlock(
                ev.id,
                selectedBoxer?.popularity ?? 0,
              );
              return (
                <option key={ev.id} value={ev.id} disabled={block !== null}>
                  {ev.label} · premio fijo {formatMoney(ev.fixedPrize)}
                  {block ? ` (${block})` : ""}
                </option>
              );
            })}
          </select>
          {special && (
            <span
              className="text-xs text-[var(--color-muted)]"
              data-testid="special-info"
            >
              {special.description} Suma {special.popularityBonus} de
              popularidad extra.
            </span>
          )}
        </label>

        <div className="flex flex-col gap-1.5 text-sm" data-testid="weight-limit-block">
          {special ? (
            <>
              <span className="font-semibold">Categoría del evento</span>
              <p className="rounded-md border border-white/10 bg-white/5 px-3 py-2" data-testid="weight-limit-special">
                {weightLimit
                  ? `${weightClassLabel(weightLimit.classId)} (${classLimitText(weightLimit.classId)})`
                  : "Peso libre"}
              </p>
            </>
          ) : (
            <label className="flex flex-col gap-1.5" htmlFor="event-weight-limit">
              <span className="font-semibold">Límite de peso</span>
              <select
                id="event-weight-limit"
                className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
                value={limitClass}
                onChange={(e) => setLimitClass(e.target.value)}
              >
                <option value="">Sin límite (peso libre)</option>
                {weightClassOptions().map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {weightLimit && (
            <span className="text-xs text-[var(--color-muted)]" data-testid="weight-rule">
              {weighRuleLabel(weightLimit.rule)}.
            </span>
          )}
          {weighPreview && selectedBoxer && (
            <p
              className={`rounded-md border px-3 py-2 text-xs ${
                weightGate?.status === "impossible"
                  ? "border-red-400/50 bg-red-500/10 text-red-100"
                  : weighPreview.outcome === "ok" || weightGate?.status === "ok"
                    ? "border-green-400/40 bg-green-500/10"
                    : "border-amber-400/50 bg-amber-400/10 text-amber-100"
              }`}
              data-testid="weight-check"
              data-outcome={weighPreview.outcome}
              data-gate={weightGate?.status ?? "none"}
            >
              {selectedBoxer.name} pesa {selectedBoxer.weightKg.toFixed(1).replace(".", ",")} kg hoy.{" "}
              {weightGate && weightGate.status !== "ok"
                ? weightGate.message
                : weighInText(weighPreview)}{" "}
              <Link
                to={`/entrenamiento?tab=nutricion&boxeador=${selectedBoxer.id}`}
                className="font-semibold underline"
                data-testid="weight-nutrition-link"
              >
                Ajustar nutrición
              </Link>
            </p>
          )}
        </div>

        <fieldset className="flex flex-col gap-2" disabled={special !== undefined}>
          <legend className="text-sm font-semibold">Tipo</legend>
          {(
            [
              ["friendly", "Amistoso"],
              ["ranking", "Ranking"],
            ] as const
          ).map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-touch items-center gap-3 text-sm"
            >
              <input
                type="radio"
                name="eventType"
                className="h-5 w-5 accent-brand"
                checked={eventType === value}
                onChange={() => onTypeChange(value)}
              />
              {label} ({MATCH_EVENT_ROUNDS[value]} rounds)
            </label>
          ))}
        </fieldset>

        <label className="flex flex-col gap-1.5 text-sm" htmlFor="event-rounds">
          <span className="font-semibold">Rounds</span>
          <input
            id="event-rounds"
            type="number"
            min={1}
            max={12}
            disabled={special !== undefined}
            value={rounds}
            onChange={(e) => setRounds(Number(e.target.value))}
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-sm" htmlFor="event-boxer">
          <span className="font-semibold">Tu boxeador</span>
          <select
            id="event-boxer"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={boxerId}
            onChange={(e) => setBoxerId(e.target.value)}
          >
            {roster.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-sm" htmlFor="event-rival">
          <span className="font-semibold">Rival</span>
          <select
            id="event-rival"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={rivalId}
            onChange={(e) => setRivalId(e.target.value)}
          >
            <optgroup label="Rivales del circuito">
              {circuit.map((r) => (
                <option key={r.id} value={r.id}>
                  {rivalOption(r)}
                </option>
              ))}
            </optgroup>
            {generated.length > 0 && (
              <optgroup label="Rivales aleatorios">
                {generated.map((r) => (
                  <option key={r.id} value={r.id}>
                    {rivalOption(r)}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>

        <div
          className="flex flex-col gap-2 rounded-md border border-white/10 bg-white/5 p-3 text-sm"
          data-testid="random-rivals"
        >
          <p className="font-semibold">Rivales aleatorios</p>
          <p className="text-xs text-[var(--color-muted)]">
            Genera rivales de una categoría y dificultad. Cada vez salen otros.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1 text-xs" htmlFor="random-class">
              Categoría
              <select
                id="random-class"
                className="min-h-touch rounded-md border border-white/15 bg-black/30 px-2 text-sm"
                value={randomTarget}
                onChange={(e) => setRandomClass(e.target.value)}
              >
                {weightClassOptions().map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs" htmlFor="random-difficulty">
              Dificultad
              <select
                id="random-difficulty"
                className="min-h-touch rounded-md border border-white/15 bg-black/30 px-2 text-sm"
                value={randomDifficulty}
                onChange={(e) => setRandomDifficulty(e.target.value)}
              >
                {difficultyOptions().map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <Button
            type="button"
            variant="secondary"
            onClick={onGenerateRivals}
            data-testid="generate-rivals"
          >
            Generar rivales
          </Button>
          {generated.length > 0 && (
            <ul className="flex flex-col gap-1.5" data-testid="generated-rivals">
              {generated.slice(-rivalsConfig.batchSize).reverse().map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={`w-full rounded-md border px-3 py-2 text-left text-xs ${
                      r.id === rivalId ? "border-brand bg-brand/20" : "border-white/10 bg-black/20"
                    }`}
                    onClick={() => setRivalId(r.id)}
                    data-testid="generated-rival"
                  >
                    <span className="font-semibold">{r.name}</span>
                    {r.nickname ? ` «${r.nickname}»` : ""}
                    <span className="block text-[var(--color-muted)]">
                      {weightClassLabel(r.weightClass)} · {difficultyLabel(r.difficulty ?? "")} ·{" "}
                      {r.heightCm} cm · alcance {r.reachCm} cm · {r.wins}-{r.losses}-{r.draws}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {estimate && (
          <p
            className="rounded-md border border-white/10 bg-white/5 px-3 py-2 text-sm"
            data-testid="prize-estimate"
          >
            {special ? "Premio fijo" : "Premio estimado"}: ganando{" "}
            <strong>{formatMoney(estimate.win.amount)}</strong>, perdiendo{" "}
            <strong>{formatMoney(estimate.loss.amount)}</strong>
            {!special && " (más con KO y según el rival y tu popularidad)"}.
          </p>
        )}

        {error && (
          <p className="text-sm text-brand-light" role="alert">
            {error}
          </p>
        )}

        <Button type="submit" className="w-full">
          Ir a preparación
        </Button>
      </form>
    </section>
  );
}

function rivalOption(r: ManagerBoxer): string {
  const tag = [weightClassLabel(r.weightClass), r.difficulty ? difficultyLabel(r.difficulty) : null]
    .filter(Boolean)
    .join(" · ");
  return `${r.name}${r.nickname ? ` «${r.nickname}»` : ""} · ${tag}`;
}
