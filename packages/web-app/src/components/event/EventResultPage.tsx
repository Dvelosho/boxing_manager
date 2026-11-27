import { Link, Navigate, useParams } from "react-router-dom";
import { useManagerStore } from "../../stores/managerStore";
import { FightEconomySummary } from "../economy/FightEconomySummary";

export function EventResultPage() {
  const { id } = useParams<{ id: string }>();
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);

  const event = id ? getEvent(id) : undefined;
  if (!event) {
    return <Navigate to="/" replace />;
  }

  const player = getBoxer(event.boxerId);
  const rival = getBoxer(event.rivalId);
  const result = event.result;

  return (
    <section className="flex flex-col gap-6" data-testid="fight-result">
      <div>
        <h1 className="font-display text-2xl">Resultado</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {event.date} · {event.eventType} · {event.rounds} rounds
        </p>
      </div>

      <div className="rounded-md border border-white/10 bg-gradient-to-br from-brand/30 to-transparent p-5 text-center">
        <p className="font-display text-3xl">
          {result?.outcome === "win"
            ? "Victoria"
            : result?.outcome === "loss"
              ? "Derrota"
              : result?.outcome === "draw"
                ? "Empate"
                : "Sin resultado"}
        </p>
        <p className="mt-3 text-sm">
          {player?.name ?? "Boxeador"} vs {rival?.name ?? "Rival"}
        </p>
        {result?.summary && (
          <p className="mt-3 text-sm text-[var(--color-muted)]">
            {result.summary}
          </p>
        )}
      </div>

      {result?.economy && (
        <FightEconomySummary report={result.economy} gym={result.gym} />
      )}

      <div className="flex flex-col gap-2">
        <Link
          to="/evento/nuevo"
          className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          Otra pelea
        </Link>
        <Link
          to="/"
          className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
        >
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
