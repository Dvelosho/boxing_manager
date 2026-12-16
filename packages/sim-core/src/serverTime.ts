/**
 * Server clock for daily events and the in-game header clock.
 * All wall-clock times for the daily velada use this IANA zone.
 */

import { addDays } from "./training.js";

/** Canonical server timezone (Chile). */
export const SERVER_TIMEZONE = "America/Santiago";

/** Daily event: inscription closes at this local server time (HH:MM). */
export const DAILY_EVENT_REGISTRATION_CLOSE_TIME = "20:00";

/** Daily event: fights begin at this local server time (HH:MM). */
export const DAILY_EVENT_START_TIME = "22:00";

/** Format a Date as HH:MM in SERVER_TIMEZONE. */
export function serverClockHm(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: SERVER_TIMEZONE,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const h = parts.find((p) => p.type === "hour")?.value ?? "00";
    const m = parts.find((p) => p.type === "minute")?.value ?? "00";
    return `${h}:${m}`;
  } catch {
    return now.toISOString().slice(11, 16);
  }
}

/** Calendar YYYY-MM-DD in SERVER_TIMEZONE. */
export function serverDateIso(now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: SERVER_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    /* fall through */
  }
  return now.toISOString().slice(0, 10);
}

/** Compare HH:MM strings (lexicographic works for zero-padded 24h). */
export function timeReached(nowHm: string, targetHm: string): boolean {
  return nowHm >= targetHm;
}

/** Wall-clock phase of the daily velada in SERVER_TIMEZONE. */
export type DailyVeladaPhase = "registration" | "closed" | "live";

/**
 * Phase of today's velada from a server HH:MM.
 * - registration: before close (default 20:00)
 * - closed: after close, before fights (default 22:00)
 * - live: at/after fight start
 */
export function dailyVeladaPhase(
  nowHm: string,
  times?: {
    registrationCloseTime?: string;
    eventStartTime?: string;
  },
): DailyVeladaPhase {
  const close =
    times?.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME;
  const start = times?.eventStartTime ?? DAILY_EVENT_START_TIME;
  if (!timeReached(nowHm, close)) return "registration";
  if (!timeReached(nowHm, start)) return "closed";
  return "live";
}

/**
 * True while players may still enroll in **today's** velada
 * (before registrationCloseTime). After close, enrollment targets tomorrow
 * via {@link dailyEnrollmentDayKey} — do not treat that as a hard lock.
 */
export function dailyRegistrationOpen(
  nowHm: string,
  registrationCloseTime: string = DAILY_EVENT_REGISTRATION_CLOSE_TIME,
): boolean {
  return !timeReached(nowHm, registrationCloseTime);
}

/**
 * Calendar day (YYYY-MM-DD, Santiago) that a new enrollment targets.
 * Before close → today; from close onward → tomorrow (next day's velada).
 */
export function dailyEnrollmentDayKey(
  now: Date = new Date(),
  registrationCloseTime: string = DAILY_EVENT_REGISTRATION_CLOSE_TIME,
): string {
  const today = serverDateIso(now);
  const hm = serverClockHm(now);
  if (!timeReached(hm, registrationCloseTime)) return today;
  return addDays(today, 1);
}

/** True when daily fights may start (at/after eventStartTime). */
export function dailyFightsStarted(
  nowHm: string,
  eventStartTime: string = DAILY_EVENT_START_TIME,
): boolean {
  return timeReached(nowHm, eventStartTime);
}
