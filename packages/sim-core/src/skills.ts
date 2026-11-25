import { tuningCatalog } from "./catalog.js";

export type SkillMultipliers = {
  accuracyMult: number;
  damageMult: number;
  costMult: number;
};

type SkillCurveTuning = {
  pivot: number;
  below: {
    accuracyMin: number;
    damageMin: number;
    costMax: number;
  };
  above: {
    damageBonusMax: number;
    costReductionMax: number;
    accuracyBonusMax: number;
  };
};

const DEFAULT_CURVE: SkillCurveTuning = {
  pivot: 20,
  below: {
    accuracyMin: 0.85,
    damageMin: 0.85,
    costMax: 1.15,
  },
  above: {
    damageBonusMax: 0.25,
    costReductionMax: 0.15,
    accuracyBonusMax: 0.1,
  },
};

function clampSkill(skill: number): number {
  if (!Number.isFinite(skill)) return 0;
  return Math.min(100, Math.max(0, skill));
}

function curveTuning(): SkillCurveTuning {
  const raw = tuningCatalog.formulas.skillCurve;
  if (!raw) return DEFAULT_CURVE;
  return {
    pivot: raw.pivot ?? DEFAULT_CURVE.pivot,
    below: {
      accuracyMin: raw.below?.accuracyMin ?? DEFAULT_CURVE.below.accuracyMin,
      damageMin: raw.below?.damageMin ?? DEFAULT_CURVE.below.damageMin,
      costMax: raw.below?.costMax ?? DEFAULT_CURVE.below.costMax,
    },
    above: {
      damageBonusMax:
        raw.above?.damageBonusMax ?? DEFAULT_CURVE.above.damageBonusMax,
      costReductionMax:
        raw.above?.costReductionMax ?? DEFAULT_CURVE.above.costReductionMax,
      accuracyBonusMax:
        raw.above?.accuracyBonusMax ?? DEFAULT_CURVE.above.accuracyBonusMax,
    },
  };
}

/**
 * Skill 0–100 multipliers (orden distancia/blancos).
 *
 * - skill < pivot: accuracy/damage lerp min→1.0; cost lerp max→1.0
 * - skill == pivot: all 1.0
 * - skill > pivot: damage +up to bonusMax; cost −up to reductionMax; accuracy +up to bonusMax at 100
 */
export function skillMultipliers(skill: number): SkillMultipliers {
  const s = clampSkill(skill);
  const t = curveTuning();
  const pivot = t.pivot;

  if (s < pivot) {
    const tFrac = s / pivot;
    const accuracyMult =
      t.below.accuracyMin + tFrac * (1 - t.below.accuracyMin);
    const damageMult = t.below.damageMin + tFrac * (1 - t.below.damageMin);
    const costMult = t.below.costMax + tFrac * (1 - t.below.costMax);
    return { accuracyMult, damageMult, costMult };
  }

  if (s === pivot) {
    return { accuracyMult: 1, damageMult: 1, costMult: 1 };
  }

  const span = Math.max(1, 100 - pivot);
  const tFrac = (s - pivot) / span;
  return {
    accuracyMult: 1 + tFrac * t.above.accuracyBonusMax,
    damageMult: 1 + tFrac * t.above.damageBonusMax,
    costMult: 1 - tFrac * t.above.costReductionMax,
  };
}
