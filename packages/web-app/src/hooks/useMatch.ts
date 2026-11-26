import { useCallback, useEffect, useRef, useState } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { useMatchStore } from "../stores/matchStore";
import { haptic } from "../utils/haptic";
import { PLAYBACK_STATE_HZ, ROUND_BREAK_MS } from "../config/fightTiming";
import {
  eventHoldMs,
  roundBreakAt,
  type RoundBreakInfo,
} from "../utils/playbackTiming";

const STATE_MS = 1000 / PLAYBACK_STATE_HZ;

export type RoundRest = RoundBreakInfo & {
  /** Real ms left in the break at the current speed. */
  remainingMs: number;
  /** Total real ms of this break at the current speed. */
  totalMs: number;
};

/**
 * Drives match playback from an event log.
 * Each event is held for `eventHoldMs` (scaled by speed); after a `round_end`
 * followed by another round, playback rests for `ROUND_BREAK_MS` (scaled by
 * speed) and can be skipped with `skipRest`.
 * Pixi render loop stays on rAF separately.
 */
export function useMatch(eventLog: GameEvent[], onComplete?: () => void) {
  const setEventLog = useMatchStore((s) => s.setEventLog);
  const playing = useMatchStore((s) => s.playing);
  const speed = useMatchStore((s) => s.speed);
  const seekIndex = useMatchStore((s) => s.seekIndex);
  const setSeekIndex = useMatchStore((s) => s.setSeekIndex);
  const completed = useRef(false);
  /** Elapsed base-ms (speed ×1 time) on the current event / break. */
  const elapsed = useRef({ index: -1, ms: 0 });
  const skipRequested = useRef(false);
  const [restElapsedMs, setRestElapsedMs] = useState({ index: -1, ms: 0 });

  useEffect(() => {
    setEventLog(eventLog);
    completed.current = false;
  }, [eventLog, setEventLog]);

  const roundBreak = roundBreakAt(eventLog, seekIndex);
  const breakKey = roundBreak ? seekIndex : null;

  useEffect(() => {
    if (!playing || eventLog.length === 0) return;

    if (elapsed.current.index !== seekIndex) {
      elapsed.current = { index: seekIndex, ms: 0 };
      skipRequested.current = false;
    }

    let raf = 0;
    let last = performance.now();
    let lastStateUpdate = last;

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      elapsed.current.ms += dt * speed;

      const info = roundBreakAt(eventLog, seekIndex);
      const holdMs = info ? ROUND_BREAK_MS : eventHoldMs(eventLog[seekIndex]);
      const ready = skipRequested.current || elapsed.current.ms >= holdMs;

      if (info && now - lastStateUpdate >= STATE_MS) {
        lastStateUpdate = now;
        setRestElapsedMs({ index: seekIndex, ms: elapsed.current.ms });
      }

      if (ready) {
        skipRequested.current = false;
        const next = Math.min(seekIndex + 1, eventLog.length - 1);
        if (next !== seekIndex) {
          const ev = eventLog[next];
          if (ev) {
            if (ev.highlight === "knockdown" || ev.type === "KNOCKDOWN") {
              haptic("knockdown");
            } else if (ev.type === "KO" || ev.type === "TKO") {
              haptic("ko");
            } else if (
              ev.highlight === "critical" ||
              ev.highlight === "epic" ||
              ev.highlight === "major"
            ) {
              haptic("impact");
            }
          }
          setSeekIndex(next);
          return;
        }
        if (!completed.current) {
          completed.current = true;
          onComplete?.();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, seekIndex, eventLog, setSeekIndex, onComplete]);

  const skipRest = useCallback(() => {
    skipRequested.current = true;
    if (!playing) {
      useMatchStore.getState().setPlaying(true);
    }
  }, [playing]);

  let rest: RoundRest | null = null;
  if (roundBreak && breakKey !== null) {
    const elapsedMs =
      restElapsedMs.index === breakKey ? restElapsedMs.ms : 0;
    const totalMs = ROUND_BREAK_MS / speed;
    rest = {
      ...roundBreak,
      totalMs,
      remainingMs: Math.max(0, (ROUND_BREAK_MS - elapsedMs) / speed),
    };
  }

  return {
    playing,
    speed,
    seekIndex,
    currentEvent: eventLog[seekIndex] ?? null,
    progress: eventLog.length ? seekIndex / (eventLog.length - 1 || 1) : 0,
    rest,
    skipRest,
  };
}
