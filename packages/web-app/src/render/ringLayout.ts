import type { CombatDistance } from "@boxing-manager/sim-core/types";
import type { Side } from "../utils/corners";

/** Feet line of both boxers (fraction of the canvas height). */
export const GROUND_Y = 0.72;

/** Height of a standing boxer drawn from art (fraction of the canvas height). */
export const FIGURE_HEIGHT = 0.5;

/** Canvas height the procedural figure's pixel sizes were designed for. */
export const PROCEDURAL_REF_HEIGHT = 201;

/**
 * Horizontal position of each boxer's feet (fraction of the width) for the
 * ring distance. `mid` keeps the historic 32% / 68% that the zoom focus
 * (StreakZoom FOCUS_ORIGIN) aims at.
 */
export const FIGHTER_X: Record<CombatDistance | "clinch", Record<Side, number>> = {
  clinch: { a: 0.43, b: 0.57 },
  close: { a: 0.38, b: 0.62 },
  mid: { a: 0.32, b: 0.68 },
  long: { a: 0.26, b: 0.74 },
};

export function fighterTargetX(side: Side, distance: CombatDistance, clinch: boolean): number {
  return FIGHTER_X[clinch ? "clinch" : distance][side];
}

/** Eases `x` towards `target`; `rate` ≥ 1 snaps (reduced motion). */
export function approach(x: number, target: number, rate: number): number {
  if (rate >= 1) return target;
  return x + (target - x) * Math.max(0, rate);
}
