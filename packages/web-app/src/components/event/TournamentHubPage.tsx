import { Link, Navigate, useParams } from "react-router-dom";
import { getEventConfig } from "@boxing-manager/sim-core/events";
import {
  TUTORIAL_TOURNAMENT_CONFIG_ID,
  tutorialConfig,
} from "@boxing-manager/sim-core/tutorial";
import { useManagerStore } from "../../stores/managerStore";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { TournamentBracketView } from "./TournamentBracketView";
import { EVENTS_PATH } from "../../data/navigation";

/** Tournament card before / without a personal fight id yet. */
export function TournamentHubPage() {
  const { id } = useParams<{ id: string }>();
  const cup = useManagerStore((s) => s.tournaments.find((t) => t.id === id));
  const events = useManagerStore((s) => s.events);
  const roster = useRoster();
  const rivals = useRivals();

  if (!cup) return <Navigate to={EVENTS_PATH} replace />;
  const next = events.find(
    (e) => e.tournamentId === cup.id && e.status !== "done" && e.status !== "withdrawn",
  );
  if (next) return <Navigate to={`/evento/${next.id}`} replace />;

  const tutorialCup = cup.configId === TUTORIAL_TOURNAMENT_CONFIG_ID;
  const config = getEventConfig(cup.configId);
  const fighters = new Map(
    [...roster, ...rivals].map((b) => [
      b.id,
      { id: b.id, name: b.name, face: b.face, faceId: b.faceId, isNpc: b.isRival },
    ]),
  );

  return (
    <section className="flex flex-col gap-4" data-testid="tournament-hub-page">
      <header>
        <h1 className="font-display text-2xl">
          {tutorialCup
            ? tutorialConfig.tournamentLabel
            : (config?.label ?? cup.configId)}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {tutorialCup
            ? "Torneo aislado del tutorial. Las siguientes peleas se abren dentro de esta inscripción."
            : (config?.description ?? "Torneo con inscripción.")}
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          {tutorialCup
            ? "Sigue el paso actual del tutorial: entrenamiento o la próxima pelea."
            : cup.status === "open"
              ? `Inscripción abierta hasta ${cup.registrationDeadline}`
              : "Inscripción cerrada"}
        </p>
      </header>
      {cup.matches.length > 0 ? (
        <TournamentBracketView
          tournament={cup}
          title={config?.label}
          fighters={fighters}
          testId="tournament-hub-bracket"
        />
      ) : (
        <p className="text-sm text-[var(--color-muted)]">
          El bracket se arma al cerrar la inscripción.
        </p>
      )}
      <div data-testid="tournament-hub-entrants">
        <h2 className="font-display text-lg">Inscritos</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {cup.entrants.map((e) => {
            const b =
              roster.find((x) => x.id === e.boxerId) ??
              rivals.find((x) => x.id === e.boxerId);
            return <li key={e.boxerId}>{b?.name ?? e.boxerId}</li>;
          })}
        </ul>
      </div>
      <Link to="/eventos/mios" className="text-sm text-brand-light underline">
        Volver a Mis eventos
      </Link>
    </section>
  );
}
