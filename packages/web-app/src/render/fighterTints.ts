/**
 * Colours the renderer multiplies over the light-grey art layers. Blue corner
 * = boxer A, red corner = boxer B (config/corners.ts).
 */
import { CORNER_PALETTE, FIGHTER_CORNER, type Corner } from "../config/corners";
import type { Side } from "../utils/corners";
import type { LayerTint } from "./artContract";

/** Skin until boxers carry an appearance (same tone as the old figure's head). */
export const DEFAULT_SKIN = 0xf0d0a0;
export const DEFAULT_HAIR = 0x2b1d14;
const SHOES = 0xf2f2f2;

const TRUNKS: Record<Corner, number> = { blue: 0x0d3c78, red: 0x8e1b1b };

function hex(color: string): number {
  return Number.parseInt(color.replace("#", ""), 16);
}

/** Solid corner colour of a boxer as 0xRRGGBB. */
export function cornerColor(side: Side): number {
  return hex(CORNER_PALETTE[FIGHTER_CORNER[side]].solid);
}

/** Tint for a layer role, or white (no change) for untinted layers. */
export function layerTint(role: LayerTint, side: Side): number {
  switch (role) {
    case "skin":
      return DEFAULT_SKIN;
    case "corner":
      return cornerColor(side);
    case "trunks":
      return TRUNKS[FIGHTER_CORNER[side]];
    case "shoes":
      return SHOES;
    case "hair":
      return DEFAULT_HAIR;
    default:
      return 0xffffff;
  }
}

/** Mixes a tint towards white by `amount` 0–1 (hit flash on tinted art). */
export function towardsWhite(color: number, amount: number): number {
  const a = Math.min(1, Math.max(0, amount));
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const mix = (c: number) => Math.round(c + (255 - c) * a);
  return (mix(r) << 16) | (mix(g) << 8) | mix(b);
}
