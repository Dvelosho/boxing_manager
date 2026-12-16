import { useEffect, useState, useSyncExternalStore } from "react";
import {
  authoritativeServerDateIso,
  authoritativeServerHm,
  canUseServerClockForGates,
  getServerClockError,
  getServerClockStatus,
  SERVER_CLOCK_REFRESH_MS,
  subscribeServerClock,
  syncServerClock,
  type ServerClockStatus,
} from "../lib/serverClock";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";

export type ServerClockView = {
  hm: string;
  dateIso: string;
  tz: typeof SERVER_TIMEZONE;
  status: ServerClockStatus;
  gatesReady: boolean;
  error: string | null;
};

function readView(): ServerClockView {
  return {
    hm: authoritativeServerHm(),
    dateIso: authoritativeServerDateIso(),
    tz: SERVER_TIMEZONE,
    status: getServerClockStatus(),
    gatesReady: canUseServerClockForGates(),
    error: getServerClockError(),
  };
}

/**
 * Subscribes to server-clock offset updates and ticks the displayed HH:MM.
 * Kicks off sync on mount and every refresh interval.
 */
export function useServerClock(tickMs = 30_000): ServerClockView {
  // Snapshot must be a stable primitive — a fresh object each getSnapshot
  // call would infinite-loop React's useSyncExternalStore.
  const version = useSyncExternalStore(
    subscribeServerClock,
    () => getServerClockStatus() + String(canUseServerClockForGates()),
    () => "ssr",
  );

  const [view, setView] = useState<ServerClockView>(readView);

  useEffect(() => {
    void syncServerClock();
    const refresh = window.setInterval(() => {
      void syncServerClock({ force: true });
    }, SERVER_CLOCK_REFRESH_MS);
    return () => window.clearInterval(refresh);
  }, []);

  useEffect(() => {
    const tick = () => setView(readView());
    tick();
    const id = window.setInterval(tick, tickMs);
    return () => window.clearInterval(id);
  }, [tickMs, version]);

  return view;
}
