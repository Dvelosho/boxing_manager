import { useCallback, useEffect, useRef, useState } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { useMatchStore } from "../stores/matchStore";
import { haptic } from "../utils/haptic";
import {
  GETUP_SLOWMO_FACTOR,
  PLAYBACK_STATE_HZ,
  ROUND_BREAK_MS,
} from "../config/fightTiming";
import { downCountAt, downHoldMs, downSequenceAt, isSlowMoAt, type DownCountState } from "../utils/downCount";
import {
  eventHoldMs,
  fightEndSeekIndex,
  nextRoundSeekIndex,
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

export type DownCount = DownCountState;

/**
 * Drives match playback from an event log.
 * Each event is held for `eventHoldMs` (scaled by speed); after a `round_end`
 * followed by another round, playback rests for `ROUND_BREAK_MS` (scaled by
 * speed) and can be skipped with `skipRest`.
 * While a boxer is down the fight waits on the knockdown: the referee count
 * (`down`) runs between the knockdown and the get-up, one vibration per number,
 * and after a get-up playback runs in slow motion for a couple of events.
 * Pixi render loop stays on rAF separately.
 */
export function useMatch(eventLog: GameEvent[], onComplete?: () => void) {
  const setEventLog = useMatchStore((s) => s.setEventLog);
  const playing = useMatchStore((s) => s.playing);
  const speed = useMatchStore((s) => s.speed);
  const rawSeekIndex = useMatchStore((s) => s.seekIndex);
  const seekIndex =
    eventLog.length === 0
      ? 0
      : Math.min(Math.max(0, rawSeekIndex), eventLog.length - 1);
  const setSeekIndex = useMatchStore((s) => s.setSeekIndex);
  const completed = useRef(false);
  /** Keep latest callback without tearing down the rAF loop on identity churn. */
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  /** Elapsed base-ms (speed ×1 time) on the current event / break. */
  const elapsed = useRef({ index: -1, ms: 0 });
  const countRef = useRef({ seq: -1, count: 0 });
  const skipRequested = useRef(false);
  const [restElapsedMs, setRestElapsedMs] = useState({ index: -1, ms: 0 });
  const [countAt, setCountAt] = useState({ index: -1, count: 0 });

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
      const seq = downSequenceAt(eventLog, seekIndex);
      if (!seq || seq.start === seekIndex) countRef.current = { seq: -1, count: 0 };
    }

    let raf = 0;
    let last = performance.now();
    let lastStateUpdate = last;

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      const slow = isSlowMoAt(eventLog, seekIndex) ? GETUP_SLOWMO_FACTOR : 1;
      elapsed.current.ms += dt * speed * slow;

      const info = roundBreakAt(eventLog, seekIndex);
      const holdMs = info
        ? ROUND_BREAK_MS
        : (downHoldMs(eventLog, seekIndex) ?? eventHoldMs(eventLog[seekIndex]));

      const counting = downCountAt(eventLog, seekIndex, elapsed.current.ms);
      if (counting && !counting.settled) {
        const prev = countRef.current;
        const sameCount = prev.seq === counting.seq.start;
        if (!sameCount || counting.count !== prev.count) {
          countRef.current = { seq: counting.seq.start, count: counting.count };
          setCountAt({ index: seekIndex, count: counting.count });
          if (sameCount ? counting.count > prev.count : counting.count > 0) haptic("count");
        }
      }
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
          onCompleteRef.current?.();
        }
        return;
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, seekIndex, eventLog, setSeekIndex]);

  const down = downCountAt(eventLog, seekIndex, 0);
  const downState: DownCountState | null = down
    ? {
        ...down,
        count: countAt.index === seekIndex ? Math.max(countAt.count, down.count) : down.count,
      }
    : null;

  const skipRest = useCallback(() => {
    skipRequested.current = true;
    if (!playing) {
      useMatchStore.getState().setPlaying(true);
    }
  }, [playing]);

  /** Jump to the next round_start (or fight end if this is the last round). */
  const skipToNextRound = useCallback(() => {
    if (eventLog.length === 0) return;
    skipRequested.current = false;
    setSeekIndex(nextRoundSeekIndex(eventLog, seekIndex));
    if (!playing) useMatchStore.getState().setPlaying(true);
  }, [eventLog, playing, seekIndex, setSeekIndex]);

  /** Jump to the last event and finish the fight as soon as the hold elapses. */
  const skipToFightEnd = useCallback(() => {
    if (eventLog.length === 0) return;
    setSeekIndex(fightEndSeekIndex(eventLog));
    skipRequested.current = true;
    if (!playing) useMatchStore.getState().setPlaying(true);
  }, [eventLog, playing, setSeekIndex]);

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
    skipToNextRound,
    skipToFightEnd,
    down: downState,
    slowMo: isSlowMoAt(eventLog, seekIndex),
  };
}
