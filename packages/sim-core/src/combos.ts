import { getCatalogAction } from "./catalog.js";
import {
  isDistanceValidForAction,
  normalizeDistance,
  type DistanceInput,
} from "./distance.js";
import { ritmoCombosConfig, type ComboDef } from "./ritmo.js";
import { skillMultipliers } from "./skills.js";
import type { FighterProfile } from "./types.js";

export type { ComboDef } from "./ritmo.js";

/** Anything that carries move skills + combos skill (profile or fight state). */
export type ComboSkillSource = {
  skills: Record<string, number>;
  combosSkill: number;
  learnedCombos?: readonly string[];
  /** Fighting style id; exclusive combos need a matching one. */
  style?: string;
};

export type ComboModifiers = {
  /** Added to hit probability of each combo punch. */
  accuracyBonus: number;
  /** combos-skill curve multiplier on hit probability. */
  accuracyMult: number;
  /** (1 + bonus.damage) × combos-skill damage curve. */
  damageMult: number;
  /** (1 − staminaDiscount) × combos-skill cost curve, per punch. */
  energyFactor: number;
};

export function listCombos(): ComboDef[] {
  return ritmoCombosConfig.combos.catalog;
}

export function getCombo(id: string): ComboDef | undefined {
  return listCombos().find((c) => c.id === id);
}

/** Every distinct punch id used by the combo catalog. */
export function comboPunchIds(): string[] {
  return [...new Set(listCombos().flatMap((c) => c.punches))];
}

/** Combo restricted to some styles (empty `styles` = common). */
export function isExclusiveCombo(combo: ComboDef): boolean {
  return combo.styles.length > 0;
}

/** Common combos are open to every style; exclusives only to their listed styles. */
export function isComboAllowedForStyle(
  combo: ComboDef,
  style: string | undefined,
): boolean {
  return !isExclusiveCombo(combo) || (!!style && combo.styles.includes(style));
}

/** Human-readable unmet requirements (empty = requirements met). */
export function comboRequirementGaps(
  combo: ComboDef,
  source: ComboSkillSource,
): string[] {
  const gaps: string[] = [];
  if (!isComboAllowedForStyle(combo, source.style)) {
    gaps.push(`Combo exclusivo de ${combo.styles.join("/")}`);
  }
  for (const [punch, min] of Object.entries(combo.requirements.punchSkill)) {
    if ((source.skills[punch] ?? 0) < min) {
      gaps.push(`Requiere ${punch} a ${min}`);
    }
  }
  if (source.combosSkill < combo.requirements.combosSkill) {
    gaps.push(`Requiere combos a ${combo.requirements.combosSkill}`);
  }
  return gaps;
}

export function meetsComboRequirements(
  combo: ComboDef,
  source: ComboSkillSource,
): boolean {
  return comboRequirementGaps(combo, source).length === 0;
}

/** Learned, style allowed and requirements met. */
export function isComboAvailable(
  comboId: string,
  source: ComboSkillSource,
): boolean {
  const combo = getCombo(comboId);
  if (!combo) return false;
  if (!(source.learnedCombos ?? []).includes(comboId)) return false;
  return meetsComboRequirements(combo, source);
}

export function availableCombos(source: ComboSkillSource): ComboDef[] {
  return listCombos().filter((c) => isComboAvailable(c.id, source));
}

/** Combos the boxer could learn now (not learned yet, requirements met) — for training. */
export function learnableCombos(source: ComboSkillSource): ComboDef[] {
  const learned = source.learnedCombos ?? [];
  return listCombos().filter(
    (c) => !learned.includes(c.id) && meetsComboRequirements(c, source),
  );
}

export type LearnComboResult =
  | { ok: true; profile: FighterProfile }
  | { ok: false; profile: FighterProfile; reason: string };

/** Add a combo to `learnedCombos` if it is learnable. Never mutates the input. */
export function learnCombo(
  profile: FighterProfile,
  comboId: string,
): LearnComboResult {
  const combo = getCombo(comboId);
  if (!combo) return { ok: false, profile, reason: "Combo desconocido" };
  if (profile.learnedCombos.includes(comboId)) {
    return { ok: false, profile, reason: "Combo ya aprendido" };
  }
  const gaps = comboRequirementGaps(combo, profile);
  if (gaps.length > 0) return { ok: false, profile, reason: gaps[0]! };
  return {
    ok: true,
    profile: { ...profile, learnedCombos: [...profile.learnedCombos, comboId] },
  };
}

/**
 * Combos a new boxer starts with: every punch is one of the boxer's starting
 * moves (keys of `skills`) and the requirements are met.
 */
export function starterCombos(
  skills: Record<string, number>,
  combosSkill = ritmoCombosConfig.combos.starterCombosSkill,
  style?: string,
): string[] {
  const moves = new Set(Object.keys(skills));
  return listCombos()
    .filter(
      (c) =>
        c.punches.every((p) => moves.has(p)) &&
        meetsComboRequirements(c, {
          skills,
          combosSkill,
          ...(style !== undefined ? { style } : {}),
        }),
    )
    .map((c) => c.id);
}

/** Combo allowed at this distance and every punch reaches from here. */
export function isComboValidAtDistance(
  combo: ComboDef,
  distance: DistanceInput,
): boolean {
  const d = normalizeDistance(distance);
  if (!combo.validDistances.includes(d)) return false;
  return combo.punches.every((p) =>
    isDistanceValidForAction(getCatalogAction(p)?.validDistances, d),
  );
}

export function comboModifiers(
  combo: ComboDef,
  combosSkill: number,
): ComboModifiers {
  const curve = skillMultipliers(combosSkill);
  return {
    accuracyBonus: combo.bonus.accuracy,
    accuracyMult: curve.accuracyMult,
    damageMult: (1 + combo.bonus.damage) * curve.damageMult,
    energyFactor: (1 - combo.bonus.staminaDiscount) * curve.costMult,
  };
}
