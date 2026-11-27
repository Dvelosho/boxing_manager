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
import { formatMoney } from "../../data/economyLabels";
import type { ManagerBoxer } from "../../data/types";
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
  const roster = useManagerStore((s) => s.roster());
  const rivals = useManagerStore((s) => s.rivals());
  const createEvent = useManagerStore((s) => s.createEvent);
  const navigate = useNavigate();

  const gameDate = useManagerStore((s) => s.gameDate);
  const [date, setDate] = useState(gameDate);
  const [eventType, setEventType] = useState<MatchEventType>("friendly");
  const [rounds, setRounds] = useState(MATCH_EVENT_ROUNDS.friendly);
  const [boxerId, setBoxerId] = useState(roster[0]?.id ?? "");
  const [rivalId, setRivalId] = useState(rivals[0]?.id ?? "");
  const [specialId, setSpecialId] = useState("");
  const [error, setError] = useState<string | null>(null);

  const selectedBoxer = roster.find((b) => b.id === boxerId);
  const special = specialId ? getSpecialEvent(specialId) : undefined;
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
    const event = createEvent({
      date,
      eventType,
      rounds,
      boxerId,
      rivalId,
      ...(specialId ? { specialEventId: specialId } : {}),
    });
    navigate(`/evento/${event.id}/prep`);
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
        <label className="flex flex-col gap-1.5 text-sm" htmlFor="event-date">
          <span className="font-semibold">Fecha</span>
          <input
            id="event-date"
            type="date"
            required
            min={gameDate}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
          />
        </label>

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
            {rivals.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
                {r.nickname ? ` «${r.nickname}»` : ""}
              </option>
            ))}
          </select>
        </label>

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
