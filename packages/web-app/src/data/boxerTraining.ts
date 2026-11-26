/**
 * Bridge between the stored ManagerBoxer and sim-core's FighterProfile
 * (training, calendar, age) plus backfill for boxers saved before training.
 */
import { starterCombos } from "@boxing-manager/sim-core/combos";
import {
  advanceCareerDays,
  clampCreateAge,
  ensureTrainingFields,
  trainingConfig,
} from "@boxing-manager/sim-core/training";
import { createFighterProfile } from "@boxing-manager/sim-core/unlocks";
import type { FighterProfile } from "@boxing-manager/sim-core/types";
import {
  DEFAULT_BOXER_STYLE,
  NOVICE_MOVE_SKILL,
  skillsFromMoves,
} from "./boxerCreate";
import type { LegacyBoxer, ManagerBoxer } from "./types";

export const DEFAULT_LEARNED_STANCES = ["orthodox", "southpaw"] as const;

export const DEFAULT_BOXER_AGE = trainingConfig.calendar.defaultAge;

/** Fill missing fields so any saved boxer works with the training system. */
export function withTrainingDefaults(b: LegacyBoxer): ManagerBoxer {
  const learnedGuards =
    Array.isArray(b.learnedGuards) && b.learnedGuards.length > 0
      ? b.learnedGuards
      : ["alta", "baja"];
  const skills =
    b.skills && Object.keys(b.skills).length > 0
      ? b.skills
      : skillsFromMoves(["jab", "cross"], NOVICE_MOVE_SKILL);
  const style = b.style || DEFAULT_BOXER_STYLE;
  const combosSkill =
    b.combosSkill ?? createFighterProfile({ skills }).combosSkill;
  const learnedCombos =
    b.learnedCombos ?? starterCombos(skills, combosSkill, style);
  const learnedStances =
    Array.isArray(b.learnedStances) && b.learnedStances.length > 0
      ? b.learnedStances
      : [...DEFAULT_LEARNED_STANCES];
  const base: ManagerBoxer = {
    ...b,
    style,
    learnedGuards,
    skills,
    combosSkill,
    learnedCombos,
    learnedStances,
    age: clampAge(b.age),
    careerDays: b.careerDays ?? 0,
    aptitudes: b.aptitudes ?? {},
    learningProgress: b.learningProgress ?? {},
  };
  const profile = ensureTrainingFields(toProfile(base));
  return { ...base, aptitudes: profile.aptitudes };
}

function clampAge(age: number | undefined): number {
  return age === undefined ? DEFAULT_BOXER_AGE : Math.max(0, Math.round(age));
}

export function clampCreationAge(age: number): number {
  return clampCreateAge(age);
}

export function toProfile(b: ManagerBoxer): FighterProfile {
  return createFighterProfile({
    baseStats: {
      fuerza: b.fuerza,
      agilidad: b.agilidad,
      vitalidad: b.vitalidad,
    },
    age: b.age,
    careerDays: b.careerDays,
    style: b.style,
    availableStyles: [b.style],
    skills: b.skills,
    combosSkill: b.combosSkill ?? 0,
    learnedCombos: b.learnedCombos ?? [],
    learnedGuards: b.learnedGuards,
    learnedStances: b.learnedStances,
    aptitudes: b.aptitudes,
    learningProgress: b.learningProgress,
  });
}

export function fromProfile(b: ManagerBoxer, p: FighterProfile): ManagerBoxer {
  return {
    ...b,
    fuerza: p.baseStats.fuerza,
    agilidad: p.baseStats.agilidad,
    vitalidad: p.baseStats.vitalidad,
    age: p.age,
    careerDays: p.careerDays,
    skills: p.skills,
    combosSkill: p.combosSkill,
    learnedCombos: p.learnedCombos,
    learnedGuards: p.learnedGuards,
    learnedStances: p.learnedStances,
    aptitudes: p.aptitudes,
    learningProgress: p.learningProgress,
  };
}

/** Days pass for a boxer that is not training (aging only). */
export function advanceBoxerCalendar(
  b: ManagerBoxer,
  days: number,
): ManagerBoxer {
  if (days <= 0 || b.isRival) return b;
  return fromProfile(b, advanceCareerDays(toProfile(b), days).profile);
}
