import { Link, Navigate, useParams } from "react-router-dom";
import { isTutorialEvent, tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { getEventConfig } from "@boxing-manager/sim-core/events";
import { formatFightWhen } from "../../data/fightClock";
import {
  eventLobbyPath,
  eventPhaseFor,
  fightEntryPath,
  fightInProgress,
  isDailyManagerEvent,
} from "../../data/eventFlow";
import { useManagerStore } from "../../stores/managerStore";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useServerClock } from "../../hooks/useServerClock";
import { serverClockEnforced } from "../../lib/serverClock";
import { TournamentBracketView } from "./TournamentBracketView";
import { Button } from "../common/Button";
import { EVENTS_PATH } from "../../data/navigation";

/** Event card: description, bracket, entrants, prep CTA. */
export function EventHubPage() {
  const { id } = useParams<{ id: string }>();
  const event = useManagerStore((s) => (id ? s.getEvent(id) : undefined));
  const tutorial = useManagerStore((s) => s.tutorial);
  const gameDate = useManagerStore((s) => s.gameDate);
  const gameTime = useManagerStore((s) => s.gameTime);
  const tournaments = useManagerStore((s) => s.tournaments);
  const roster = useRoster();
  const rivals = useRivals();
  const server = useServerClock();

  if (!event) return <Navigate to={EVENTS_PATH} replace />;
  const tutorialFight = isTutorialEvent(tutorial, event.id);
  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }
  if (fightInProgress(event)) {
    return <Navigate to={fightEntryPath(event)} replace />;
  }

  const phase = eventPhaseFor(
    event,
    gameDate,
    gameTime,
    serverClockEnforced()
      ? { dateIso: server.dateIso, hm: server.hm }
      : undefined,
  );
  if (!tutorialFight && (phase === "lobby" || phase === "live")) {
    return <Navigate to={eventLobbyPath(event.id)} replace />;
  }

  const player = roster.find((b) => b.id === event.boxerId);
  const rival =
    roster.find((b) => b.id === event.rivalId) ??
    rivals.find((b) => b.id === event.rivalId);
  const cup = event.tournamentId
    ? tournaments.find((t) => t.id === event.tournamentId)
    : undefined;
  const config = cup
    ? getEventConfig(cup.configId)
    : event.specialEventId
      ? getEventConfig(event.specialEventId)
      : undefined;
  const fighters = new Map(
    [...roster, ...rivals].map((b) => [
      b.id,
      { id: b.id, name: b.name, face: b.face, faceId: b.faceId, isNpc: b.isRival },
    ]),
  );

  return (
    <section className="flex flex-col gap-4" data-testid="event-hub-page">
      <header>
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          {event.eventType}
        </p>
        <h1 className="font-display text-2xl">
          {tutorialFight
            ? tutorialConfig.tournamentLabel
            : (config?.label ?? `vs ${rival?.name ?? "Rival"}`)}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {tutorialFight
            ? `${player?.name ?? "Tu boxeador"} enfrenta a ${rival?.name ?? "un rival"}. El torneo tutorial es aislado: no usa lobby ni pesaje.`
            : (config?.description ??
              `${player?.name ?? "Tu boxeador"} enfrenta a ${rival?.name ?? "un rival"}.`)}
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          {formatFightWhen(event.date, event.time)}
        </p>
      </header>

      {cup && cup.matches.length > 0 && (
        <TournamentBracketView
          tournament={cup}
          title={config?.label}
          fighters={fighters}
          testId="event-hub-bracket"
        />
      )}

      <div data-testid="event-hub-entrants">
        <h2 className="font-display text-lg">Inscritos</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {(cup?.entrants ?? []).map((e) => {
            const b =
              roster.find((x) => x.id === e.boxerId) ??
              rivals.find((x) => x.id === e.boxerId);
            return (
              <li key={e.boxerId}>
                {b?.name ?? e.boxerId}
                {e.status === "registered" || e.status === "active" ? "" : ` · ${e.status}`}
              </li>
            );
          })}
          {!cup && (
            <>
              <li>{player?.name ?? event.boxerId}</li>
              <li>{rival?.name ?? event.rivalId}</li>
            </>
          )}
        </ul>
      </div>

      <div className="flex flex-col gap-2">
        <Link to={`/evento/${event.id}/prep`}>
          <Button className="w-full !min-h-touch" data-testid="event-hub-prep">
            Preparar pelea
          </Button>
        </Link>
        {event.preparation && (
          <p className="text-center text-sm text-[var(--color-muted)]">
            {tutorialFight
              ? "Plan listo. Puedes volver a preparar la pelea o entrar cuando confirmes."
              : isDailyManagerEvent(event)
                ? "Plan listo. El lobby abre a las 20:00, al cerrar la inscripción."
                : "Plan listo. El lobby abre una hora antes de la pelea."}
          </p>
        )}
        <Link to="/eventos/mios" className="text-center text-sm text-brand-light underline">
          Volver a Mis eventos
        </Link>
      </div>
    </section>
  );
}
