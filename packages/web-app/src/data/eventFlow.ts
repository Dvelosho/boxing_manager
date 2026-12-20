/**
 * Player-facing event flow (non-tutorial):
 * enroll → event card → detail (bracket / roster / prep) → lobby → fight.
 */
import {
  DAILY_EVENT_REGISTRATION_CLOSE_TIME,
  DAILY_EVENT_START_TIME,
} from "@boxing-manager/sim-core/serverTime";
import {
  getEventConfig,
  isDailyEventConfig,
} from "@boxing-manager/sim-core/events";
import { isTutorialEvent, type TutorialState } from "@boxing-manager/sim-core/tutorial";
import { eventTime } from "./fightClock";
import type { ManagerEvent } from "./types";

export const CAREER_LOBBY_SECONDS = 60;
export const LOBBY_LEAD_MINUTES = 60;

export function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(":").map((n) => Number(n));
  return (h ?? 0) * 60 + (m ?? 0);
}

export function minutesToHm(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, total));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function lobbyOpensHm(fightHm: string): string {
  return minutesToHm(hmToMinutes(fightHm) - LOBBY_LEAD_MINUTES);
}

export function isDailyManagerEvent(event: Pick<ManagerEvent, "specialEventId">): boolean {
  if (!event.specialEventId) return false;
  const config = getEventConfig(event.specialEventId);
  return Boolean(config && isDailyEventConfig(config));
}

export function dailyFightHm(event: Pick<ManagerEvent, "specialEventId" | "time">): string {
  const config = event.specialEventId ? getEventConfig(event.specialEventId) : undefined;
  return config?.eventStartTime ?? eventTime(event) ?? DAILY_EVENT_START_TIME;
}

export type EventPhase = "detail" | "lobby" | "live";

export function careerEventPhase(
  event: Pick<ManagerEvent, "date" | "time">,
  gameDate: string,
  gameTime: string,
): EventPhase {
  if (event.date > gameDate) return "detail";
  if (event.date < gameDate) return "live";
  const fight = eventTime(event);
  if (gameTime >= fight) return "live";
  if (gameTime >= lobbyOpensHm(fight)) return "lobby";
  return "detail";
}

export function dailyLobbyOpensHm(
  closeHm: string = DAILY_EVENT_REGISTRATION_CLOSE_TIME,
): string {
  return closeHm;
}

export function dailyHubPath(dayKey: string, bandKey: string): string {
  return `/velada/${dayKey}/${bandKey}`;
}

export function dailyEventPhase(input: {
  dayKey: string;
  serverDate: string;
  serverHm: string;
  fightHm?: string;
  lobbyOpensHm?: string;
}): EventPhase {
  const fight = input.fightHm ?? DAILY_EVENT_START_TIME;
  const lobbyAt = input.lobbyOpensHm ?? dailyLobbyOpensHm();
  if (input.serverDate > input.dayKey) return "live";
  if (input.serverDate < input.dayKey) return "detail";
  if (input.serverHm >= fight) return "live";
  if (input.serverHm >= lobbyAt) return "lobby";
  return "detail";
}

export function eventDetailPath(eventId: string): string {
  return `/evento/${eventId}`;
}

export function eventLobbyPath(eventId: string): string {
  return `/evento/${eventId}/lobby`;
}

export function tournamentDetailPath(tournamentId: string): string {
  return `/torneo/${tournamentId}`;
}

export function dailyLobbyPath(dayKey: string, bandKey: string): string {
  return `/velada/${dayKey}/${bandKey}/lobby`;
}

/** Parse `daily-YYYY-MM-DD-<bandKey>` into the cloud velada lobby path. */
export function dailyLobbyPathFromTournamentId(
  tournamentId: string | undefined,
): string | null {
  if (!tournamentId?.startsWith("daily-")) return null;
  const rest = tournamentId.slice("daily-".length);
  if (rest.length < 12) return null;
  return dailyLobbyPath(rest.slice(0, 10), rest.slice(11));
}

/** Daily velada skips the scale. Ranking fights and other tournaments keep it. */
export function eventNeedsWeighIn(
  event: Pick<ManagerEvent, "weightLimit" | "weighIn" | "specialEventId">,
): boolean {
  if (!event.weightLimit || event.weighIn) return false;
  if (isDailyManagerEvent(event)) return false;
  const config = event.specialEventId
    ? getEventConfig(event.specialEventId)
    : undefined;
  if (config?.skipWeighIn) return false;
  return true;
}

export function fightEntryPath(event: ManagerEvent): string {
  if (eventNeedsWeighIn(event)) return `/evento/${event.id}/pesaje`;
  return `/evento/${event.id}/pelea`;
}

/** Fight already confirmed: returning should resume the bout, not ask to prepare again. */
export function fightInProgress(
  event: Pick<ManagerEvent, "status" | "preparation">,
): boolean {
  return event.status === "fight" && Boolean(event.preparation);
}

export function eventPhaseFor(
  event: ManagerEvent,
  gameDate: string,
  gameTime: string,
  server?: { dateIso: string; hm: string },
): EventPhase {
  if (isDailyManagerEvent(event)) {
    const config = event.specialEventId
      ? getEventConfig(event.specialEventId)
      : undefined;
    const clock = server ?? { dateIso: gameDate, hm: gameTime };
    return dailyEventPhase({
      dayKey: event.date,
      serverDate: clock.dateIso,
      serverHm: clock.hm,
      fightHm: dailyFightHm(event),
      lobbyOpensHm:
        config?.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME,
    });
  }
  return careerEventPhase(event, gameDate, gameTime);
}

export function hubPathForEvent(
  event: ManagerEvent,
  tutorial: TutorialState,
  gameDate: string,
  gameTime: string,
  server?: { dateIso: string; hm: string },
): string {
  if (fightInProgress(event)) return fightEntryPath(event);
  if (isTutorialEvent(tutorial, event.id)) return eventDetailPath(event.id);
  const phase = eventPhaseFor(event, gameDate, gameTime, server);
  if (phase === "lobby" || phase === "live") return eventLobbyPath(event.id);
  return eventDetailPath(event.id);
}

export function formatCountdown(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  }
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
}

export function secondsUntilHm(nowHm: string, targetHm: string, nowSeconds = 0): number {
  const deltaMin = hmToMinutes(targetHm) - hmToMinutes(nowHm);
  return Math.max(0, deltaMin * 60 - nowSeconds);
}
