import { useEffect, useRef } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { useMatchStore } from "../stores/matchStore";
import { haptic } from "../utils/haptic";

const STATE_HZ = 10;
const STATE_MS = 1000 / STATE_HZ;

/**
 * Drives match playback from an event log at ≤10Hz React updates.
 * Pixi render loop stays on rAF separately.
 */
export function useMatch(eventLog: GameEvent[], onComplete?: () => void) {
  const setEventLog = useMatchStore((s) => s.setEventLog);
  const playing = useMatchStore((s) => s.playing);
  const speed = useMatchStore((s) => s.speed);
  const seekIndex = useMatchStore((s) => s.seekIndex);
  const setSeekIndex = useMatchStore((s) => s.setSeekIndex);
  const lastUpdate = useRef(0);
  const completed = useRef(false);

  useEffect(() => {
    setEventLog(eventLog);
    completed.current = false;
  }, [eventLog, setEventLog]);

  useEffect(() => {
    if (!playing || eventLog.length === 0) return;

    let raf = 0;
    let acc = 0;
    let last = performance.now();

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      acc += dt * speed;

      if (acc >= STATE_MS) {
        acc = 0;
        if (now - lastUpdate.current >= STATE_MS - 1) {
          lastUpdate.current = now;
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
          } else if (!completed.current) {
            completed.current = true;
            onComplete?.();
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, speed, seekIndex, eventLog, setSeekIndex, onComplete]);

  return {
    playing,
    speed,
    seekIndex,
    currentEvent: eventLog[seekIndex] ?? null,
    progress: eventLog.length ? seekIndex / (eventLog.length - 1 || 1) : 0,
  };
}
