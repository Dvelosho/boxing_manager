import { tuningCatalog } from "./catalog.js";
import { skillMultipliers } from "./skills.js";
import type { Action, FighterState } from "./types.js";

export type EnergyCostOptions = {
  /** Phase energyCostMod (default 1). */
  phaseEnergyCostMod?: number;
  /** Extra factor from phase events (default 1). */
  energyCostFactor?: number;
};

/**
 * Effective energy cost for an action.
 * Applies skillCurve costMult, vitality term, phase mod, and event factor.
 */
export function calculateEnergyCost(
  action: Action,
  fighter: FighterState,
  options: EnergyCostOptions = {},
): number {
  const base = action.cost ?? 0;
  if (base <= 0) return 0;

  const formula = tuningCatalog.formulas.energyCost ?? {
    vitalityCoefficient: 0.3,
    skillReduction: 0.4,
    floor: 0.35,
  };

  const skill = action.skill ?? 50;
  const vit = fighter.primaries?.vitalidad ?? 50;
  const curve = skillMultipliers(skill);

  // Legacy vitality reduction still applies; skill curve owns skill cost scaling.
  let mult = curve.costMult - (vit / 100) * formula.vitalityCoefficient;
  mult = Math.max(formula.floor, mult);

  mult *= options.phaseEnergyCostMod ?? 1;
  mult *= options.energyCostFactor ?? 1;

  if (action.category === "footwork" || action.distanceDelta) {
    mult *= tuningCatalog.distance?.footworkEnergyScale ?? 1;
  }

  return base * mult;
}
