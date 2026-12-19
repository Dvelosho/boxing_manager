import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { isTutorialEvent } from "@boxing-manager/sim-core/tutorial";
import { getEventConfig } from "@boxing-manager/sim-core/events";
import {
  CAREER_LOBBY_SECONDS,
  dailyFightHm,
  eventDetailPath,
  eventPhaseFor,
  fightEntryPath,
  fightInProgress,
  formatCountdown,
  isDailyManagerEvent,
  secondsUntilHm,
} from "../../data/eventFlow";
import { eventTime } from "../../data/fightClock";
import { useManagerStore } from "../../stores/managerStore";
import { useServerClock } from "../../hooks/useServerClock";
import { serverClockEnforced } from "../../lib/serverClock";
import { LobbyChatPanel } from "./LobbyChatPanel";
import { EVENTS_PATH } from "../../data/navigation";

export function EventLobbyPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const event = useManagerStore((s) => (id ? s.getEvent(id) : undefined));
  const tutorial = useManagerStore((s) => s.tutorial);
  const gameDate = useManagerStore((s) => s.gameDate);
  const gameTime = useManagerStore((s) => s.gameTime);
  const uid = useManagerStore((s) => s.uid) ?? "local";
  const gym = useManagerStore((s) => s.gym);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const server = useServerClock(1000);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [careerLeft, setCareerLeft] = useState(CAREER_LOBBY_SECONDS);

  useEffect(() => {
    const t = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const daily = event ? isDailyManagerEvent(event) : false;
  const fightHm = event ? (daily ? dailyFightHm(event) : eventTime(event)) : "21:00";

  const phase = useMemo(() => {
    if (!event) return "detail" as const;
    return eventPhaseFor(
      event,
      gameDate,
      gameTime,
      serverClockEnforced()
        ? { dateIso: server.dateIso, hm: server.hm }
        : undefined,
    );
  }, [event, gameDate, gameTime, server.dateIso, server.hm]);

  useEffect(() => {
    if (!event || daily) return;
    if (phase !== "live") return;
    setCareerLeft(CAREER_LOBBY_SECONDS);
    const started = Date.now();
    const t = window.setInterval(() => {
      const left = CAREER_LOBBY_SECONDS - Math.floor((Date.now() - started) / 1000);
      setCareerLeft(Math.max(0, left));
    }, 250);
    return () => window.clearInterval(t);
  }, [event, daily, phase]);

  const remaining = daily
    ? server.dateIso > (event?.date ?? "")
      ? 0
      : secondsUntilHm(
          serverClockEnforced() ? server.hm : gameTime,
          fightHm,
          serverClockEnforced() ? new Date(nowTick).getSeconds() : 0,
        )
    : phase === "lobby"
      ? secondsUntilHm(gameTime, fightHm, 0)
      : careerLeft;

  useEffect(() => {
    if (!event) return;
    if (remaining > 0) return;
    if (daily && phase !== "live") return;
    if (!event.preparation) return;
    navigate(fightEntryPath(event), { replace: true });
  }, [event, remaining, daily, phase, navigate]);

  if (!event) return <Navigate to={EVENTS_PATH} replace />;
  if (isTutorialEvent(tutorial, event.id)) {
    if (fightInProgress(event)) {
      return <Navigate to={fightEntryPath(event)} replace />;
    }
    return <Navigate to={`/evento/${event.id}`} replace />;
  }
  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }
  if (fightInProgress(event)) {
    return <Navigate to={fightEntryPath(event)} replace />;
  }
  if (phase === "detail") {
    return <Navigate to={eventDetailPath(event.id)} replace />;
  }

  const player = getBoxer(event.boxerId);
  const config = event.specialEventId ? getEventConfig(event.specialEventId) : undefined;
  const lobbyId = event.tournamentId ?? event.id;

  return (
    <section className="flex flex-col gap-4" data-testid="event-lobby-page">
      <header>
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">Lobby</p>
        <h1 className="font-display text-2xl">{config?.label ?? "Antesala de pelea"}</h1>
        <p
          className="mt-2 font-display text-3xl tabular-nums"
          data-testid="lobby-countdown"
        >
          {formatCountdown(remaining)}
        </p>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Las peleas empiezan a las {fightHm}
          {daily ? " (hora de Chile)" : ""}.
        </p>
      </header>

      {!event.preparation && (
        <p className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm">
          Todavía no preparaste la pelea.{" "}
          <Link to={`/evento/${event.id}/prep`} className="underline">
            Ir a preparación
          </Link>
        </p>
      )}

      {(phase === "lobby" || phase === "live") && (
        <LobbyChatPanel
          lobbyId={lobbyId}
          uid={uid}
          name={player?.name ?? gym?.name ?? "Peleador"}
        />
      )}
    </section>
  );
}
