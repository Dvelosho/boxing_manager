/**
 * Pure mapping: which events get a hard comic camera cut (presentation only).
 * Never invents punches; only reads type / highlight / visuals / target.
 */
import type { GameEvent } from "@boxing-manager/sim-core/types";
import {
  COMIC_CUT_SCALE_COUNTER,
  COMIC_CUT_SCALE_KD,
  COMIC_CUT_SCALE_KO,
} from "../config/fightTiming";
import {
  DEFAULT_FIGHTER_IDS,
  sideOfFighter,
  type FighterIds,
  type Side,
} from "./corners";
import { visualsOf } from "./fightPlayback";

export type CameraCut = {
  /** Focus side on the ring. */
  side: Side;
  /** CSS scale (>1). */
  scale: number;
};

/**
 * Hard cut for KO, knockdown, counter, or epic/critical landed punch.
 * Returns null when the event should keep the default framing.
 */
export function cameraCutForEvent(
  event: Pick<GameEvent, "type" | "target" | "data" | "highlight"> | null | undefined,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): CameraCut | null {
  if (!event) return null;
  const target = sideOfFighter(event.target, ids);

  if ((event.type === "KO" || event.type === "TKO") && target) {
    return { side: target, scale: COMIC_CUT_SCALE_KO };
  }
  if (event.type === "KNOCKDOWN" && target) {
    return { side: target, scale: COMIC_CUT_SCALE_KD };
  }

  const visuals = visualsOf(event);
  const isCounter =
    event.type === "COUNTER_HIT" ||
    visuals.some((v) => v.kind === "counter");

  if (event.type === "COUNTER_HIT" && target) {
    return { side: target, scale: COMIC_CUT_SCALE_COUNTER };
  }
  if (event.type === "punch_landed" && target) {
    if (isCounter) return { side: target, scale: COMIC_CUT_SCALE_COUNTER };
    if (event.highlight === "epic" || event.highlight === "critical") {
      return { side: target, scale: COMIC_CUT_SCALE_COUNTER };
    }
  }
  return null;
}
