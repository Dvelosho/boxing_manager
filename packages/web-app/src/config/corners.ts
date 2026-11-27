/** Fight corners: boxer A (left, "Tú") fights from blue, boxer B from red. */
export type Corner = "red" | "blue";
export type CornerOrNeutral = Corner | "neutral";

export type CornerPalette = {
  label: string;
  /** Readable text colour on the dark UI (≥ 4.5:1 on UI_BACKGROUND). */
  text: string;
  /** Solid colour for bars and markers. */
  solid: string;
  /** Translucent tint for log entries. */
  tint: string;
  /** Pixi 0xRRGGBB for canvas labels. */
  pixi: number;
};

export const CORNER_PALETTE: Record<CornerOrNeutral, CornerPalette> = {
  blue: {
    label: "Esquina azul",
    text: "#6cb4ff",
    solid: "#1565c0",
    tint: "rgba(21, 101, 192, 0.38)",
    pixi: 0x6cb4ff,
  },
  red: {
    label: "Esquina roja",
    text: "#ff7a7a",
    solid: "#d32f2f",
    tint: "rgba(211, 47, 47, 0.38)",
    pixi: 0xff7a7a,
  },
  neutral: {
    label: "Neutral",
    text: "#f5f5f7",
    solid: "#a0a0b0",
    tint: "rgba(0, 0, 0, 0.7)",
    pixi: 0xffffff,
  },
};

/** Darkest backdrop the narrator sits on (app background). */
export const UI_BACKGROUND = "#0f0f14";

export const FIGHTER_CORNER: { a: Corner; b: Corner } = { a: "blue", b: "red" };
