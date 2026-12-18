import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { DAILY_EVENT_START_TIME } from "@boxing-manager/sim-core/serverTime";
import {
  dailyEventPhase,
  formatCountdown,
  secondsUntilHm,
} from "../../data/eventFlow";
import { useManagerStore } from "../../stores/managerStore";
import { useServerClock } from "../../hooks/useServerClock";
import { LobbyChatPanel } from "./LobbyChatPanel";

/** Cloud velada lobby: chat + countdown to 22:00 Chile. */
export function DailyLobbyPage() {
  const { dayKey = "", bandKey = "" } = useParams();
  const navigate = useNavigate();
  const server = useServerClock(1000);
  const uid = useManagerStore((s) => s.uid) ?? "local";
  const gym = useManagerStore((s) => s.gym);
  const cloud = useManagerStore((s) => s.cloudDailyEnrollment);
  const events = useManagerStore((s) => s.events);
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setTick(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const fightHm = DAILY_EVENT_START_TIME;
  const phase = dailyEventPhase({
    dayKey,
    serverDate: server.dateIso,
    serverHm: server.hm,
    fightHm,
  });
  const remaining = secondsUntilHm(server.hm, fightHm, new Date(tick).getSeconds());
  const myFight = events.find(
    (e) =>
      e.date === dayKey &&
      e.status !== "done" &&
      e.status !== "withdrawn" &&
      (!cloud || e.boxerId === cloud.boxerId),
  );

  useEffect(() => {
    if (phase !== "live") return;
    if (myFight?.preparation) {
      navigate(
        `/evento/${myFight.id}/${myFight.weightLimit && !myFight.weighIn ? "pesaje" : "pelea"}`,
        { replace: true },
      );
    }
  }, [phase, myFight, navigate]);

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
      {myFight && !myFight.preparation && (
        <p className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm">
          Prepara tu pelea antes de que empiece.{" "}
          <Link to={`/evento/${myFight.id}/prep`} className="underline">
            Preparar pelea
          </Link>
        </p>
      )}
      {phase === "detail" && (
        <p className="text-sm text-[var(--color-muted)]">
          El lobby y el chat abren una hora antes de las {fightHm}.
        </p>
      )}
      {(phase === "lobby" || phase === "live") && (
        <LobbyChatPanel
          lobbyId={`daily-${dayKey}-${bandKey}`}
          uid={uid}
          name={gym?.name ?? "Peleador"}
        />
      )}
    </section>
  );
}
