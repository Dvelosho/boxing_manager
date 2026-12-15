/**
 * Bridge between the stored ManagerBoxer and sim-core's FighterProfile
 * (training, calendar, age) plus backfill for boxers saved before training.
 */
import { starterCombos } from "@boxing-manager/sim-core/combos";
import {
  advanceEconomy,
  computeValor,
  initialPopularity,
  type EconomyState,
} from "@boxing-manager/sim-core/career";
import {
  addDays,
  advanceCareerDays,
  clampCreateAge,
  ensureTrainingFields,
  trainingConfig,
} from "@boxing-manager/sim-core/training";
import {
  baseWeight,
  bodyForId,
  clampReach,
  defaultReach,
  normalizeWeightClassId,
  getComplexion,
} from "@boxing-manager/sim-core/body";
import { normalizeNutrition } from "@boxing-manager/sim-core/nutrition";
import { clampFatigue } from "@boxing-manager/sim-core/fatigue";
import {
  createFighterProfile,
  DEFAULT_LEARNED_STANCES as CORE_STANCES,
} from "@boxing-manager/sim-core/unlocks";
import {
  canonicalizeSkills,
  normalizeRoundPlan,
  type FighterProfile,
  type RoundPlan,
} from "@boxing-manager/sim-core/types";
import {
  availableStylesFor,
  resolveStoredStyle,
  NOVICE_MOVE_SKILL,
  skillsFromMoves,
} from "./boxerCreate";
import { resolveBoxerFace, type BoxerFaceSpec } from "./boxerFaces";
import { normalizeGymLogo } from "./gymLogo";
import type { BoxerBodyFields, LegacyBoxer, ManagerBoxer, MovePreset } from "./types";

/** Face for saves: stored parts, legacy faceId, or stable id-derived default. */
function resolveSavedFace(
  b: Pick<LegacyBoxer, "id" | "face" | "faceId">,
): BoxerFaceSpec {
  return resolveBoxerFace({ id: b.id, face: b.face, faceId: b.faceId });
}

export const DEFAULT_LEARNED_STANCES = [...CORE_STANCES] as const;

/** Class given to a saved boxer whose weight class name is not recognized. */
export const FALLBACK_WEIGHT_CLASS = "ligero";

export const DEFAULT_BOXER_AGE = trainingConfig.calendar.defaultAge;

/**
 * Fill missing fields so any saved boxer works with the training and economy
 * systems. `gameDate` anchors popularity decay for boxers without a fight date.
 * A legacy per-boxer `money` and `sponsorship` are dropped: read them before
 * (see migrateGymState and migrateSponsorship).
 */
export function withTrainingDefaults(
  legacy: LegacyBoxer,
  gameDate: string,
): ManagerBoxer {
  const { money: _money, sponsorship: _sponsorship, ...b } = legacy;
  const learnedGuards =
    Array.isArray(b.learnedGuards) && b.learnedGuards.length > 0
      ? b.learnedGuards
      : ["alta", "baja"];
  const skills = canonicalizeSkills(
    b.skills && Object.keys(b.skills).length > 0
      ? b.skills
      : skillsFromMoves(["jab", "cross"], NOVICE_MOVE_SKILL),
  );
  const style = resolveStoredStyle(b.style);
  const combosSkill =
    b.combosSkill ?? createFighterProfile({ skills }).combosSkill;
  const learnedCombos =
    b.learnedCombos ?? starterCombos(skills, combosSkill, style);
  const learnedStances = [...DEFAULT_LEARNED_STANCES];
  const age = clampAge(b.age);
  const weightClass = normalizeWeightClassId(b.weightClass) ?? FALLBACK_WEIGHT_CLASS;
  const body = bodyWithDefaults(b, weightClass, age);
  const movePresets = normalizeMovePresets(b.movePresets);
  const learningProgress = Object.fromEntries(
    Object.entries(b.learningProgress ?? {}).filter(
      ([k]) => !k.startsWith("stance:"),
    ),
  );
  const face = resolveSavedFace(b);
  const gymLogo =
    b.isRival && b.gymLogo != null ? normalizeGymLogo(b.gymLogo) : b.gymLogo;
  const base: ManagerBoxer = {
    ...b,
    weightClass,
    ...body,
    nutrition: normalizeNutrition(b.nutrition),
    // A weight made up now is today's weight, whatever date was saved with none.
    weightDate: hasSavedWeight(b) && b.weightDate ? b.weightDate : gameDate,
    style,
    learnedGuards,
    skills,
    combosSkill,
    learnedCombos,
    learnedStances,
    ...(movePresets ? { movePresets } : {}),
    age,
    careerDays: b.careerDays ?? 0,
    aptitudes: b.aptitudes ?? {},
    learningProgress,
    fatigue: clampFatigue(b.fatigue),
    fatigueDate: b.fatigueDate ?? gameDate,
    restedOn: b.restedOn ?? null,
    popularity: b.popularity ?? initialPopularity(),
    lastFightDate: b.lastFightDate ?? gameDate,
    face,
    // Keep legacy id when present; otherwise leave unset (face is source of truth).
    ...(b.faceId ? { faceId: b.faceId } : {}),
    ...(b.gymName != null && b.gymName !== "" ? { gymName: b.gymName } : {}),
    ...(gymLogo ? { gymLogo } : {}),
  };
  const profile = ensureTrainingFields(toProfile(base));
  const withApt = { ...base, aptitudes: profile.aptitudes };
  return { ...withApt, valor: boxerValor(withApt) };
}

