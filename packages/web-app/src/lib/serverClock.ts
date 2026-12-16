/**
 * Authoritative America/Santiago clock via Cloud Function `getServerNow`.
 * Caches `offsetMs = serverNow - Date.now()` and revalidates periodically.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  SERVER_TIMEZONE,
  serverClockHm,
  serverDateIso,
} from "@boxing-manager/sim-core/serverTime";
import { getFirebaseApp, isFirebaseConfigured } from "./firebase";

export type ServerNowPayload = {
  nowIso: string;
  tz: string;
  dateIso: string;
  hm: string;
  engineVersion: number;
  engineVersionMin: number;
  maintenance: boolean;
};

/** How often to refresh the offset while the app is open. */
export const SERVER_CLOCK_REFRESH_MS = 5 * 60 * 1000;

let offsetMs: number | null = null;
let lastSyncAtMs = 0;
let lastPayload: ServerNowPayload | null = null;
let lastError: string | null = null;
let syncPromise: Promise<boolean> | null = null;

export type ServerClockStatus =
  | "idle"
  | "syncing"
  | "ready"
  | "error"
  | "local";

type Listener = () => void;
const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeServerClock(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * When Firebase is configured (and not demo auth), velada gates require a sync.
 * Demo / unconfigured builds keep using the device clock in Santiago.
 */
export function serverClockEnforced(): boolean {
  if (import.meta.env.VITE_DEMO_AUTH === "1") return false;
  return isFirebaseConfigured();
}

export function isServerClockSynced(): boolean {
  return offsetMs !== null;
}

export function getServerClockOffsetMs(): number | null {
  return offsetMs;
}

export function getLastServerNowPayload(): ServerNowPayload | null {
  return lastPayload;
}

export function getServerClockError(): string | null {
  return lastError;
}

export function getServerClockStatus(): ServerClockStatus {
  if (syncPromise) return "syncing";
  if (!serverClockEnforced()) return "local";
  if (offsetMs !== null) return "ready";
  if (lastError) return "error";
  return "idle";
}

/** Instant corresponding to authoritative server time (or device if not synced). */
export function getServerInstant(clientNowMs: number = Date.now()): Date {
  if (offsetMs === null) return new Date(clientNowMs);
  return new Date(clientNowMs + offsetMs);
}

export function authoritativeServerHm(clientNowMs: number = Date.now()): string {
  return serverClockHm(getServerInstant(clientNowMs));
}

export function authoritativeServerDateIso(
  clientNowMs: number = Date.now(),
): string {
  return serverDateIso(getServerInstant(clientNowMs));
}

/** Test helper — inject a known offset without calling Functions. */
export function setServerClockOffsetForTests(
  nextOffsetMs: number | null,
  payload?: ServerNowPayload | null,
): void {
  offsetMs = nextOffsetMs;
  lastSyncAtMs = nextOffsetMs === null ? 0 : Date.now();
  lastPayload = payload ?? null;
  lastError = null;
  emit();
}

export function resetServerClockForTests(): void {
  offsetMs = null;
  lastSyncAtMs = 0;
  lastPayload = null;
  lastError = null;
  syncPromise = null;
  emit();
}

/**
 * Sync offset from `getServerNow`. Returns true when a usable clock is available.
 * On soft failure keeps a previous offset if any.
 */
export async function syncServerClock(opts?: {
  force?: boolean;
}): Promise<boolean> {
  if (!serverClockEnforced()) {
    const alreadyLocal = offsetMs === 0 && lastPayload != null;
    offsetMs = 0;
    lastSyncAtMs = Date.now();
    lastError = null;
    lastPayload = {
      nowIso: new Date().toISOString(),
      tz: SERVER_TIMEZONE,
      dateIso: serverDateIso(),
      hm: serverClockHm(),
      engineVersion: 0,
      engineVersionMin: 0,
      maintenance: false,
    };
    if (!alreadyLocal) emit();
    return true;
  }

  if (
    !opts?.force &&
    offsetMs !== null &&
    Date.now() - lastSyncAtMs < SERVER_CLOCK_REFRESH_MS
  ) {
    return true;
  }

  if (syncPromise) return syncPromise;

  syncPromise = (async () => {
    emit();
    try {
      const functions = getFunctions(getFirebaseApp(), "us-central1");
      const callable = httpsCallable<Record<string, never>, ServerNowPayload>(
        functions,
        "getServerNow",
      );
      const clientBefore = Date.now();
      const result = await callable({});
      const clientAfter = Date.now();
      const data = result.data;
      const serverMs = Date.parse(data.nowIso);
      if (!Number.isFinite(serverMs)) {
        lastError = "Respuesta de hora de servidor inválida.";
        emit();
        return offsetMs !== null;
      }
      const clientMid = clientBefore + (clientAfter - clientBefore) / 2;
      offsetMs = serverMs - clientMid;
      lastSyncAtMs = Date.now();
      lastPayload = data;
      lastError = null;
      emit();
      return true;
    } catch (e) {
      lastError =
        e instanceof Error
          ? e.message
          : "No se pudo obtener la hora del servidor.";
      emit();
      return offsetMs !== null;
    } finally {
      syncPromise = null;
      emit();
    }
  })();

  return syncPromise;
}

/**
 * True when daily velada gates may trust the clock.
 * Enforced mode needs a successful sync; local/demo always ok.
 */
export function canUseServerClockForGates(): boolean {
  if (!serverClockEnforced()) return true;
  return isServerClockSynced();
}
