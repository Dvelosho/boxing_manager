import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DAILY_EVENT_START_TIME } from "@boxing-manager/sim-core/serverTime";
import { getDailyEventConfig } from "@boxing-manager/sim-core/events";
import {
  dailyEventPhase,
  dailyHubPath,
  eventNeedsWeighIn,
  fightEntryPath,
  fightInProgress,
  formatCountdown,
  secondsUntilHm,
} from "../../data/eventFlow";
import { useManagerStore } from "../../stores/managerStore";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useServerClock } from "../../hooks/useServerClock";
import { LobbyChatPanel } from "./LobbyChatPanel";
import { TournamentBracketView } from "./TournamentBracketView";

/** Cloud velada lobby: bracket, chat y cuenta atrás a las 22:00. */
export function DailyLobbyPage() {
  const { dayKey = "", bandKey = "" } = useParams();
  const navigate = useNavigate();
  const server = useServerClock(1000);
  const uid = useManagerStore((s) => s.uid) ?? "local";
  const gym = useManagerStore((s) => s.gym);
  const cloud = useManagerStore((s) => s.cloudDailyEnrollment);
  const events = useManagerStore((s) => s.events);
  const tournaments = useManagerStore((s) => s.tournaments);
  const syncCloudDailyBand = useManagerStore((s) => s.syncCloudDailyBand);
  const roster = useRoster();
  const rivals = useRivals();
  const [tick, setTick] = useState(() => Date.now());
  const config = getDailyEventConfig();
  const tournamentId = `daily-${dayKey}-${bandKey}`;
  const cup = tournaments.find((t) => t.id === tournamentId);

  useEffect(() => {
    const t = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    void syncCloudDailyBand();
    const t = window.setInterval(() => {
      void syncCloudDailyBand();
    }, 15_000);
    return () => window.clearInterval(t);
  }, [syncCloudDailyBand, dayKey, bandKey]);

  const fightHm = config?.eventStartTime ?? DAILY_EVENT_START_TIME;
  const phase = dailyEventPhase({
    dayKey,
    serverDate: server.dateIso,
    serverHm: server.hm,
    fightHm,
  });
  const remaining =
    server.dateIso > dayKey
      ? 0
      : server.dateIso < dayKey
        ? secondsUntilHm("00:00", fightHm, 0)
        : secondsUntilHm(server.hm, fightHm, new Date(tick).getSeconds());
  const myFight = events.find(
    (e) =>
      e.tournamentId === tournamentId &&
      e.status !== "done" &&
      e.status !== "withdrawn" &&
      (!cloud || e.boxerId === cloud.boxerId),
  );
  const fighters = new Map(
    [...roster, ...rivals].map((b) => [
      b.id,
      { id: b.id, name: b.name, face: b.face, faceId: b.faceId, isNpc: b.isRival },
    ]),
  );

  useEffect(() => {
    if (myFight && fightInProgress(myFight)) {
      navigate(fightEntryPath(myFight), { replace: true });
      return;
    }
    if (phase !== "live") return;
    if (myFight?.preparation) {
      navigate(fightEntryPath(myFight), { replace: true });
    }
  }, [phase, myFight, navigate]);

  if (phase === "detail") {
    return (
      <section className="flex flex-col gap-3" data-testid="daily-lobby-page">
        <p className="text-sm text-[var(--color-muted)]">
          El lobby abre a las {config?.registrationCloseTime ?? "20:00"} (Chile).
        </p>
        <Link to={dailyHubPath(dayKey, bandKey)} className="text-sm text-brand-light underline">
          Ver ficha de la velada
        </Link>
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-4" data-testid="daily-lobby-page">
      <header>
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          Velada {dayKey}
        </p>
        <h1 className="font-display text-2xl">Lobby de la velada</h1>
        <p className="mt-2 font-display text-3xl tabular-nums" data-testid="lobby-countdown">
          {formatCountdown(remaining)}
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Las peleas empiezan a las {fightHm} (hora de Chile). Banda {bandKey}.
        </p>
      </header>
      {cup && cup.matches.length > 0 && (
        <TournamentBracketView
          tournament={cup}
          title={config?.label}
          fighters={fighters}
          testId="daily-lobby-bracket"
        />
      )}
      {myFight && !myFight.preparation && (
        <p className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm">
          Prepara tu pelea antes de que empiece.{" "}
          <Link to={`/evento/${myFight.id}/prep`} className="underline">
            Preparar pelea
          </Link>
        </p>
      )}
      {myFight && eventNeedsWeighIn(myFight) && (
        <p className="rounded-md border border-white/15 bg-white/5 p-3 text-sm">
          El pesaje es antes de la pelea.{" "}
          <Link to={`/evento/${myFight.id}/pesaje`} className="underline">
            Ir al pesaje
          </Link>
        </p>
      )}
      <LobbyChatPanel
        lobbyId={`daily-${dayKey}-${bandKey}`}
        uid={uid}
        name={gym?.name ?? "Peleador"}
      />
    </section>
  );
}
