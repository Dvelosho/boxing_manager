import { useEffect, useState, type ReactNode } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { COMIC_CUT_HOLD_MS } from "../../config/fightTiming";
import { cameraCutForEvent } from "../../utils/cameraCut";
import type { Side } from "../../utils/corners";
import { FOCUS_ORIGIN } from "./StreakZoom";

type Props = {
  event: GameEvent | null;
  /** Changes with every event so the cut restarts. */
  eventKey: number;
  speed: number;
  /** Off with reduced motion or in-app “efectos de pelea: no”. */
  enabled?: boolean;
  children: ReactNode;
};

/**
 * Hard comic close-up on key beats (counter / KD / KO), then snap back.
 * Hold is COMIC_CUT_HOLD_MS / speed — always shorter than the event interval.
 * Children are never remounted (Pixi must survive).
 */
export function FightCameraCut({
  event,
  eventKey,
  speed,
  enabled = true,
  children,
}: Props) {
  const cut = enabled ? cameraCutForEvent(event) : null;
  const [scale, setScale] = useState(1);
  const [side, setSide] = useState<Side | null>(null);
  const holdMs = Math.round(COMIC_CUT_HOLD_MS / Math.max(0.25, speed));

  useEffect(() => {
    if (!cut) {
      setScale(1);
      setSide(null);
      return;
    }
    setSide(cut.side);
    setScale(cut.scale);
    const t = window.setTimeout(() => setScale(1), holdMs);
    return () => window.clearTimeout(t);
  }, [cut?.side, cut?.scale, eventKey, holdMs]);

  const active = scale > 1.001 && side !== null;

  return (
    <div className="overflow-hidden rounded-sm" data-testid="fight-camera-frame">
      <div
        data-testid="fight-camera-cut"
        data-cut-side={active ? side ?? undefined : undefined}
        data-cut-scale={active ? scale.toFixed(2) : undefined}
        data-cut-ms={active ? holdMs : undefined}
        style={{
          transform: active ? `scale(${scale})` : undefined,
          transformOrigin: side ? FOCUS_ORIGIN[side] : "50% 62%",
          // Hard cut: no easing in or out.
          transition: "none",
          willChange: active ? "transform" : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}
