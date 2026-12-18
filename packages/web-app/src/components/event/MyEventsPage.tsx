import { useEffect } from "react";
import { Link } from "react-router-dom";
import {
  TUTORIAL_TOURNAMENT_CONFIG_ID,
  tutorialConfig,
} from "@boxing-manager/sim-core/tutorial";
import { getEventConfig } from "@boxing-manager/sim-core/events";
import { eventTime, formatFightWhen } from "../../data/fightClock";
import {
  dailyEventPhase,
  dailyHubPath,
  dailyLobbyPath,
  hubPathForEvent,
  tournamentDetailPath,
} from "../../data/eventFlow";
import { useManagerStore } from "../../stores/managerStore";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useServerClock } from "../../hooks/useServerClock";
import { serverClockEnforced } from "../../lib/serverClock";

/** Cards for tournaments / rankings / velada the gym is already in. */
export function MyEventsPage() {
  const events = useManagerStore((s) => s.events);
  const tournaments = useManagerStore((s) => s.tournaments);
  const tutorial = useManagerStore((s) => s.tutorial);
  const gameDate = useManagerStore((s) => s.gameDate);
  const gameTime = useManagerStore((s) => s.gameTime);
  const cloud = useManagerStore((s) => s.cloudDailyEnrollment);
  const syncCloudDailyBand = useManagerStore((s) => s.syncCloudDailyBand);
  const roster = useRoster();
  const rivals = useRivals();
  const server = useServerClock();
  const clock = serverClockEnforced()
    ? { dateIso: server.dateIso, hm: server.hm }
    : undefined;

  useEffect(() => {
    if (cloud) void syncCloudDailyBand();
  }, [cloud, syncCloudDailyBand]);

  const openEvents = events.filter(
    (e) => e.status !== "done" && e.status !== "withdrawn",
  );
  const openCups = tournaments.filter(
    (t) =>
      (t.status === "open" || t.status === "in_progress") &&
      !(cloud && t.id === `daily-${cloud.dayKey}-${cloud.bandKey}`),
  );

  return (
    <section className="flex flex-col gap-4" data-testid="my-events-page">
      <header>
        <h1 className="font-display text-2xl">Mis eventos</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Torneos, rankings y veladas en las que ya estás inscrito.
        </p>
      </header>

      {openEvents.length === 0 && openCups.length === 0 && !cloud && (
        <p className="text-sm text-[var(--color-muted)]" data-testid="my-events-empty">
          Todavía no estás en ningún evento. Inscríbete desde Social → Eventos.
        </p>
      )}

      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {cloud && (
          <li>
            <Link
              to={
                dailyEventPhase({
                  dayKey: cloud.dayKey,
                  serverDate: server.dateIso,
                  serverHm: server.hm,
                }) === "detail"
                  ? dailyHubPath(cloud.dayKey, cloud.bandKey)
                  : dailyLobbyPath(cloud.dayKey, cloud.bandKey)
              }
              className="block rounded-md border border-brand/40 bg-brand/10 p-3"
              data-testid="my-event-cloud-daily"
            >
              <p className="font-display text-base">Velada diaria</p>
              <p className="mt-1 text-xs text-[var(--color-muted)]">
                {cloud.dayKey} · banda {cloud.bandKey}
              </p>
            </Link>
          </li>
        )}
        {openCups.map((t) => {
          const config = getEventConfig(t.configId);
          const next = openEvents.find((e) => e.tournamentId === t.id);
          const href = next
            ? hubPathForEvent(next, tutorial, gameDate, gameTime, clock)
            : tournamentDetailPath(t.id);
          return (
            <li key={t.id}>
              <Link
                to={href}
                className="block rounded-md border border-white/15 bg-white/5 p-3"
                data-testid={`my-event-cup-${t.id}`}
              >
                <p className="font-display text-base">
                  {t.configId === TUTORIAL_TOURNAMENT_CONFIG_ID
                    ? tutorialConfig.tournamentLabel
                    : (config?.label ?? t.configId)}
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  {t.status === "open" ? "Inscripción abierta" : "En curso"} ·{" "}
                  {t.entrants.length} inscritos
                </p>
              </Link>
            </li>
          );
        })}
        {openEvents
          .filter((e) => !e.tournamentId)
          .map((e) => {
            const rival =
              roster.find((b) => b.id === e.rivalId) ??
              rivals.find((b) => b.id === e.rivalId);
            return (
              <li key={e.id}>
                <Link
                  to={hubPathForEvent(e, tutorial, gameDate, gameTime, clock)}
                  className="block rounded-md border border-white/15 bg-white/5 p-3"
                  data-testid={`my-event-fight-${e.id}`}
                >
                  <p className="font-display text-base">
                    {e.eventType === "ranking" ? "Ranking" : "Pelea"} vs{" "}
                    {rival?.name ?? "Rival"}
                  </p>
                  <p className="mt-1 text-xs text-[var(--color-muted)]">
                    {formatFightWhen(e.date, e.time)} · {eventTime(e)}
                  </p>
                </Link>
              </li>
            );
          })}
      </ul>
    </section>
  );
}
