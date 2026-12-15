import type { ReactNode } from "react";
import { COUNT_ZOOM_MS, COUNT_ZOOM_STEP } from "../../config/fightTiming";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import type { Side } from "../../utils/corners";
import { FOCUS_ORIGIN } from "./StreakZoom";

type Props = {
  /** Boxer on the canvas; null when nobody is down (no zoom). */
  side: Side | null;
  /** Number the referee is at: one more step of push-in per second counted. */
  count: number;
  speed: number;
  /** Off with reduced motion or in-app fight FX off (default: follow OS). */
  enabled?: boolean;
  children: ReactNode;
};

/** Camera scale for a count: 1 with no count, then one step per number. */
export function countZoomScale(count: number): number {
  return 1 + Math.max(0, count) * COUNT_ZOOM_STEP;
}

/**
 * Slow push-in towards the boxer on the canvas, one small step for every
 * second of the count; it eases back to normal when he stands. The children
 * are never remounted. Skipped with prefers-reduced-motion.
 */
export function CountZoom({ side, count, speed, enabled, children }: Props) {
  const reduced = usePrefersReducedMotion();
  const allow = enabled ?? !reduced;
  const active = side !== null && count > 0 && allow && !reduced;
  const scale = active ? countZoomScale(count) : 1;
  const durationMs = Math.round(COUNT_ZOOM_MS / speed);
  return (
    <div
      data-testid="count-zoom"
      data-count-zoom={active ? scale.toFixed(3) : undefined}
      data-count-zoom-side={active ? (side ?? undefined) : undefined}
      data-count-zoom-ms={active ? durationMs : undefined}
      style={{
        transform: scale === 1 ? undefined : `scale(${scale})`,
        transformOrigin: side ? FOCUS_ORIGIN[side] : "50% 62%",
        transition: `transform ${durationMs}ms ease-out`,
      }}
    >
      {children}
    </div>
  );
}
