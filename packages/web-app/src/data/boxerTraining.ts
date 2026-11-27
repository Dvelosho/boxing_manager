/**
 * Bridge between the stored ManagerBoxer and sim-core's FighterProfile
 * (training, calendar, age) plus backfill for boxers saved before training.
 */
import { starterCombos } from "@boxing-manager/sim-core/combos";
import {
  advanceEconomy,
  initialBalance,
  initialPopularity,
  type EconomyState,
} from "@boxing-manager/sim-core/career";
import { emptySponsorship } from "@boxing-manager/sim-core/sponsors";
import {
  addDays,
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

/**
 * Fill missing fields so any saved boxer works with the training and economy
 * systems. `gameDate` anchors popularity decay for boxers without a fight date.
 */
export function withTrainingDefaults(
  b: LegacyBoxer,
  gameDate: string,
): ManagerBoxer {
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
    money: b.isRival ? 0 : Math.max(0, Math.floor(b.money ?? initialBalance())),
    popularity: b.popularity ?? initialPopularity(),
    lastFightDate: b.lastFightDate ?? gameDate,
    sponsorship: b.sponsorship ?? emptySponsorship(),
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

export function economyOf(b: ManagerBoxer): EconomyState {
  return {
    money: b.money,
    popularity: b.popularity,
    lastFightDate: b.lastFightDate,
    sponsorship: b.sponsorship,
  };
}

export function withEconomy(b: ManagerBoxer, e: EconomyState): ManagerBoxer {
  return {
    ...b,
    money: e.money,
    popularity: e.popularity,
    lastFightDate: e.lastFightDate,
    sponsorship: e.sponsorship,
  };
}

/** Popularity decay and contract expiry between two game dates. */
export function advanceBoxerEconomy(
  b: ManagerBoxer,
  fromDate: string,
  toDate: string,
): ManagerBoxer {
  if (b.isRival) return b;
  return withEconomy(b, advanceEconomy(economyOf(b), fromDate, toDate));
}

/** Days pass for a boxer that is not training (aging, popularity, contracts). */
export function advanceBoxerCalendar(
  b: ManagerBoxer,
  fromDate: string,
  days: number,
): ManagerBoxer {
  if (days <= 0 || b.isRival) return b;
  const aged = fromProfile(b, advanceCareerDays(toProfile(b), days).profile);
  return advanceBoxerEconomy(aged, fromDate, addDays(fromDate, days));
}
