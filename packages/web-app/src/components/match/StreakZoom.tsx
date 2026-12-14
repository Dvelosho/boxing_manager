import { useEffect, useRef, type ReactNode } from "react";
import { STREAK_ZOOM_MS, STREAK_ZOOM_SCALE } from "../../config/fightTiming";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import type { HitStreak } from "../../utils/hitStreak";

/** Horizontal focus of each boxer in the ring canvas (see PixiRenderer). */
export const FOCUS_ORIGIN = { a: "32% 62%", b: "68% 62%" } as const;

type Props = {
  /** Streak ending at the current event, or null for no zoom. */
  streak: HitStreak | null;
  /** Changes with every event so the push-in restarts for each hit. */
  eventKey: number;
  speed: number;
  /** Off with reduced motion or in-app fight FX off (default: follow OS). */
  enabled?: boolean;
  children: ReactNode;
};

/**
 * Soft push-in towards the boxer who just landed consecutive hits, then back
 * to normal. Duration is STREAK_ZOOM_MS / speed, always shorter than the
 * event hold, so the pacing of the fight is untouched. Skipped entirely with
 * prefers-reduced-motion. The children are never remounted (the Pixi canvas
 * must survive); the effect only animates the wrapper's transform.
 */
export function StreakZoom({ streak, eventKey, speed, enabled, children }: Props) {
  const reduced = usePrefersReducedMotion();
  const allow = enabled ?? !reduced;
  const ref = useRef<HTMLDivElement>(null);
  const active = streak !== null && allow && !reduced;
  const side = active && streak ? streak.side : null;
  const durationMs = Math.round(STREAK_ZOOM_MS / speed);

  useEffect(() => {
    const el = ref.current;
    if (!el || !side || typeof el.animate !== "function") return;
    const animation = el.animate(
      [
        { transform: "scale(1)", offset: 0 },
        { transform: `scale(${STREAK_ZOOM_SCALE})`, offset: 0.35 },
        { transform: `scale(${STREAK_ZOOM_SCALE})`, offset: 0.6 },
        { transform: "scale(1)", offset: 1 },
      ],
      { duration: durationMs, easing: "ease-in-out" },
    );
    return () => animation.cancel();
  }, [side, eventKey, durationMs]);

  return (
    <div className="overflow-hidden rounded-sm" data-testid="streak-zoom-frame">
      <div
        ref={ref}
        data-testid="streak-zoom"
        data-zoom-side={side ?? undefined}
        data-zoom-hits={side && streak ? streak.hits : undefined}
        data-zoom-ms={side ? durationMs : undefined}
        style={{
          transformOrigin: side ? FOCUS_ORIGIN[side] : "50% 62%",
          willChange: side ? "transform" : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}
