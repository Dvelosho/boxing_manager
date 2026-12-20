import { Link, Navigate, useParams } from "react-router-dom";
import { weightOnDay } from "@boxing-manager/sim-core/body";
import {
  classLimitText,
  formatKg,
  weighInText,
  weighRuleLabel,
  weightClassLabel,
} from "../../data/bodyLabels";
import { formatMoney } from "../../data/economyLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import {
  dailyLobbyPathFromTournamentId,
  eventNeedsWeighIn,
  fightEntryPath,
} from "../../data/eventFlow";
import { EVENTS_PATH } from "../../data/navigation";

const LINK =
  "touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white";

export function EventWeighInPage() {
  const { id } = useParams<{ id: string }>();
  const event = useManagerStore((s) => (id ? s.getEvent(id) : undefined));
  const boxer = useManagerStore((s) => (event ? s.getBoxer(event.boxerId) : undefined));
  const rival = useManagerStore((s) => (event ? s.getBoxer(event.rivalId) : undefined));
  const weighInEvent = useManagerStore((s) => s.weighInEvent);
  const isEventReady = useManagerStore((s) => s.isEventReady);

  if (!event || !boxer || !rival) return <Navigate to={EVENTS_PATH} replace />;
  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }
  const limit = event.weightLimit;
  if (!limit || !eventNeedsWeighIn({ ...event, weighIn: undefined })) {
    return <Navigate to={fightEntryPath({ ...event, weighIn: event.weighIn })} replace />;
  }

  const result = event.weighIn;
  const weight = weightOnDay(boxer, event.date);
  const tone =
    result === undefined
      ? "border-white/10 bg-white/5"
      : result.outcome === "ok"
        ? "border-green-400/40 bg-green-500/10"
        : result.outcome === "fined"
          ? "border-amber-400/50 bg-amber-400/10"
          : "border-red-400/50 bg-red-500/10";

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="weigh-in-page">
      <div>
        <h1 className="font-display text-2xl">Pesaje</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {boxer.name} vs {rival.name} · {event.date}
        </p>
      </div>

      <div className="rounded-md border border-white/10 bg-white/5 p-3 text-sm" data-testid="weigh-in-limit">
        <p className="font-semibold">
          Categoría {weightClassLabel(limit.classId)}
        </p>
        <p className="text-[var(--color-muted)]">{classLimitText(limit.classId)}</p>
        <p className="mt-2 text-xs text-[var(--color-muted)]">
          {weighRuleLabel(limit.rule)}.
        </p>
      </div>

      <div className="flex flex-col items-center gap-1 rounded-md border border-white/10 bg-black/30 py-6">
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Peso de {boxer.name}
        </p>
        <p className="font-display text-4xl" data-testid="weigh-in-weight">
          {result ? formatKg(result.weightKg) : formatKg(weight)}
        </p>
      </div>

      {!result ? (
        <Button onClick={() => weighInEvent(event.id)} data-testid="weigh-in-button">
          Subir a la báscula
        </Button>
      ) : (
        <>
          <div
            className={`rounded-md border p-3 text-sm ${tone}`}
            data-testid="weigh-in-result"
            data-outcome={result.outcome}
          >
            <p className="font-semibold">
              {result.outcome === "ok"
                ? "Pesaje superado"
                : result.outcome === "fined"
                  ? `Pesaje con multa: -${formatMoney(result.fine)}`
                  : "No pasa el pesaje"}
            </p>
            <p className="mt-1">{weighInText(result)}</p>
          </div>
          {result.outcome === "withdrawn" ? (
            <Link to="/" className={LINK} data-testid="weigh-in-home">
              Volver al inicio
            </Link>
          ) : (
            <Link
              to={
                isEventReady(event.id)
                  ? `/evento/${event.id}/pelea`
                  : (dailyLobbyPathFromTournamentId(event.tournamentId) ??
                    `/evento/${event.id}/lobby`)
              }
              className={LINK}
              data-testid="weigh-in-fight"
            >
              {isEventReady(event.id) ? "Ir a la pelea" : "Volver al lobby"}
            </Link>
          )}
        </>
      )}
    </section>
  );
}
