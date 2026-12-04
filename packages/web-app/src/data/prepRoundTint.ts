/** Subtle distinct background tints for fight prep, keyed by 1-based round. */
const ROUND_TINTS_HSL = [
  "210 45% 18%", // 1 blue
  "175 40% 16%", // 2 teal
  "145 38% 15%", // 3 green
  "85 35% 15%", // 4 chartreuse
  "45 42% 16%", // 5 amber
  "28 45% 16%", // 6 orange
  "5 42% 17%", // 7 vermilion
  "340 38% 17%", // 8 rose
  "300 32% 17%", // 9 magenta
  "265 35% 18%", // 10 violet
  "235 38% 18%", // 11 indigo
  "195 40% 16%", // 12 cyan
] as const;

/** Max rounds supported by prep tint palette (matches store cap). */
export const PREP_ROUND_TINT_COUNT = ROUND_TINTS_HSL.length;

/**
 * Background color for the prep panel from the Round section downward.
 * Cycles the 12-hue palette if round exceeds the table (defensive).
 */
export function prepRoundTintBackground(round: number): string {
  const n = Math.max(1, Math.floor(round));
  const idx = (n - 1) % PREP_ROUND_TINT_COUNT;
  return `hsl(${ROUND_TINTS_HSL[idx]} / 0.55)`;
}

/** Stable test/CSS token for the active round tint. */
export function prepRoundTintToken(round: number): string {
  const n = Math.max(1, Math.floor(round));
  return `round-${((n - 1) % PREP_ROUND_TINT_COUNT) + 1}`;
}
