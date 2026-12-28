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
import {
  guardVsStyleRelation,
  recommendedGuardsAgainst,
} from "@boxing-manager/sim-core/guardStyleMatchups";
import { withResolvedPercents } from "@boxing-manager/sim-core/slotPercents";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import { emptyRoundPlan } from "../stores/preparationStore";
import { PREP_DEFENSE_IDS, PREP_OFFENSE_IDS } from "./prepActions";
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

const GUARD_HINT_LABELS: Record<string, string> = {
  alta: "guardia alta",
  philly_shell: "Philly Shell",
  peek_a_boo: "Peek-a-Boo",
  cruzada: "guardia cruzada",
};

const STYLE_HINT_LABELS: Record<string, string> = {
  estilista: "estilista",
  fajador: "fajador",
  contragolpeador: "contragolpeador",
  presionador: "presionador",
  movil: "móvil",
};

const TACTIC_HINT_LABELS: Record<string, string> = {
  ofensiva: "ofensiva",
  normal: "normal",
  defensiva: "defensiva",
};

/** Tactic that beats the rival tactic: defensiva > ofensiva > normal > defensiva. */
export function counterTactic(
  rivalTactic: RoundPlan["tactica"] | string | undefined,
): NonNullable<RoundPlan["tactica"]> {
  if (rivalTactic === "ofensiva") return "defensiva";
  if (rivalTactic === "defensiva") return "normal";
  return "ofensiva";
}

/** Fight 1 starts on the tactic that loses, so each round asks for a change. */
export function tutorialFight1StartingTactic(
  round: number,
): NonNullable<RoundPlan["tactica"]> {
  return losingTactic(tutorialFight1RivalTactic(round));
}

/** Fight 2 starts off the recommended guard, so the guard choice has to raise the %. */
export function tutorialFight2StartingGuard(
  rivalStyle: string,
  learnedGuards: readonly string[],
): string {
  const recommended = tutorialRecommendedGuard(rivalStyle, learnedGuards);
  return (
    tutorialContrastGuard(rivalStyle, learnedGuards, recommended) ?? recommended
  );
}

/** Tactic that loses to the rival tactic. */
export function losingTactic(
  rivalTactic: RoundPlan["tactica"] | string | undefined,
): NonNullable<RoundPlan["tactica"]> {
  if (rivalTactic === "ofensiva") return "normal";
  if (rivalTactic === "normal") return "defensiva";
  return "ofensiva";
}

export function guardHintLabel(guardId: string): string {
  return GUARD_HINT_LABELS[guardId] ?? guardId;
}

export function styleHintLabel(style: string): string {
  return STYLE_HINT_LABELS[style] ?? style;
}

/**
 * Guard the tutorial boxer can actually use against this rival style.
 * Prefers a learned advantage guard, then a learned guard that is not a disadvantage.
 */
export function tutorialRecommendedGuard(
  rivalStyle: string,
  learnedGuards: readonly string[],
): string {
  const pool = learnedGuards.length > 0 ? [...learnedGuards] : ["alta"];
  const preferred = recommendedGuardsAgainst(rivalStyle).find((guard) =>
    pool.includes(guard),
  );
  if (preferred) return preferred;
  const safe = pool.find(
    (guard) => guardVsStyleRelation(guard, rivalStyle) !== "disadvantage",
  );
  return safe ?? pool[0] ?? "alta";
}

/** A learned guard that scores worse than the recommendation, if the boxer has one. */
export function tutorialContrastGuard(
  rivalStyle: string,
  learnedGuards: readonly string[],
  recommended: string,
): string | null {
  const pool = (learnedGuards.length > 0 ? [...learnedGuards] : ["alta"]).filter(
    (guard) => guard !== recommended,
  );
  const worse = pool.find(
    (guard) => guardVsStyleRelation(guard, rivalStyle) === "disadvantage",
  );
  return worse ?? pool[0] ?? null;
}

function tacticLabel(tactic: RoundPlan["tactica"] | string | undefined): string {
  return TACTIC_HINT_LABELS[tactic ?? "normal"] ?? "normal";
}