/** Valor from current stats, moves and guard aptitudes. */
export function boxerValor(
  b: Pick<
    ManagerBoxer,
    "fuerza" | "agilidad" | "vitalidad" | "skills" | "learnedGuards" | "aptitudes"
  >,
): number {
  return computeValor({
    baseStats: {
      fuerza: b.fuerza,
      agilidad: b.agilidad,
      vitalidad: b.vitalidad,
    },
    skills: b.skills,
    learnedGuards: b.learnedGuards,
    aptitudes: b.aptitudes ?? {},
  });
}

function normalizeMovePresets(
  presets: MovePreset[] | undefined,
): MovePreset[] | undefined {
  if (!presets?.length) return presets;
  return presets.map((p) => {
    const plan = normalizeRoundPlan(p.plan as RoundPlan);
    const plansByRound = p.plansByRound
      ? Object.fromEntries(
          Object.entries(p.plansByRound).map(([k, rp]) => [
            k,
            normalizeRoundPlan(rp as RoundPlan),
          ]),
        )
      : undefined;
    const customRounds = p.customRounds
      ? Object.fromEntries(
          Object.entries(p.customRounds).filter(([, v]) => v === true),
        )
      : undefined;
    return {
      ...p,
      plan,
      ...(plansByRound && Object.keys(plansByRound).length > 0
        ? { plansByRound }
        : {}),
      ...(customRounds && Object.keys(customRounds).length > 0
        ? { customRounds }
        : {}),
    };
  });
}

function hasSavedWeight(b: Pick<LegacyBoxer, "weightKg">): b is { weightKg: number } {
  return typeof b.weightKg === "number" && Number.isFinite(b.weightKg) && b.weightKg > 0;
}

/**
 * Height, reach, weight and build of a boxer saved without them: stable per
 * boxer id, inside his weight class. Fields already saved are kept.
 */
function bodyWithDefaults(
  b: Pick<LegacyBoxer, "id" | "heightCm" | "reachCm" | "weightKg" | "complexion">,
  weightClass: string,
  age: number,
): BoxerBodyFields {
  const generated = bodyForId(b.id, weightClass, age);
  const heightCm = b.heightCm ?? generated.heightCm;
  const complexion = b.complexion
    ? getComplexion(b.complexion).id
    : generated.complexion;
  const sameHeight = b.heightCm === undefined;
  return {
    heightCm,
    complexion,
    reachCm: clampReach(
      heightCm,
      b.reachCm ?? (sameHeight ? generated.reachCm : defaultReach(heightCm)),
    ),
    weightKg: hasSavedWeight(b)
      ? b.weightKg
      : sameHeight && !b.complexion
        ? generated.weightKg
        : baseWeight(heightCm, complexion, weightClass),
  };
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
    availableStyles: availableStylesFor(b.style),
    skills: b.skills,
    combosSkill: b.combosSkill ?? 0,
    learnedCombos: b.learnedCombos ?? [],
    learnedGuards: b.learnedGuards,
    learnedStances: b.learnedStances,
    aptitudes: b.aptitudes,
    learningProgress: b.learningProgress,
    fatigue: clampFatigue(b.fatigue),
  });
}

export function fromProfile(b: ManagerBoxer, p: FighterProfile): ManagerBoxer {
  const next: ManagerBoxer = {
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
    ...(p.fatigue !== undefined ? { fatigue: p.fatigue } : {}),
  };
  return { ...next, valor: boxerValor(next) };
}

export function economyOf(b: ManagerBoxer): EconomyState {
  return {
    popularity: b.popularity,
    lastFightDate: b.lastFightDate,
  };
}

export function withEconomy(b: ManagerBoxer, e: EconomyState): ManagerBoxer {
  return {
    ...b,
    popularity: e.popularity,
    lastFightDate: e.lastFightDate,
  };
}

/** Popularity decay between two game dates. */
export function advanceBoxerEconomy(
  b: ManagerBoxer,
  fromDate: string,
  toDate: string,
): ManagerBoxer {
  if (b.isRival) return b;
  return withEconomy(b, advanceEconomy(economyOf(b), fromDate, toDate));
}

/** Days pass for a boxer that is not training (aging, popularity). */
export function advanceBoxerCalendar(
  b: ManagerBoxer,
  fromDate: string,
  days: number,
): ManagerBoxer {
  if (days <= 0 || b.isRival) return b;
  const aged = fromProfile(b, advanceCareerDays(toProfile(b), days).profile);
  return advanceBoxerEconomy(aged, fromDate, addDays(fromDate, days));
}
