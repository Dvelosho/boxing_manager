/**
 * Player real-world timezone for daily training mails (not gym gameDate).
 */
import type { TrainBoxerReport, TrainDeltaLine } from "@boxing-manager/sim-core/mail";
import type { DayLogBoxerEntry } from "./types";
import { officialTimezone } from "./gymLocations";

/** IANA timezone for catalog cities of countries without official region data. */
const CITY_TIMEZONES: Record<string, string> = {
  "AR:buenos-aires": "America/Argentina/Buenos_Aires",
  "AR:cordoba": "America/Argentina/Cordoba",
  "AR:rosario": "America/Argentina/Buenos_Aires",
  "AR:mendoza": "America/Argentina/Mendoza",
  "MX:cdmx": "America/Mexico_City",
  "MX:guadalajara": "America/Mexico_City",
  "MX:monterrey": "America/Monterrey",
  "MX:tijuana": "America/Tijuana",
  "ES:madrid": "Europe/Madrid",
  "ES:barcelona": "Europe/Madrid",
  "ES:valencia": "Europe/Madrid",
  "ES:sevilla": "Europe/Madrid",
  "US:los-angeles": "America/Los_Angeles",
  "US:new-york": "America/New_York",
  "US:las-vegas": "America/Los_Angeles",
  "US:miami": "America/New_York",
  "CO:bogota": "America/Bogota",
  "CO:medellin": "America/Bogota",
  "CO:cali": "America/Bogota",
  "CO:barranquilla": "America/Bogota",
};

const COUNTRY_FALLBACK: Record<string, string> = {
  CL: "America/Santiago",
  AR: "America/Argentina/Buenos_Aires",
  MX: "America/Mexico_City",
  ES: "Europe/Madrid",
  US: "America/New_York",
  CO: "America/Bogota",
};

export const DEFAULT_PLAYER_TIMEZONE = "America/Santiago";

/** Browser-reported IANA zone when available. */
export function detectBrowserTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof tz === "string" && tz.length > 0 ? tz : null;
  } catch {
    return null;
  }
}

export function timezoneFromLocation(
  countryId: string | null | undefined,
  cityId: string | null | undefined,
): string | null {
  const official = officialTimezone(countryId, cityId);
  if (official) return official;
  if (countryId && cityId) {
    const hit = CITY_TIMEZONES[`${countryId}:${cityId}`];
    if (hit) return hit;
  }
  if (countryId && COUNTRY_FALLBACK[countryId]) return COUNTRY_FALLBACK[countryId]!;
  return null;
}

/**
 * Prefer browser TZ; fall back to country+city mapping; then Santiago.
 */
export function resolvePlayerTimezone(input: {
  browserTz?: string | null;
  countryId?: string | null;
  cityId?: string | null;
  existing?: string | null;
}): string {
  if (input.existing && input.existing.trim()) return input.existing.trim();
  if (input.browserTz && input.browserTz.trim()) return input.browserTz.trim();
  return (
    timezoneFromLocation(input.countryId, input.cityId) ?? DEFAULT_PLAYER_TIMEZONE
  );
}

/** Calendar date YYYY-MM-DD in an IANA timezone. */
export function localDateInTimezone(
  now: Date,
  timeZone: string,
): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
    const y = parts.find((p) => p.type === "year")?.value;
    const m = parts.find((p) => p.type === "month")?.value;
    const d = parts.find((p) => p.type === "day")?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    /* invalid TZ → UTC fallback below */
  }
  return now.toISOString().slice(0, 10);
}

function deltasOf(
  list: DayLogBoxerEntry["skillDeltas"] | undefined,
): TrainDeltaLine[] {
  return (list ?? []).map((d) => ({ id: d.id, from: d.from, to: d.to }));
}

export function trainBoxerReportFromDayLog(
  entry: DayLogBoxerEntry,
): TrainBoxerReport | null {
  if ((entry.status ?? "trained") !== "trained") return null;
  const skillDeltas = deltasOf(entry.skillDeltas);
  const statDeltas = deltasOf(entry.statDeltas);
  const aptitudeDeltas = deltasOf(entry.aptitudeDeltas);
  if (
    skillDeltas.length === 0 &&
    statDeltas.length === 0 &&
    aptitudeDeltas.length === 0 &&
    entry.sessions.length === 0
  ) {
    return null;
  }
  return {
    boxerId: entry.boxerId,
    boxerName: entry.boxerName,
    sessions: [...entry.sessions],
    skillDeltas,
    statDeltas,
    aptitudeDeltas,
  };
}

export type PendingTrainMail = {
  /** Real local date when the training was queued. */
  queuedLocalDate: string;
  gameDate?: string;
  boxers: TrainBoxerReport[];
};

/**
 * Merge new trained lines into the pending daily digest (same boxer replaces).
 */
export function queueTrainReports(
  pending: PendingTrainMail | null | undefined,
  boxers: readonly TrainBoxerReport[],
  queuedLocalDate: string,
  gameDate?: string,
): PendingTrainMail | null {
  if (boxers.length === 0) return pending ?? null;
  const base: PendingTrainMail = pending ?? {
    queuedLocalDate,
    boxers: [],
    ...(gameDate ? { gameDate } : {}),
  };
  const byId = new Map(base.boxers.map((b) => [b.boxerId, b] as const));
  for (const b of boxers) byId.set(b.boxerId, b);
  return {
    queuedLocalDate: base.queuedLocalDate,
    ...(gameDate || base.gameDate
      ? { gameDate: gameDate ?? base.gameDate }
      : {}),
    boxers: [...byId.values()],
  };
}

/**
 * True when a pending digest may be mailed: local calendar day advanced
 * past the queue day (i.e. after midnight in the player timezone).
 */
export function canFlushDailyTrainMail(
  pending: PendingTrainMail | null | undefined,
  localDate: string,
  lastDailyTrainMailOn: string | null | undefined,
): boolean {
  if (!pending || pending.boxers.length === 0) return false;
  if (lastDailyTrainMailOn === localDate) return false;
  return localDate > pending.queuedLocalDate;
}
