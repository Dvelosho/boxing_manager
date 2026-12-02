/**
 * Body of a boxer: height, reach, complexion and weight, and the simplified
 * weight classes. Weight only decides the class a boxer fights in; it has no
 * effect on power or speed. Reach (derived from height with a per-boxer
 * ratio) only matters at long range (see `reachAccuracyBonus`).
 *
 * Pure and deterministic: randomness comes from a mulberry32 seeded by the
 * caller (ids, dates). Every number lives in data/body.json.
 */

import { z } from "zod";
import bodyJson from "../data/body.json" with { type: "json" };
import { normalizeDistance, type DistanceInput } from "./distance.js";
import {
  goalMarginKg,
  projectWeight,
  weightBounds,
  type WeightedBoxer,
} from "./nutrition.js";
import { createRng, fightSeed, type RNG } from "./rng.js";

const RangeSchema = z
  .tuple([z.number().positive(), z.number().positive()])
  .refine(([lo, hi]) => lo <= hi, "range must be [min, max]");

const BodyConfigSchema = z.object({
  version: z.string(),
  weightClasses: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        /** Upper limit in kg (inclusive); null = no limit (the heaviest class). */
        maxKg: z.number().positive().nullable(),
        /** Usual height range in cm (adults). */
        height: RangeSchema,
      }),
    )
    .min(2),
  /** Old class names (or labels) saved by earlier versions → class id. */
  legacyAliases: z.record(z.string(), z.string()),
  /** Lower bound of the lightest class (kg). */
  floorKg: z.number().positive(),
  /** Upper bound used to place a boxer in the open class (kg). */
  openCapKg: z.number().positive(),
  /** Generated weights stay this far from the edges of their class (kg). */
  edgeMarginKg: z.number().nonnegative(),
  /** Boxers still growing are shorter: below `belowAge` the top of the range drops. */
  young: z.object({
    belowAge: z.number().int().positive(),
    heightPenaltyCm: z.number().nonnegative(),
  }),
  complexions: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        /** Body mass index range (kg/m²) of this build. */
        bmi: RangeSchema,
        /** Relative frequency when a complexion is drawn at random. */
        weight: z.number().positive(),
      }),
    )
    .min(1),
  defaultComplexion: z.string(),
  reach: z.object({
    /** Reach = height × ratio; each boxer has his own ratio in [min, max]. */
    ratio: z.object({
      min: z.number().positive(),
      max: z.number().positive(),
      default: z.number().positive(),
    }),
  }),
  combat: z.object({
    /** Punches that profit from reach. */
    moves: z.array(z.string()).min(1),
    /** Reach difference (cm) that gives the full bonus (or penalty). */
    referenceDiffCm: z.number().positive(),
    /** Accuracy added at the full reference difference, by distance. */
    accuracyBonus: z.object({
      close: z.number(),
      mid: z.number(),
      long: z.number(),
    }),
  }),
});

export type BodyConfig = z.infer<typeof BodyConfigSchema>;
export type WeightClassDef = BodyConfig["weightClasses"][number];
export type ComplexionDef = BodyConfig["complexions"][number];

export const bodyConfig: BodyConfig = BodyConfigSchema.parse(bodyJson);

{
  const ids = bodyConfig.weightClasses.map((c) => c.id);
  if (new Set(ids).size !== ids.length) throw new Error("body.json: duplicate weight class");
  let last = bodyConfig.floorKg;
  bodyConfig.weightClasses.forEach((c, i) => {
    const isLast = i === bodyConfig.weightClasses.length - 1;
    if ((c.maxKg === null) !== isLast) {
      throw new Error("body.json: only the heaviest class has no limit");
    }
    if (c.maxKg !== null) {
      if (c.maxKg <= last) throw new Error(`body.json: ${c.id} limit must grow`);
      last = c.maxKg;
    }
  });
  if (bodyConfig.openCapKg <= last) throw new Error("body.json: openCapKg too low");
  if (!bodyConfig.complexions.some((c) => c.id === bodyConfig.defaultComplexion)) {
    throw new Error("body.json: unknown defaultComplexion");
  }
  for (const alias of Object.values(bodyConfig.legacyAliases)) {
    if (!ids.includes(alias)) throw new Error(`body.json: alias to unknown class ${alias}`);
  }
}

/* ----------------------------- weight classes ------------------------- */

export type WeightClassId = string;

/** Classes from the lightest to the heaviest. */
export function weightClasses(): readonly WeightClassDef[] {
  return bodyConfig.weightClasses;
}