function learnedSlots(
  ids: readonly string[],
  skills: Record<string, number> | undefined,
  count: number,
  fallback: readonly string[],
): string[] {
  const learned = ids.filter((id) => (skills?.[id] ?? 0) > 0);
  const source = learned.length > 0 ? learned : [...fallback];
  return source.slice(0, count);
}

function tutorialPlan(input: {
  guardia: string;
  tactica: RoundPlan["tactica"];
  offense: readonly string[];
  defense: readonly string[];
}): RoundPlan {
  return withResolvedPercents({
    postura: tutorialConfig.defaultStance,
    guardia: input.guardia,
    tactica: input.tactica,
    slot1: input.offense[0] ?? null,
    slot2: input.offense[1] ?? null,
    slot3: input.offense[2] ?? null,
    slot4: input.offense[3] ?? null,
    slot5: input.defense[0] ?? null,
    slot6: input.defense[1] ?? null,
    slot7: null,
    combo: null,
  });
}

function rivalMoves(rival: Pick<ManagerBoxer, "skills"> | undefined): {
  offense: string[];
  defense: string[];
} {
  return {
    offense: learnedSlots(PREP_OFFENSE_IDS, rival?.skills, 4, tutorialConfig.basicMoves),
    defense: learnedSlots(PREP_DEFENSE_IDS, rival?.skills, 2, ["esquiva"]),
  };
}

/** Fight-1 rival tactics, so each recommended player tactic has a real counter. */
export function tutorialFight1RivalTactic(
  round: number,
): NonNullable<RoundPlan["tactica"]> {
  if (round <= 1) return "ofensiva";
  if (round === 2) return "normal";
  return "defensiva";
}

/**
 * Fight 1 rival plan. Round 1 is ofensiva, round 2 normal, round 3 defensiva.
 * The player recommendation is the tactic that beats each of those.
 */
export function tutorialFight1RivalPlans(
  rounds = 3,
  rival?: Pick<ManagerBoxer, "skills" | "learnedGuards">,
): Record<string, RoundPlan> {
  const moves = rivalMoves(rival);
  const guardia = rival?.learnedGuards?.[0] ?? tutorialConfig.defaultGuard;
  const out: Record<string, RoundPlan> = {};
  for (let i = 1; i <= rounds; i++) {
    out[String(i)] = tutorialPlan({
      guardia,
      tactica: tutorialFight1RivalTactic(i),
      offense: moves.offense,
      defense: moves.defense,
    });
  }
  return out;
}

/** Tactic that beats the rival in each fight-1 round. Guard stays out of this lesson. */
export function tutorialFight1RequiredTactics(
  rounds = 3,
): Record<string, NonNullable<RoundPlan["tactica"]>> {
  const out: Record<string, NonNullable<RoundPlan["tactica"]>> = {};
  for (let i = 1; i <= rounds; i++) {
    out[String(i)] = counterTactic(tutorialFight1RivalTactic(i));
  }
  return out;
}

/** @deprecated Fight 1 now teaches tactics only. Kept for older imports. */
export function tutorialFight1RequiredPlan(
  rivalStyle: string,
  learnedGuards: readonly string[],
  rounds = 3,
): Record<string, { tactica: RoundPlan["tactica"]; guardia: string }> {
  const guardia = tutorialRecommendedGuard(rivalStyle, learnedGuards);
  const tactics = tutorialFight1RequiredTactics(rounds);
  const out: Record<string, { tactica: RoundPlan["tactica"]; guardia: string }> =
    {};
  for (const [round, tactica] of Object.entries(tactics)) {
    out[round] = { tactica, guardia };
  }
  return out;
}

/** @deprecated Use tutorialFight1RequiredPlan with the actual rival. */
export const TUTORIAL_FIGHT1_REQUIRED = tutorialFight1RequiredPlan(
  "fajador",
  ["alta", "philly_shell", "peek_a_boo", "cruzada"],
);

