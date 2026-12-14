/**
 * Face bruise intensity from fight damage taken.
 * Loser always shows some marks; winner stays clean.
 */

export type FaceDamageLevel = 0 | 0.35 | 0.55 | 0.75 | 1;

function totalDamage(map: Record<string, number> | undefined): number {
  if (!map) return 0;
  return Object.values(map).reduce((sum, n) => sum + (Number.isFinite(n) ? n : 0), 0);
}

/** Map raw damage to a discrete intensity for SVG overlays. */
export function faceDamageLevel(
  taken: Record<string, number> | undefined,
  options: { isLoser: boolean },
): FaceDamageLevel {
  const raw = totalDamage(taken);
  // ~30 mild, ~55 mid, ~80 heavy, ~110 max (sim totals vary by bout length).
  let level: FaceDamageLevel = 0;
  if (raw >= 110) level = 1;
  else if (raw >= 80) level = 0.75;
  else if (raw >= 55) level = 0.55;
  else if (raw >= 30) level = 0.35;
  else if (raw > 0) level = 0.35;

  if (options.isLoser) {
    return level === 0 ? 0.35 : level;
  }
  return 0;
}

/** Player / rival damage taken for the result screen. */
export function damageTakenBySide(result: {
  outcome?: "win" | "loss" | "draw";
  damageByMove?: {
    player?: Record<string, number>;
    rival?: Record<string, number>;
  };
}): { player: FaceDamageLevel; rival: FaceDamageLevel } {
  const outcome = result.outcome;
  const playerLoser = outcome === "loss";
  const rivalLoser = outcome === "win";
  return {
    player: faceDamageLevel(result.damageByMove?.rival, { isLoser: playerLoser }),
    rival: faceDamageLevel(result.damageByMove?.player, { isLoser: rivalLoser }),
  };
}