export function getWeightClass(id: string): WeightClassDef | undefined {
  return bodyConfig.weightClasses.find((c) => c.id === id);
}

export function weightClassLabel(id: string): string {
  return getWeightClass(id)?.label ?? id;
}

/** `Medio`, `Ligero`, `ligero`… → class id; unknown names → null. */
export function normalizeWeightClassId(raw: string): WeightClassId | null {
  const key = raw
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const id = bodyConfig.legacyAliases[key] ?? key;
  return getWeightClass(id) ? id : null;
}

/** Heaviest weight (kg) allowed in the class; the open class has no limit. */
export function classLimitKg(id: string): number | null {
  return getWeightClass(id)?.maxKg ?? null;
}

/** Weight range (kg) a boxer of the class can have: above the previous limit, up to its own. */
export function classWeightRange(id: string): { minKg: number; maxKg: number } {
  const classes = bodyConfig.weightClasses;
  const i = classes.findIndex((c) => c.id === id);
  if (i < 0) throw new Error(`Categoría desconocida: ${id}`);
  const minKg = i === 0 ? bodyConfig.floorKg : classes[i - 1]!.maxKg!;
  return { minKg, maxKg: classes[i]!.maxKg ?? bodyConfig.openCapKg };
}

/** Class a weight belongs to (the lightest class whose limit it does not exceed). */
export function weightClassOfWeight(weightKg: number): WeightClassId {
  const classes = bodyConfig.weightClasses;
  const hit = classes.find((c) => c.maxKg === null || weightKg <= c.maxKg);
  return (hit ?? classes[classes.length - 1]!).id;
}

/* ------------------------------ height / reach ------------------------ */