export function tutorialFight1PrepCopy(input: {
  rivalStyle: string;
  learnedGuards: readonly string[];
  rounds?: number;
}): { intro: string; slotsHint: string } {
  void input.rivalStyle;
  void input.learnedGuards;
  const rounds = input.rounds ?? 3;
  const lines = Array.from({ length: rounds }, (_, i) => {
    const round = i + 1;
    const rivalTactic = tutorialFight1RivalTactic(round);
    return `Round ${round}: el rival usa táctica ${tacticLabel(rivalTactic)}.`;
  });
  const intro = `Esta pelea se decide por la táctica. ${lines.join(" ")} Elige en cada round la táctica que le gana a la del rival: cuando aciertas, sube el % de victoria. Listo se activa al pasar ese porcentaje.`;
  return {
    intro,
    slotsHint:
      "Pelea 1: solo eliges la táctica. Los golpes y la guardia quedan fijos.",
  };
}

/** Fight 2: rival always ofensiva so defensiva counters with equal stats. */
export function tutorialFight2RivalPlans(
  rounds = 3,
  rival?: Pick<ManagerBoxer, "skills" | "learnedGuards">,
): Record<string, RoundPlan> {
  const moves = rivalMoves(rival);
  const guardia = rival?.learnedGuards?.[0] ?? tutorialConfig.defaultGuard;
  const out: Record<string, RoundPlan> = {};
  for (let i = 1; i <= rounds; i++) {
    out[String(i)] = tutorialPlan({
      guardia,
      tactica: "ofensiva",
      offense: moves.offense,
      defense: moves.defense,
    });
  }
  return out;
}

export function tutorialFight2PrepCopy(input: {
  rivalStyle: string;
  learnedGuards: readonly string[];
}): { intro: string; rivalHint: string } {
  const recommended = tutorialRecommendedGuard(
    input.rivalStyle,
    input.learnedGuards,
  );
  const guard = guardHintLabel(recommended);
  const style = styleHintLabel(input.rivalStyle);
  const intro = `Pelea 2: además de la táctica, ahora cuenta la guardia. El rival usa táctica ofensiva en los 3 rounds, así que le gana la defensiva. Cada guardia cubre distinto y algunas le responden mejor a su estilo ${style}. Con táctica defensiva y ${guard}, sube el % de victoria. Listo se activa al pasar ese porcentaje.`;
  return {
    intro,
    rivalHint: `Plan del rival (fijo): táctica ofensiva en los 3 rounds. Usa táctica defensiva y ${guard}.`,
  };
}

/** Fight 3: counter the rival tactic each round, then the recommended guard. */
export function tutorialFight3PrepCopy(input: {
  rivalStyle: string;
  learnedGuards: readonly string[];
  rounds?: number;
}): { intro: string; slotsHint: string; rivalHint: string } {
  const rounds = input.rounds ?? 3;
  const rivalPlans = tutorialFight3RivalPlans(rounds);
  const recommended = tutorialRecommendedGuard(
    input.rivalStyle,
    input.learnedGuards,
  );
  const guard = guardHintLabel(recommended);
  const contrast = tutorialContrastGuard(
    input.rivalStyle,
    input.learnedGuards,
    recommended,
  );
  const contrastLabel = contrast ? guardHintLabel(contrast) : guard;
  const favoriteRounds = Math.min(rounds, tutorialConfig.fight3GuardRounds);
  const otherRound = favoriteRounds < rounds ? favoriteRounds + 1 : null;
  const favoriteTactic = rivalPlans["1"]?.tactica ?? "defensiva";
  const otherTactic =
    otherRound != null ? (rivalPlans[String(otherRound)]?.tactica ?? "normal") : null;
  const intro = [
    `Pelea 3: en ${favoriteRounds} rounds el rival usará guardia alta y táctica ${tacticLabel(favoriteTactic)}.`,
    `Primero pon táctica ${tacticLabel(losingTactic(favoriteTactic))} y ${contrastLabel}.`,
    `Después, en esos rounds, usa táctica ${tacticLabel(counterTactic(favoriteTactic))} y ${guard}: verás cómo sube el % de victoria.`,
    otherRound != null && otherTactic
      ? `En el round ${otherRound} el rival usará táctica ${tacticLabel(otherTactic)}; responde con táctica ${tacticLabel(counterTactic(otherTactic))} y ${guard}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  return {
    intro,
    slotsHint:
      "Pelea 3: prep libre. Compara la táctica y la guardia: el % de victoria tiene que subir con el plan recomendado.",
    rivalHint: intro,
  };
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
