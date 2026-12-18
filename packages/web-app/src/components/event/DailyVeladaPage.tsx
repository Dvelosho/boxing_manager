import { useEffect } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import { getDailyEventConfig } from "@boxing-manager/sim-core/events";
import { dailyEventPhase, dailyLobbyPath } from "../../data/eventFlow";
import { useManagerStore } from "../../stores/managerStore";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useServerClock } from "../../hooks/useServerClock";
import { TournamentBracketView } from "./TournamentBracketView";
import { EVENTS_PATH } from "../../data/navigation";

/** Cloud velada card: roster while inscription is open, bracket after 20:00. */
export function DailyVeladaPage() {
  const { dayKey = "", bandKey = "" } = useParams();
  const server = useServerClock(15_000);
  const cloud = useManagerStore((s) => s.cloudDailyEnrollment);
  const syncCloudDailyBand = useManagerStore((s) => s.syncCloudDailyBand);
  const tournaments = useManagerStore((s) => s.tournaments);
  const events = useManagerStore((s) => s.events);
  const roster = useRoster();
  const rivals = useRivals();
  const config = getDailyEventConfig();
  const tournamentId = `daily-${dayKey}-${bandKey}`;
  const cup = tournaments.find((t) => t.id === tournamentId);

  useEffect(() => {
    void syncCloudDailyBand();
    const t = window.setInterval(() => {
      void syncCloudDailyBand();
    }, 15_000);
    return () => window.clearInterval(t);
  }, [syncCloudDailyBand, dayKey, bandKey]);

  if (!cloud || cloud.dayKey !== dayKey || cloud.bandKey !== bandKey) {
    return <Navigate to={EVENTS_PATH} replace />;
  }

  const phase = dailyEventPhase({
    dayKey,
    serverDate: server.dateIso,
    serverHm: server.hm,
  });
  if (phase === "lobby" || phase === "live") {
    return <Navigate to={dailyLobbyPath(dayKey, bandKey)} replace />;
  }

  const myFight = events.find(
    (e) =>
      e.tournamentId === tournamentId &&
      e.boxerId === cloud.boxerId &&
      e.status !== "done" &&
      e.status !== "withdrawn",
  );
  const fighters = new Map(
    [...roster, ...rivals].map((b) => [
      b.id,
      { id: b.id, name: b.name, face: b.face, faceId: b.faceId, isNpc: b.isRival },
    ]),
  );

  return (
    <section className="flex flex-col gap-4" data-testid="daily-velada-page">
      <header>
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Velada {dayKey}
        </p>
        <h1 className="font-display text-2xl">{config?.label ?? "Velada diaria"}</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {config?.description}
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Inscripción hasta las {config?.registrationCloseTime ?? "20:00"} (Chile).
          El lobby abre al cierre. Peleas a las {config?.eventStartTime ?? "22:00"}.
        </p>
      </header>
      {cup && cup.matches.length > 0 ? (
        <TournamentBracketView
          tournament={cup}
          title={config?.label}
          fighters={fighters}
          testId="daily-velada-bracket"
        />
      ) : (
        <p className="text-sm text-[var(--color-muted)]">
          El bracket se arma a las {config?.registrationCloseTime ?? "20:00"}.
        </p>
      )}
      {cup && (
        <div data-testid="daily-velada-entrants">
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
      )}
      {myFight && (
        <Link
          to={`/evento/${myFight.id}/prep`}
          className="text-sm text-brand-light underline"
        >
          Preparar pelea
        </Link>
      )}
      {myFight?.preparation && myFight.weightLimit && !myFight.weighIn && (
        <p className="text-sm text-[var(--color-muted)]">
          El pesaje se hace antes de la pelea, cuando abra el lobby.
        </p>
      )}
      {myFight?.weighIn && (
        <p className="text-xs text-[var(--color-muted)]">Pesaje listo.</p>
      )}
      <Link to="/eventos/mios" className="text-sm text-brand-light underline">
        Volver a Mis eventos
      </Link>
    </section>
  );
}
