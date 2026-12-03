/**
 * Helpers for tutorial v2 (store + UI).
 */
import { normalizeWeightClassId } from "@boxing-manager/sim-core/body";
import { starterCombos } from "@boxing-manager/sim-core/combos";
import { generateRival, rivalSeed } from "@boxing-manager/sim-core/rivals";
import {
  fightDateForIndex,
  remainingBasicMoves,
  rivalStyleWeakTo,
  specialEventIdForFight,
  TUTORIAL_STYLES,
  tutorialConfig,
  type TutorialState,
} from "@boxing-manager/sim-core/tutorial";
import type { ManagerBoxer, ManagerEvent } from "./types";

/** Prefer these common combos when granting on the last tutorial fight. */
const TUTORIAL_COMBO_PRIORITY = [
  "jab_cross",
  "jab_jab",
  "jab_hook",
  "hook_uppercut",
] as const;

const FALLBACK_CLASS = "welter";

export function tutorialWeightClass(boxer: ManagerBoxer): string {
  return normalizeWeightClassId(boxer.weightClass) ?? FALLBACK_CLASS;
}

/**
 * Tutorial rivals: similar stats to the player (forced win handled in UI).
 */
export function makeTutorialRival(input: {
  key: string;
  index: 1 | 2;
  weightClass: string;
  player: ManagerBoxer;
  style?: string;
}): ReturnType<typeof generateRival> {
  const total =
    input.player.fuerza + input.player.agilidad + input.player.vitalidad;
  const seed = rivalSeed(`${input.key}:tutorial-v2`, input.index);
  const delta = input.index === 1 ? 2 : 0;
  return generateRival({
    seed,
    weightClass: input.weightClass,
    difficulty: "facil",
    idPrefix: `rival-tutorial-${input.index}`,
    ...(input.style ? { style: input.style } : {}),
    profile: {
      statTotal: [
        Math.max(80, total - 4 - delta),
        Math.max(85, total + 2 - delta),
      ],
      moveSkill: [28, 38],
      moveCount: 3,
      combosSkill: [15, 28],
      popularity: [2, 8],
      fights: [1, 4],
      winRate: [0.35, 0.55],
    },
  });
}

export function applyTutorialSkillGains(
  boxer: ManagerBoxer,
  moves?: readonly string[],
): ManagerBoxer {
  const skills = { ...boxer.skills };
  const targets = moves?.length
    ? moves
    : Object.keys(tutorialConfig.trainingSkillGain);
  for (const id of targets) {
    const gain = tutorialConfig.trainingSkillGain[id] ?? 3;
    skills[id] = Math.min(100, (skills[id] ?? 0) + gain);
  }
  // Ensure remaining basics are at least novice level after train.
  for (const id of remainingBasicMoves(
    Object.keys(boxer.skills).filter((k) =>
      tutorialConfig.basicMoves.includes(k),
    ),
  )) {
    if (!(id in skills)) skills[id] = 30;
  }
  for (const move of tutorialConfig.basicMoves) {
    if (!(move in skills)) skills[move] = 30;
  }
  const g = tutorialConfig.trainingPrimaryGain;
  return {
    ...boxer,
    skills,
    fuerza: Math.min(100, boxer.fuerza + g.fuerza),
    agilidad: Math.min(100, boxer.agilidad + g.agilidad),
    vitalidad: Math.min(100, boxer.vitalidad + g.vitalidad),
  };
}

/**
 * Clear learned combos while the tutorial bubble is active (grant comes later).
 */
export function clearTutorialCombos(boxer: ManagerBoxer): ManagerBoxer {
  return { ...boxer, learnedCombos: [] };
}

/**
 * Grant starter / priority combos so the prep combo slot is usable on fight 2.
 */
export function grantTutorialCombos(boxer: ManagerBoxer): {
  boxer: ManagerBoxer;
  granted: string[];
} {
  const combosSkill = Math.max(boxer.combosSkill ?? 0, 15);
  const skills = { ...boxer.skills };
  for (const move of tutorialConfig.basicMoves) {
    if (!(move in skills)) skills[move] = 30;
  }
  const starters = starterCombos(skills, combosSkill, boxer.style);
  const priority = TUTORIAL_COMBO_PRIORITY.filter((id) =>
    starters.includes(id),
  );
  const granted =
    priority.length > 0
      ? priority
      : starters.length > 0
        ? [starters[0]!]
        : ["jab_jab"];
  const learned = [...new Set([...(boxer.learnedCombos ?? []), ...granted])];
  return {
    boxer: {
      ...boxer,
      skills,
      combosSkill,
      learnedCombos: learned,
    },
    granted,
  };
}

export function tutorialSelectableStyles(): string[] {
  return [...TUTORIAL_STYLES];
}

export function defaultRivalStyleForTutorial(): string {
  return rivalStyleWeakTo(TUTORIAL_STYLES[0] ?? "estilista");
}

/** Both fights share the frozen gameDate (isolated bubble). */
export function buildTutorialFightDates(startDate: string): [string, string] {
  return [
    fightDateForIndex(startDate, 1),
    fightDateForIndex(startDate, 2),
  ];
}

export function specialIds(): [string, string] {
  return [
    specialEventIdForFight(1),
    specialEventIdForFight(2),
  ];
}

export function tutorialEventDates(
  tutorial: TutorialState,
  events: readonly ManagerEvent[],
): string[] {
  return tutorial.fightIds
    .map((id) => events.find((e) => e.id === id)?.date)
    .filter((d): d is string => Boolean(d));
}

export { rivalStyleWeakTo, tutorialConfig, TUTORIAL_STYLES, remainingBasicMoves };