export type BoxerBody = {
  heightCm: number;
  reachCm: number;
  weightKg: number;
  complexion: string;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Height range (cm) of a class for a boxer of this age. */
export function heightRange(
  classId: string,
  age: number,
): { minCm: number; maxCm: number } {
  const def = getWeightClass(classId);
  if (!def) throw new Error(`Categoría desconocida: ${classId}`);
  const [lo, hi] = def.height;
  const { belowAge, heightPenaltyCm } = bodyConfig.young;
  const penalty = age < belowAge ? heightPenaltyCm : 0;
  return { minCm: lo, maxCm: Math.max(lo, hi - penalty) };
}

/** Reach range (cm) a boxer of this height can have. */
export function reachRange(heightCm: number): { minCm: number; maxCm: number } {
  const { min, max } = bodyConfig.reach.ratio;
  return { minCm: Math.round(heightCm * min), maxCm: Math.round(heightCm * max) };
}

/** Continuous height → reach formula (default ratio from data/body.json). */
export function defaultReach(heightCm: number): number {
  return Math.round(heightCm * bodyConfig.reach.ratio.default);
}

/** Alias for the continuous reach formula used in manual creation. */
export const reachFromHeight = defaultReach;

export function clampReach(heightCm: number, reachCm: number): number {
  const { minCm, maxCm } = reachRange(heightCm);
  return Math.min(maxCm, Math.max(minCm, Math.round(reachCm)));
}

/* -------------------------------- weight ------------------------------ */

export function getComplexion(id: string): ComplexionDef {
  return (
    bodyConfig.complexions.find((c) => c.id === id) ??
    bodyConfig.complexions.find((c) => c.id === bodyConfig.defaultComplexion)!
  );
}

/**
 * Base weight of a build: mid body mass index of the complexion at that
 * height (or `bmiFraction` between its limits), kept inside the class so a
 * created boxer never starts over its limit.
 */
export function baseWeight(
  heightCm: number,
  complexion: string,
  classId: string,
  bmiFraction = 0.5,
): number {
  const [lo, hi] = getComplexion(complexion).bmi;
  const bmi = lo + (hi - lo) * Math.min(1, Math.max(0, bmiFraction));
  const m = heightCm / 100;
  const { minKg, maxKg } = classWeightRange(classId);
  const margin = bodyConfig.edgeMarginKg;
  const raw = bmi * m * m;
  return round1(Math.min(maxKg - margin, Math.max(minKg + margin, raw)));
}

/**
 * Weight of a boxer on a game day: his saved weight carried forward with his
 * nutrition plan (see nutrition.ts), assuming he does not train from then on.
 * Every weigh-in and weight preview reads the weight through here.
 */
export function weightOnDay(body: WeightedBoxer, date: string): number {
  return projectWeight(body, date);
}

/* ------------------------------ class changes ------------------------- */

/** Classes right below and above (a missing side has none). */
export function adjacentClasses(id: string): { down?: WeightClassId; up?: WeightClassId } {
  const classes = bodyConfig.weightClasses;
  const i = classes.findIndex((c) => c.id === id);
  if (i < 0) return {};
  return {
    ...(i > 0 ? { down: classes[i - 1]!.id } : {}),
    ...(i < classes.length - 1 ? { up: classes[i + 1]!.id } : {}),
  };
}

/**
 * Weight (kg) a plan heads to for `targetId`: a safe margin inside the class
 * (under its limit when going down, over the class below when going up).
 */
export function classGoalKg(targetId: string, direction: "down" | "up"): number {
  const { minKg, maxKg } = classWeightRange(targetId);
  const margin = goalMarginKg();
  return round1(direction === "down" ? maxKg - margin : minKg + margin);
}

/** A boxer can move to a class when his weight is already inside it. */
export function canChangeClass(weightKg: number, targetId: string): boolean {
  return weightClassOfWeight(weightKg) === targetId;
}

export type FeasibleClassChange = {
  id: WeightClassId;
  direction: "down" | "up";
  goalKg: number;
};

/**
 * Weight classes a boxer may head to given height/age and healthy BMI bounds.
 * Adjacent classes only need a reachable goal weight (previous behaviour).
 * Non-adjacent jumps also require the boxer's height to fit the target class
 * (e.g. tall middleweight → heavy).
 */
export function feasibleClassChanges(input: {
  currentClass: string;
  heightCm: number;
  age: number;
}): FeasibleClassChange[] {
  const current = bodyConfig.weightClasses.findIndex((c) => c.id === input.currentClass);
  if (current < 0) return [];
  const { minKg, maxKg } = weightBounds(input.heightCm);
  const out: FeasibleClassChange[] = [];
  for (let i = 0; i < bodyConfig.weightClasses.length; i++) {
    if (i === current) continue;
    const def = bodyConfig.weightClasses[i]!;
    const direction: "down" | "up" = i < current ? "down" : "up";
    const steps = Math.abs(i - current);
    if (steps > 1) {
      const height = heightRange(def.id, input.age);
      if (input.heightCm < height.minCm || input.heightCm > height.maxCm) continue;
    }
    const goalKg = classGoalKg(def.id, direction);
    if (goalKg < minKg || goalKg > maxKg) continue;
    out.push({ id: def.id, direction, goalKg });
  }
  return out;
}

/* ------------------------------- generation --------------------------- */

function pickComplexion(rng: RNG): string {
  const total = bodyConfig.complexions.reduce((a, c) => a + c.weight, 0);
  let roll = rng.next() * total;
  for (const c of bodyConfig.complexions) {
    roll -= c.weight;
    if (roll < 0) return c.id;
  }
  return bodyConfig.complexions[bodyConfig.complexions.length - 1]!.id;
}

/** A body for a boxer of the class and age, drawn from `rng`. */
export function randomBody(rng: RNG, classId: string, age: number): BoxerBody {
  const { minCm, maxCm } = heightRange(classId, age);
  const heightCm = Math.round(minCm + rng.next() * (maxCm - minCm));
  const { min, max } = bodyConfig.reach.ratio;
  const reachCm = clampReach(heightCm, heightCm * (min + rng.next() * (max - min)));
  const complexion = pickComplexion(rng);
  const weightKg = baseWeight(heightCm, complexion, classId, rng.next());
  return { heightCm, reachCm, weightKg, complexion };
}

/** Same id, class and age → same body (used to migrate saved boxers). */
export function bodyForId(id: string, classId: string, age: number): BoxerBody {
  return randomBody(createRng(fightSeed("cuerpo", id)), classId, age);
}

/* --------------------------------- reach ------------------------------ */

/**
 * Accuracy added to `moveId` thrown at `distance` by a boxer whose reach is
 * `attackerReach` against `defenderReach` (cm). Longer reach helps jab and
 * cross from afar; the shorter boxer loses the same amount. Boxers without a
 * known reach (default sims) get nothing.
 */
export function reachAccuracyBonus(
  moveId: string,
  distance: DistanceInput,
  attackerReach: number | undefined,
  defenderReach: number | undefined,
): number {
  if (attackerReach === undefined || defenderReach === undefined) return 0;
  const { moves, referenceDiffCm, accuracyBonus } = bodyConfig.combat;
  if (!moves.includes(moveId)) return 0;
  const diff = (attackerReach - defenderReach) / referenceDiffCm;
  return Math.min(1, Math.max(-1, diff)) * accuracyBonus[normalizeDistance(distance)];
}
