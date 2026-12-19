/**
 * Helpers for tutorial v2 (store + UI).
 */
import { normalizeWeightClassId } from "@boxing-manager/sim-core/body";
import { starterCombos } from "@boxing-manager/sim-core/combos";
import {
  fightDateForIndex,
  remainingBasicMoves,
  rivalStyleWeakTo,
  specialEventIdForFight,
  TUTORIAL_STYLES,
  tutorialConfig,
  type TutorialState,
} from "@boxing-manager/sim-core/tutorial";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import { emptyRoundPlan } from "../stores/preparationStore";
import { pickCircuitRivalId } from "./rivals";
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
 * Tutorial picks a circuit rival by game seed (reproducible).
 * Fight 2 excludes the first rival id so it never repeats.
 */
export function pickTutorialRivalId(input: {
  key: string;
  index: 1 | 2 | 3;
  excludeIds?: readonly string[];
}): string {
  return pickCircuitRivalId({
    key: `${input.key}:tutorial-v2`,
    salt: input.index,
    excludeIds: input.excludeIds,
  });
}

/**
 * @deprecated Prefer `pickTutorialRivalId` + seeded circuit rivals.
 * Kept as a thin alias so older imports keep compiling during the cutover.
 */
export function makeTutorialRival(input: {
  key: string;
  index: 1 | 2 | 3;
  weightClass: string;
  player: ManagerBoxer;
  style?: string;
  excludeIds?: readonly string[];
}): { id: string } {
  void input.weightClass;
  void input.player;
  void input.style;
  return {
    id: pickTutorialRivalId({
      key: input.key,
      index: input.index,
      excludeIds: input.excludeIds,
    }),
  };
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

/** Tutorial fights share the frozen gameDate (isolated bubble) until fight 3. */
export function buildTutorialFightDates(
  startDate: string,
): [string, string, string] {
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

/**
 * Fight 1: rival uses the opposite of the required player plan.
 * Round 1 player is defensiva + Peek-a-Boo, so the rival is ofensiva + Philly Shell.
 * Rounds 2 and 3 player are ofensiva + Philly Shell, so the rival is defensiva + Peek-a-Boo.
 */
export function tutorialFight1RivalPlans(rounds = 3): Record<string, RoundPlan> {
  const out: Record<string, RoundPlan> = {};
  for (let i = 1; i <= rounds; i++) {
    const first = i === 1;
    out[String(i)] = {
      ...emptyRoundPlan(
        tutorialConfig.defaultStance,
        first ? "philly_shell" : "peek_a_boo",
        first ? "ofensiva" : "defensiva",
      ),
      slot1: first ? "uppercut" : "jab",
      slot2: first ? "hook" : "cross",
      slot3: first ? "cross" : "hook",
      slot4: first ? "jab" : "uppercut",
      slot5: "esquiva",
    };
  }
  return out;
}

/** Required fight-1 plan. Listo stays disabled until every round matches. */
export const TUTORIAL_FIGHT1_REQUIRED: Record<
  string,
  { tactica: RoundPlan["tactica"]; guardia: string }
> = {
  "1": { tactica: "defensiva", guardia: "peek_a_boo" },
  "2": { tactica: "ofensiva", guardia: "philly_shell" },
  "3": { tactica: "ofensiva", guardia: "philly_shell" },
};

/** Fight 2: rival always ofensiva so defensiva + esquivar counters with equal stats. */
export function tutorialFight2RivalPlans(rounds = 3): Record<string, RoundPlan> {
  const out: Record<string, RoundPlan> = {};
  for (let i = 1; i <= rounds; i++) {
    out[String(i)] = emptyRoundPlan(
      tutorialConfig.defaultStance,
      tutorialConfig.defaultGuard,
      "ofensiva",
    );
  }
  return out;
}

/**
 * Fight 3: favorite guard (alta) in N rounds; other rounds use a different guard.
 * Tip: uppercut % + ofensiva vs alta.
 */
export function tutorialFight3RivalPlans(rounds = 3): Record<string, RoundPlan> {
  const fav = tutorialConfig.fight3FavoriteGuard;
  const n = Math.min(rounds, tutorialConfig.fight3GuardRounds);
  const other =
    tutorialConfig.uiGuards.find((g) => g !== fav) ?? "philly_shell";
  const out: Record<string, RoundPlan> = {};
  for (let i = 1; i <= rounds; i++) {
    out[String(i)] = emptyRoundPlan(
      tutorialConfig.defaultStance,
      i <= n ? fav : other,
      i <= n ? "defensiva" : "normal",
    );
  }
  return out;
}

/** Mirror player primaries onto the tutorial rival so matchup tips are visible. */
export function equalizeTutorialRivalStats(
  rival: ManagerBoxer,
  player: ManagerBoxer,
): ManagerBoxer {
  return {
    ...rival,
    fuerza: player.fuerza,
    agilidad: player.agilidad,
    vitalidad: player.vitalidad,
    skills: { ...player.skills },
  };
}

export {
  rivalStyleWeakTo,
  tutorialConfig,
  TUTORIAL_STYLES,
  remainingBasicMoves,
};
