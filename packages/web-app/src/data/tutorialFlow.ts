/**
 * Helpers for the post-onboarding tutorial tournament (store + UI).
 */
import { normalizeWeightClassId } from "@boxing-manager/sim-core/body";
import { generateRival, rivalSeed } from "@boxing-manager/sim-core/rivals";
import {
  fightDateForIndex,
  rivalStyleWeakTo,
  specialEventIdForFight,
  TUTORIAL_STYLES,
  tutorialConfig,
  type TutorialState,
} from "@boxing-manager/sim-core/tutorial";
import type { ManagerBoxer, ManagerEvent } from "./types";

const FALLBACK_CLASS = "ligero";

export function tutorialWeightClass(boxer: ManagerBoxer): string {
  return normalizeWeightClassId(boxer.weightClass) ?? FALLBACK_CLASS;
}

/** Very weak rivals for tutorial fights 1–2. */
export function makeTutorialRival(input: {
  key: string;
  index: 1 | 2 | 3;
  weightClass: string;
  player: ManagerBoxer;
  style?: string;
}): ReturnType<typeof generateRival> {
  const total =
    input.player.fuerza + input.player.agilidad + input.player.vitalidad;
  const equal = input.index === 3;
  const seed = rivalSeed(`${input.key}:tutorial`, input.index);
  return generateRival({
    seed,
    weightClass: input.weightClass,
    difficulty: "facil",
    idPrefix: `rival-tutorial-${input.index}`,
    ...(input.style ? { style: input.style } : {}),
    profile: equal
      ? {
          statTotal: [Math.max(90, total - 4), Math.max(95, total + 2)],
          moveSkill: [28, 36],
          moveCount: 3,
          combosSkill: [20, 30],
          popularity: [3, 8],
          fights: [1, 3],
          winRate: [0.3, 0.5],
        }
      : {
          statTotal: [Math.max(70, total - 35), Math.max(80, total - 25)],
          moveSkill: [18, 26],
          moveCount: 2,
          combosSkill: [10, 18],
          popularity: [1, 4],
          fights: [0, 2],
          winRate: [0.2, 0.4],
        },
  });
}

export function applyTutorialSkillGains(boxer: ManagerBoxer): ManagerBoxer {
  const skills = { ...boxer.skills };
  for (const [id, gain] of Object.entries(tutorialConfig.trainingSkillGain)) {
    skills[id] = Math.min(100, (skills[id] ?? 0) + gain);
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

export function tutorialSelectableStyles(): string[] {
  return [...TUTORIAL_STYLES];
}

export function defaultRivalStyleForTutorial(): string {
  return rivalStyleWeakTo(TUTORIAL_STYLES[0] ?? "estilista");
}

export function buildTutorialFightDates(startDate: string): [string, string, string] {
  return [
    fightDateForIndex(startDate, 1),
    fightDateForIndex(startDate, 2),
    fightDateForIndex(startDate, 3),
  ];
}

export function specialIds(): [string, string, string] {
  return [
    specialEventIdForFight(1),
    specialEventIdForFight(2),
    specialEventIdForFight(3),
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

export { rivalStyleWeakTo, tutorialConfig, TUTORIAL_STYLES };
