/**
 * The scout: the manager pays a fee, the scout is away a few game days and
 * his find arrives in the mailbox as a report. The report describes the
 * prospect in plain words (a young boxer, how good he is, how good his
 * punches are) and gives approximate ranges; the real sheet (exact stats,
 * punches, guards, style) is hidden until the boxer is signed. Better
 * scouts, unlocked with the gym's popularity, give narrower ranges and
 * better prospects; the gym's popularity also caps, step by step, how good
 * a prospect any scout can bring (data/scouting.json `qualityCap`).
 *
 * Pure and deterministic: every prospect comes from a seed made of the gym
 * key and the mission id (no clock, no Math.random). The prospect reuses the
 * random rival generator. Every number lives in data/scouting.json.
 */

import { z } from "zod";
import scoutingJson from "../data/scouting.json" with { type: "json" };
import findBonusJson from "../data/scoutingFindBonus.json" with { type: "json" };
import { getWeightClass } from "./body.js";
import { starterCombos } from "./combos.js";
import { chargeCash, type GymState } from "./gym.js";
import { addMail, type Mailbox } from "./mail.js";
import { PLAYABLE_WEIGHT_CLASS } from "./playableWeight.js";
import { generateRival, rivalsConfig, type GeneratedRival } from "./rivals.js";
import { createRng, fightSeed, type RNG } from "./rng.js";
import { holidayOn, type GameHoliday } from "./holidays.js";
import { addDays, ageBracket, daysBetween } from "./training.js";

const RangeSchema = z.tuple([z.number(), z.number()]).refine(([a, b]) => a <= b);
const PhrasesSchema = z.array(z.string().min(1)).min(1);

const TraitSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  rarity: z.enum(["common", "uncommon", "rare", "legendary"]),
  weight: z.number().nonnegative(),
  strong: z.boolean().default(false),
  statBonus: z
    .object({
      fuerza: z.number().optional(),
      agilidad: z.number().optional(),
      vitalidad: z.number().optional(),
    })
    .optional(),
  uniqueMoves: z.array(z.string()).optional(),
  trainMovesBonus: z.number().optional(),
});

const AgeProfileSchema = z.object({
  age: RangeSchema,
  /** Multiplies the quality's stat total. */
  statMult: z.number().positive(),
  moveSkill: RangeSchema,
  fights: RangeSchema,
});

const ScoutingConfigSchema = z.object({
  version: z.string(),
  /** Missions that can be away at the same time. */
  maxActive: z.number().int().positive(),
  /** Days a report can be answered before the prospect signs elsewhere. */
  validDays: z.number().int().positive(),
  age: RangeSchema,
  base: z.object({
    moveCount: z.number().int().positive(),
    moveSkill: RangeSchema,
    guardCount: z.number().int().positive(),
    combosSkill: RangeSchema,
    popularity: RangeSchema,
    fights: RangeSchema,
    winRate: RangeSchema,
  }),
  qualities: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        statTotal: RangeSchema,
        phrases: PhrasesSchema,
      }),
    )
    .min(1),
  /**
   * Best prospect the gym's popularity lets a scout bring, from the lowest
   * popularity up: a better find is reported as the capped quality, with its
   * stat total (fuerza + agilidad + vitalidad) at most `maxStatTotal`.
   */
  qualityCap: z
    .array(
      z.object({
        popularity: z.number().nonnegative(),
        quality: z.string().min(1),
        maxStatTotal: z.number().int().positive(),
      }),
    )
    .min(1),
  skills: z
    .array(
      z.object({
        id: z.string().min(1),
        /** How many of his punches have extra skill. */
        boostMoves: RangeSchema,
        boost: RangeSchema,
        phrases: PhrasesSchema,
      }),
    )
    .min(1),
  intros: PhrasesSchema,
  freeSearch: z
    .object({
      /** Free searches available each game week. */
      perWeek: z.number().int().positive(),
      /** 0=domingo: week resets on this weekday (game date). */
      resetWeekday: z.number().int().min(0).max(6),
      legendMinStrongTraits: z.number().int().positive(),
      trainMovesBonus: z.number().nonnegative(),
    })
    .default({ perWeek: 3, resetWeekday: 0, legendMinStrongTraits: 3, trainMovesBonus: 0.05 }),
  /** Free search among the people who train at the gym (Boxeadores). */
  gymSearch: z.object({
    /** Game days between two searches. */
    cooldownDays: z.number().int().positive(),
    statRange: z.number().int().positive(),
    skillRange: z.number().int().positive(),
    /** Quality odds by gym level (one entry per level, from 1). */
    levelQuality: z
      .array(z.object({ level: z.number().int().positive(), quality: z.record(z.string(), z.number().nonnegative()) }))
      .min(1),
    /** Quality odds on a game holiday: good to excellent. */
    holidayQuality: z.record(z.string(), z.number().nonnegative()),
    /** Chance the boxer found is an older one. */
    olderChance: z.number().min(0).max(1),
    young: AgeProfileSchema,
    older: AgeProfileSchema,
  }),
  traits: z.array(TraitSchema).default([]),
  scouts: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        blurb: z.string().min(1),
        /** Gym popularity needed to hire him. */
        fame: z.number().nonnegative(),
        fee: z.number().int().positive(),
        days: z.number().int().positive(),
        /** Width of the stat ranges he reports (points). */
        statRange: z.number().int().positive(),
        /** Width of the punch skill range he reports (points). */
        skillRange: z.number().int().positive(),
        quality: z.record(z.string(), z.number().nonnegative()),
        skills: z.record(z.string(), z.number().nonnegative()),
      }),
    )
    .min(1),
});

export type ScoutingConfig = z.infer<typeof ScoutingConfigSchema>;
export type ScoutDef = ScoutingConfig["scouts"][number];
export type ProspectTrait = ScoutingConfig["traits"][number];
export type ProspectQuality = string;
export type ProspectSkill = string;

export const scoutingConfig: ScoutingConfig = ScoutingConfigSchema.parse(scoutingJson);

const FindBonusSchema = z.object({
  version: z.string().min(1),
  description: z.string().min(1),
  formula: z.record(z.string(), z.string()),
  maxLevel: z.number().positive(),
  maxStatBonus: z.number().nonnegative(),
  maxSkillBonus: z.number().nonnegative(),
  potentialBumpChanceMax: z.number().min(0).max(1),
  scouts: z.record(
    z.string(),
    z.object({
      level: z.number().positive(),
      talent: z.number().min(0).max(100),
    }),
  ),
});

export const scoutingFindBonus = FindBonusSchema.parse(findBonusJson);

/** Score 0..1 from scout level + talent (see data/scoutingFindBonus.json). */
export function scoutFindScore(scoutId: string): number {
  const row = scoutingFindBonus.scouts[scoutId];
  if (!row) return 0;
  const levelPart = row.level / scoutingFindBonus.maxLevel;
  const talentPart = row.talent / 100;
  return Math.max(0, Math.min(1, 0.55 * levelPart + 0.45 * talentPart));
}

{
  for (const s of scoutingConfig.scouts) {
    if (!scoutingFindBonus.scouts[s.id]) {
      throw new Error(`scoutingFindBonus.json: falta el ojeador ${s.id}`);
    }
  }
}

{
  const qualityIds = scoutingConfig.qualities.map((q) => q.id);
  const skillIds = scoutingConfig.skills.map((s) => s.id);
  let lastFame = -1;
  for (const s of scoutingConfig.scouts) {
    const sameKeys = (rec: Record<string, number>, ids: string[]) =>
      Object.keys(rec).length === ids.length &&
      ids.every((id) => rec[id] !== undefined) &&
      Object.values(rec).some((w) => w > 0);
    if (!sameKeys(s.quality, qualityIds) || !sameKeys(s.skills, skillIds)) {
      throw new Error(`Ojeador ${s.id}: probabilidades incompletas`);
    }
    if (s.fame <= lastFame) throw new Error(`Ojeador ${s.id}: la fama debe crecer`);
    lastFame = s.fame;
  }
  if (scoutingConfig.scouts[0]!.fame !== 0) {
    throw new Error("El primer ojeador debe estar disponible desde el inicio");
  }
  if (scoutingConfig.base.moveCount > 4) throw new Error("scouting.json: demasiados golpes");

  const { qualities, qualityCap } = scoutingConfig;
  qualities.forEach((q, i) => {
    if (i > 0 && q.statTotal[0] <= qualities[i - 1]!.statTotal[1]) {
      throw new Error(`scouting.json: la calidad ${q.id} debe ser mejor que la anterior`);
    }
  });
  if (qualityCap[0]!.popularity !== 0) {
    throw new Error("scouting.json: el primer tope de calidad debe valer desde fama 0");
  }
  qualityCap.forEach((tier, i) => {
    const index = qualityIds.indexOf(tier.quality);
    if (index < 0) throw new Error(`scouting.json: tope con calidad desconocida ${tier.quality}`);
    const [lo, hi] = qualities[index]!.statTotal;
    if (tier.maxStatTotal < lo || tier.maxStatTotal > hi) {
      throw new Error(`scouting.json: el tope de fama ${tier.popularity} sale de la calidad ${tier.quality}`);
    }
    const prev = qualityCap[i - 1];
    if (prev && (tier.popularity <= prev.popularity || tier.maxStatTotal <= prev.maxStatTotal)) {
      throw new Error(`scouting.json: los topes de calidad deben subir con la fama (${tier.popularity})`);
    }
  });
  const top = qualityCap[qualityCap.length - 1]!;
  const best = qualities[qualities.length - 1]!;
  if (top.quality !== best.id || top.maxStatTotal !== best.statTotal[1]) {
    throw new Error("scouting.json: el último tope debe abrir la mejor calidad completa");
  }
  const { gymSearch } = scoutingConfig;
  const validOdds = (rec: Record<string, number>) =>
    Object.keys(rec).every((id) => qualityIds.includes(id)) && Object.values(rec).some((w) => w > 0);
  gymSearch.levelQuality.forEach((l, i) => {
    if (l.level !== i + 1) throw new Error(`scouting.json: gymSearch.levelQuality[${i}] debe ser el nivel ${i + 1}`);
    if (!validOdds(l.quality)) throw new Error(`scouting.json: gymSearch nivel ${l.level} sin probabilidades válidas`);
  });
  if (!validOdds(gymSearch.holidayQuality)) {
    throw new Error("scouting.json: gymSearch.holidayQuality sin probabilidades válidas");
  }
}

/* -------------------------------- scouts ------------------------------ */

export function listScouts(): readonly ScoutDef[] {
  return scoutingConfig.scouts;
}

export function getScout(id: string): ScoutDef | undefined {
  return scoutingConfig.scouts.find((s) => s.id === id);
}

export function scoutUnlocked(scout: Pick<ScoutDef, "fame">, gymPopularity: number): boolean {
  return gymPopularity >= scout.fame;
}

/** Best scout the gym's popularity allows. */
export function bestScout(gymPopularity: number): ScoutDef {
  const open = scoutingConfig.scouts.filter((s) => scoutUnlocked(s, gymPopularity));
  return open[open.length - 1]!;
}

export function qualityIds(): string[] {
  return scoutingConfig.qualities.map((q) => q.id);
}

export function qualityLabel(id: string): string {
  return scoutingConfig.qualities.find((q) => q.id === id)?.label ?? id;
}

/* ----------------------------- quality cap ---------------------------- */

export type QualityCap = ScoutingConfig["qualityCap"][number];

/** Best prospect any scout can bring with this gym popularity. */
export function qualityCapFor(gymPopularity: number): QualityCap {
  const open = scoutingConfig.qualityCap.filter((t) => gymPopularity >= t.popularity);
  return open[open.length - 1] ?? scoutingConfig.qualityCap[0]!;
}

/** The next better cap and the popularity still missing for it; null at the top. */
export function nextQualityCap(
  gymPopularity: number,
): { cap: QualityCap; missing: number } | null {
  const cap = scoutingConfig.qualityCap.find((t) => t.popularity > gymPopularity);
  return cap ? { cap, missing: Math.round((cap.popularity - gymPopularity) * 100) / 100 } : null;
}

/** Best quality `scout` can bring with this gym popularity (his own odds and the cap). */
export function bestQualityOf(scout: Pick<ScoutDef, "quality">, gymPopularity: number): string {
  const ids = qualityIds();
  const capIndex = ids.indexOf(qualityCapFor(gymPopularity).quality);
  const own = ids.reduce((best, id, i) => ((scout.quality[id] ?? 0) > 0 ? i : best), 0);
  return ids[Math.min(own, capIndex)]!;
}

/** The drawn quality, lowered to the cap; never above the capped stat total. */
function applyCap(
  qualityId: string,
  cap: QualityCap,
): { quality: ScoutingConfig["qualities"][number]; statTotal: [number, number] } {
  const ids = qualityIds();
  const index = Math.min(ids.indexOf(qualityId), ids.indexOf(cap.quality));
  const quality = scoutingConfig.qualities[index]!;
  const [lo, hi] = quality.statTotal;
  return { quality, statTotal: [lo, Math.min(hi, cap.maxStatTotal)] };
}

/**
 * The cap is a hard limit on the real stats, but generateRival can overshoot
 * the drawn total (each stat is rounded and lifted to the stat floor on its
 * own). Takes the extra points off his highest stats, never below the floor,
 * without drawing anything: a prospect within the cap is left untouched.
 */
function fitStatTotal<T extends Pick<GeneratedRival, "fuerza" | "agilidad" | "vitalidad">>(
  boxer: T,
  maxStatTotal: number,
): T {
  const stats = [boxer.fuerza, boxer.agilidad, boxer.vitalidad];
  const { min } = rivalsConfig.statBounds;
  let extra = stats.reduce((a, b) => a + b, 0) - maxStatTotal;
  if (extra <= 0) return boxer;
  while (extra > 0) {
    const top = stats.indexOf(Math.max(...stats));
    if (stats[top]! <= min) break;
    stats[top] = stats[top]! - 1;
    extra--;
  }
  return { ...boxer, fuerza: stats[0]!, agilidad: stats[1]!, vitalidad: stats[2]! };
}

/* --------------------------------- state ------------------------------ */

/** A scout that is away: he is back on `returnsOn`. */
export type ScoutMission = {
  id: string;
  scoutId: string;
  /** Weight class asked for; null lets the scout bring any. */
  weightClass: string | null;
  startedOn: string;
  returnsOn: string;
  fee: number;
  /** Gym popularity when he was hired: it sets the best prospect he can bring. */
  gymPopularity: number;
};

export type ScoutingState = {
  missions: ScoutMission[];
  /** Missions sent so far; makes every mission id (and prospect) new. */
  sent: number;
  /**
   * Last free search date (YYYY-MM-DD). Kept for older saves; weekly quota uses
   * `freeSearchesUsed` + `freeSearchWeekStart` when present.
   */
  lastFreeSearchOn?: string | null;
  /** Free searches already used in `freeSearchWeekStart`'s week. */
  freeSearchesUsed?: number;
  /** Start of the free-search week currently counted (YYYY-MM-DD). */
  freeSearchWeekStart?: string | null;
  /** Last search in the own gym (YYYY-MM-DD). */
  lastGymSearchOn?: string | null;
};

export function emptyScouting(): ScoutingState {
  return {
    missions: [],
    sent: 0,
    lastFreeSearchOn: null,
    freeSearchesUsed: 0,
    freeSearchWeekStart: null,
    lastGymSearchOn: null,
  };
}

/**
 * Saves made before the scout have no state; missions saved before the
 * quality cap take the gym's popularity at load time. Older free-search
 * saves (one Sunday) migrate into the weekly counter.
 */
export function normalizeScouting(
  state: Partial<ScoutingState> | undefined,
  gymPopularity = 0,
): ScoutingState {
  const missions = Array.isArray(state?.missions)
    ? state.missions
        .filter((m) => getScout(m.scoutId) !== undefined)
        .map((m) =>
          Number.isFinite(m.gymPopularity) ? m : { ...m, gymPopularity: Math.max(0, gymPopularity) },
        )
    : [];
  const lastFree = state?.lastFreeSearchOn ?? null;
  let freeSearchWeekStart = state?.freeSearchWeekStart ?? null;
  let freeSearchesUsed = Math.max(0, Math.floor(state?.freeSearchesUsed ?? 0));
  if (freeSearchWeekStart == null && lastFree) {
    freeSearchWeekStart = freeSearchWeekStartOf(lastFree);
    freeSearchesUsed = Math.max(1, freeSearchesUsed);
  }
  return {
    missions,
    sent: Math.max(state?.sent ?? 0, missions.length),
    lastFreeSearchOn: lastFree,
    freeSearchesUsed,
    freeSearchWeekStart,
    lastGymSearchOn: state?.lastGymSearchOn ?? null,
  };
}

/** UTC weekday of an ISO date (0=domingo). */
function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Start of the free-search week (most recent reset weekday on or before `date`). */
export function freeSearchWeekStartOf(date: string): string {
  const reset = scoutingConfig.freeSearch.resetWeekday;
  const back = (weekdayOf(date) - reset + 7) % 7;
  return addDays(date, -back);
}

/** Free searches still available this game week. */
export function freeSearchesRemaining(
  state: Pick<ScoutingState, "lastFreeSearchOn" | "freeSearchesUsed" | "freeSearchWeekStart">,
  date: string,
): number {
  const week = freeSearchWeekStartOf(date);
  const used = freeSearchesUsedInWeek(state, week);
  return Math.max(0, scoutingConfig.freeSearch.perWeek - used);
}

function freeSearchesUsedInWeek(
  state: Pick<ScoutingState, "lastFreeSearchOn" | "freeSearchesUsed" | "freeSearchWeekStart">,
  weekStart: string,
): number {
  if (state.freeSearchWeekStart === weekStart) {
    return Math.max(0, Math.floor(state.freeSearchesUsed ?? 0));
  }
  // Legacy: one Sunday search counted for that week.
  if (
    (state.freeSearchWeekStart == null || state.freeSearchWeekStart === "") &&
    state.lastFreeSearchOn &&
    freeSearchWeekStartOf(state.lastFreeSearchOn) === weekStart
  ) {
    return Math.max(1, Math.floor(state.freeSearchesUsed ?? 0));
  }
  return 0;
}

/** @deprecated Free searches are usable any day; kept for older call sites. */
export function isFreeSearchDay(_date: string): boolean {
  return true;
}

export function canFreeSearch(
  state: Pick<ScoutingState, "lastFreeSearchOn" | "freeSearchesUsed" | "freeSearchWeekStart">,
  date: string,
): boolean {
  return freeSearchesRemaining(state, date) > 0;
}

export function listTraits(): readonly ProspectTrait[] {
  return scoutingConfig.traits;
}

export function getTrait(id: string): ProspectTrait | undefined {
  return scoutingConfig.traits.find((t) => t.id === id);
}

/* ------------------------------- prospect ----------------------------- */

/** The real boxer behind a report: hidden until he is signed. */
export type Prospect = Omit<GeneratedRival, "difficulty"> & {
  quality: ProspectQuality;
  skillLevel: ProspectSkill;
  scoutId: string;
  traits?: string[];
  /** Bonus to move-learning sessions (e.g. legend +5%). */
  trainMovesBonus?: number;
  /** Southpaw / lefty. */
  lefty?: boolean;
  /** Growth room; saves without it read it from the age (`potentialOf`). */
  potential?: Potential;
};

export type Potential = "alto" | "medio" | "bajo";

/** Young boxers have a lot to grow; veterans little, and they start to decline. */
export function potentialForAge(age: number): Potential {
  const id = ageBracket(age).id;
  return id === "juvenil" ? "alto" : id === "pico" ? "medio" : "bajo";
}

export function potentialOf(boxer: { age: number; potential?: Potential | null }): Potential {
  return boxer.potential ?? potentialForAge(boxer.age);
}

export type Range = [number, number];

/** What the manager sees: approximate ranges that contain the real values. */
export type ProspectRanges = {
  fuerza: Range;
  agilidad: Range;
  vitalidad: Range;
  /** Average skill of his punches. */
  habilidad: Range;
};

export type ScoutReport = {
  scoutId: string;
  /** "gym": found in the own gym (Boxeadores); missing = a scout's report. */
  source?: "gym";
  /** Game holiday of a gym search made on one. */
  holidayId?: string;
  /** Report in the scout's own words. */
  description: string;
  ranges: ProspectRanges;
  /** Weight class the scout reports. */
  weightClass: string;
  /** Last day the prospect can be signed. */
  expiresOn: string;
  prospect: Prospect;
};

function pick<T>(rng: RNG, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng.next() * list.length))]!;
}

function int(rng: RNG, [lo, hi]: readonly [number, number]): number {
  return Math.round(lo + rng.next() * (hi - lo));
}

function weighted(rng: RNG, ids: readonly string[], weights: Record<string, number>): string {
  const total = ids.reduce((sum, id) => sum + (weights[id] ?? 0), 0);
  let roll = rng.next() * total;
  for (const id of ids) {
    roll -= weights[id] ?? 0;
    if (roll < 0) return id;
  }
  return ids[ids.length - 1]!;
}

/** A range of `width` points that holds `value`, at a seeded position. */
function approximate(rng: RNG, value: number, width: number): Range {
  const lo = Math.max(0, Math.min(100 - width, Math.round(value - width * (0.15 + rng.next() * 0.7))));
  return [lo, lo + width];
}

function averageSkill(skills: Record<string, number>): number {
  const values = Object.values(skills);
  return values.length === 0 ? 0 : values.reduce((a, b) => a + b, 0) / values.length;
}

const POTENTIAL_ORDER: Potential[] = ["bajo", "medio", "alto"];

function bumpPotential(current: Potential): Potential {
  const i = POTENTIAL_ORDER.indexOf(current);
  if (i < 0 || i >= POTENTIAL_ORDER.length - 1) return current;
  return POTENTIAL_ORDER[i + 1]!;
}

/**
 * Apply hired-scout find bonus to initial stats / skills / potential.
 * Call before building report ranges so they stay consistent with the sheet.
 * Deterministic given the same rng stream position (one roll for potential).
 */
export function applyScoutFindBonus(
  scoutId: string,
  prospect: Prospect,
  rng: RNG,
): { prospect: Prospect; score: number; statBonus: number; skillBonus: number } {
  const score = scoutFindScore(scoutId);
  const statBonus = Math.floor(score * scoutingFindBonus.maxStatBonus);
  const skillBonus = Math.floor(score * scoutingFindBonus.maxSkillBonus);
  let next: Prospect = {
    ...prospect,
    fuerza: Math.max(1, Math.min(100, prospect.fuerza + statBonus)),
    agilidad: Math.max(1, Math.min(100, prospect.agilidad + statBonus)),
    vitalidad: Math.max(1, Math.min(100, prospect.vitalidad + statBonus)),
    skills: Object.fromEntries(
      Object.entries(prospect.skills).map(([k, v]) => [
        k,
        Math.max(0, Math.min(100, v + skillBonus)),
      ]),
    ),
  };
  const basePotential = potentialOf(next);
  const bumpChance = score * scoutingFindBonus.potentialBumpChanceMax;
  if (rng.next() < bumpChance) {
    next = { ...next, potential: bumpPotential(basePotential) };
  } else if (next.potential == null) {
    next = { ...next, potential: basePotential };
  }
  return { prospect: next, score, statBonus, skillBonus };
}

export function missionSeed(seedKey: string, missionId: string): number {
  return fightSeed("ojeador", seedKey, missionId);
}

/** The prospect and report of a mission: the same key and mission give the same one. */
export function generateReport(input: {
  seedKey: string;
  missionId: string;
  scoutId: string;
  weightClass: string | null;
  /** Date the report is written; the prospect can be signed `validDays` after it. */
  date: string;
  /** Gym popularity when the scout was hired (see `qualityCapFor`). */
  gymPopularity: number;
}): ScoutReport {
  const scout = getScout(input.scoutId);
  if (!scout) throw new Error(`Ojeador desconocido: ${input.scoutId}`);
  if (input.weightClass !== null && !getWeightClass(input.weightClass)) {
    throw new Error(`Categoría desconocida: ${input.weightClass}`);
  }
  const seed = missionSeed(input.seedKey, input.missionId);
  const rng = createRng(seed);
  // Single playable class until more divisions open (see PLAYABLE_WEIGHT_CLASS).
  const classId = PLAYABLE_WEIGHT_CLASS;
  // The cap only lowers what was drawn: the same draws happen with or without
  // it, so an uncapped prospect is the one the seed always gave.
  const cap = qualityCapFor(input.gymPopularity);
  const { quality, statTotal } = applyCap(weighted(rng, qualityIds(), scout.quality), cap);
  const skillId = weighted(rng, scoutingConfig.skills.map((x) => x.id), scout.skills);
  const skillDef = scoutingConfig.skills.find((s) => s.id === skillId)!;
  const { base } = scoutingConfig;
  const rival = fitStatTotal(
    generateRival({
      seed,
      weightClass: classId,
      difficulty: "facil",
      idPrefix: "prospecto",
      profile: { ...base, age: scoutingConfig.age, statTotal },
    }),
    cap.maxStatTotal,
  );

  const skills = { ...rival.skills };
  const moves = Object.keys(skills);
  const boosted = Math.min(moves.length, int(rng, skillDef.boostMoves));
  const left = [...moves];
  for (let i = 0; i < boosted; i++) {
    const move = left.splice(Math.min(left.length - 1, Math.floor(rng.next() * left.length)), 1)[0]!;
    skills[move] = Math.min(100, skills[move]! + int(rng, skillDef.boost));
  }
  const { difficulty: _difficulty, ...fighter } = rival;
  const prospect: Prospect = {
    ...fighter,
    skills,
    learnedCombos: starterCombos(skills, rival.combosSkill, rival.style),
    quality: quality.id,
    skillLevel: skillDef.id,
    scoutId: scout.id,
  };

  const description = `${pick(rng, scoutingConfig.intros)} que ${pick(rng, quality.phrases)} y ${pick(rng, skillDef.phrases)}.`;
  const findBonus = applyScoutFindBonus(scout.id, prospect, rng);
  // Keep the gym popularity quality cap after the scout find bonus.
  const cappedProspect = fitStatTotal(findBonus.prospect, cap.maxStatTotal);
  const ranges: ProspectRanges = {
    fuerza: approximate(rng, cappedProspect.fuerza, scout.statRange),
    agilidad: approximate(rng, cappedProspect.agilidad, scout.statRange),
    vitalidad: approximate(rng, cappedProspect.vitalidad, scout.statRange),
    habilidad: approximate(rng, averageSkill(cappedProspect.skills), scout.skillRange),
  };
  return {
    scoutId: scout.id,
    description,
    ranges,
    weightClass: classId,
    expiresOn: addDays(input.date, scoutingConfig.validDays),
    prospect: cappedProspect,
  };
}

/* ------------------------------- missions ----------------------------- */

export type StartResult =
  | { ok: true; scouting: ScoutingState; gymState: GymState; mission: ScoutMission }
  | { ok: false; reason: string };

export function missionId(gymId: string, n: number): string {
  return `mision:${gymId}:${n}`;
}

/**
 * Send a scout away: the fee comes out of the cash box (never into debt) and
 * he is back after his days. The scout must be unlocked by the gym's fame.
 */
export function startMission(
  state: ScoutingState,
  gymState: GymState,
  input: { scoutId: string; weightClass?: string | null; date: string; gymId: string },
): StartResult {
  const scout = getScout(input.scoutId);
  if (!scout) return { ok: false, reason: "Ojeador desconocido" };
  if (!scoutUnlocked(scout, gymState.popularity)) {
    return {
      ok: false,
      reason: `Necesitas fama ${scout.fame} en el gym (tienes ${Math.floor(gymState.popularity)})`,
    };
  }
  if (state.missions.length >= scoutingConfig.maxActive) {
    return {
      ok: false,
      reason:
        scoutingConfig.maxActive === 1
          ? "Ya tienes un ojeador buscando: espera a que vuelva con el informe"
          : `Ya hay ${scoutingConfig.maxActive} ojeadores buscando: espera a que vuelva uno`,
    };
  }
  if (gymState.cash < scout.fee) {
    return {
      ok: false,
      reason: `Dinero insuficiente: la tarifa es ${scout.fee} y la caja tiene ${Math.max(0, Math.floor(gymState.cash))}`,
    };
  }
  const mission: ScoutMission = {
    id: missionId(input.gymId, state.sent + 1),
    scoutId: scout.id,
    weightClass: PLAYABLE_WEIGHT_CLASS,
    startedOn: input.date,
    returnsOn: addDays(input.date, scout.days),
    fee: scout.fee,
    gymPopularity: gymState.popularity,
  };
  return {
    ok: true,
    mission,
    scouting: { ...state, missions: [...state.missions, mission], sent: state.sent + 1 },
    gymState: chargeCash(gymState, {
      kind: "ojeador",
      label: `${scout.label}: tarifa de búsqueda`,
      amount: scout.fee,
      date: input.date,
    }),
  };
}

/* ------------------------------ report mail --------------------------- */

export function scoutMailId(gymId: string, missionIdValue: string): string {
  return `ojeador:${gymId}:${missionIdValue}`;
}

export type ScoutContext = { gymId: string; seedKey: string };

/**
 * Let game days pass up to `toDate`: scouts back by then leave their report
 * in the mailbox (dated the day they returned) and open reports past their
 * deadline are lost to another gym.
 */
export function advanceScouting(
  state: ScoutingState,
  mailbox: Mailbox,
  toDate: string,
  ctx: ScoutContext,
): { scouting: ScoutingState; mailbox: Mailbox } {
  const back = state.missions
    .filter((m) => m.returnsOn <= toDate)
    .sort((a, b) => a.returnsOn.localeCompare(b.returnsOn) || a.id.localeCompare(b.id));
  const reports = back.map((m) => ({
    id: scoutMailId(ctx.gymId, m.id),
    gymId: ctx.gymId,
    date: m.returnsOn,
    read: false,
    kind: "ojeador" as const,
    status: "abierto" as const,
    report: generateReport({
      seedKey: ctx.seedKey,
      missionId: m.id,
      scoutId: m.scoutId,
      weightClass: m.weightClass,
      date: m.returnsOn,
      gymPopularity: m.gymPopularity,
    }),
  }));
  const withReports = addMail(mailbox, reports);
  const items = withReports.items.map((m) =>
    m.kind === "ojeador" &&
    m.gymId === ctx.gymId &&
    m.status === "abierto" &&
    toDate > m.report.expiresOn
      ? { ...m, status: "perdido" as const }
      : m,
  );
  const changed = items.some((m, i) => m !== withReports.items[i]);
  return {
    scouting:
      back.length === 0
        ? state
        : { ...state, missions: state.missions.filter((m) => m.returnsOn > toDate) },
    mailbox: changed ? { items } : withReports,
  };
}

/** Prospects waiting for an answer. */
export function openReports(box: Mailbox, gymId: string) {
  return box.items.filter(
    (m): m is Extract<typeof m, { kind: "ojeador" }> =>
      m.kind === "ojeador" && m.gymId === gymId && m.status === "abierto",
  );
}

/** The report of `mailId` is closed because the prospect was signed. */
export function markSigned(box: Mailbox, mailId: string, boxerId: string): Mailbox {
  return {
    items: box.items.map((m) =>
      m.id === mailId && m.kind === "ojeador" && m.status === "abierto"
        ? { ...m, status: "fichado" as const, boxerId, read: true }
        : m,
    ),
  };
}

/**
 * Manager declines the prospect: leaves the open list, does not sign, and
 * never refunds a search fee already paid.
 */
export function markDismissed(box: Mailbox, mailId: string): Mailbox {
  return {
    items: box.items.map((m) =>
      m.id === mailId && m.kind === "ojeador" && m.status === "abierto"
        ? { ...m, status: "descartado" as const, read: true }
        : m,
    ),
  };
}

/* --------------------------- free Sunday search ------------------------ */

function pickTraits(rng: RNG, count: number): ProspectTrait[] {
  const pool = [...scoutingConfig.traits];
  const picked: ProspectTrait[] = [];
  for (let i = 0; i < count && pool.length > 0; i++) {
    const total = pool.reduce((s, t) => s + t.weight, 0);
    let roll = rng.next() * total;
    let idx = pool.length - 1;
    for (let j = 0; j < pool.length; j++) {
      roll -= pool[j]!.weight;
      if (roll < 0) {
        idx = j;
        break;
      }
    }
    picked.push(pool[idx]!);
    pool.splice(idx, 1);
  }
  return picked;
}

function applyTraitsToProspect(prospect: Prospect, traits: readonly ProspectTrait[]): Prospect {
  let next = { ...prospect, skills: { ...prospect.skills } };
  const ids: string[] = [];
  let trainBonus = 0;
  let lefty = false;
  let strong = 0;
  for (const t of traits) {
    ids.push(t.id);
    if (t.strong) strong += 1;
    if (t.id === "zurdo") lefty = true;
    if (t.statBonus) {
      next = {
        ...next,
        fuerza: next.fuerza + (t.statBonus.fuerza ?? 0),
        agilidad: next.agilidad + (t.statBonus.agilidad ?? 0),
        vitalidad: next.vitalidad + (t.statBonus.vitalidad ?? 0),
      };
    }
    if (t.uniqueMoves) {
      for (const move of t.uniqueMoves) {
        if (!(move in next.skills)) next.skills[move] = 35;
      }
    }
    if (t.trainMovesBonus) trainBonus += t.trainMovesBonus;
  }
  const isLegend = ids.includes("leyenda");
  if (
    isLegend &&
    !(lefty && strong >= scoutingConfig.freeSearch.legendMinStrongTraits)
  ) {
    // Soft-fail: keep the trait but ensure lefty + enough strong traits for the legend fantasy.
    if (!lefty) {
      ids.push("zurdo");
      lefty = true;
    }
    for (const t of scoutingConfig.traits) {
      if (!t.strong || ids.includes(t.id)) continue;
      if (strong >= scoutingConfig.freeSearch.legendMinStrongTraits) break;
      ids.push(t.id);
      strong += 1;
      if (t.statBonus) {
        next = {
          ...next,
          fuerza: next.fuerza + (t.statBonus.fuerza ?? 0),
          agilidad: next.agilidad + (t.statBonus.agilidad ?? 0),
          vitalidad: next.vitalidad + (t.statBonus.vitalidad ?? 0),
        };
      }
      if (t.uniqueMoves) {
        for (const move of t.uniqueMoves) {
          if (!(move in next.skills)) next.skills[move] = 35;
        }
      }
    }
    trainBonus = Math.max(trainBonus, scoutingConfig.freeSearch.trainMovesBonus);
  }
  return {
    ...next,
    traits: ids,
    lefty,
    ...(trainBonus > 0 ? { trainMovesBonus: trainBonus } : {}),
  };
}

export type FreeSearchResult =
  | {
      ok: true;
      scouting: ScoutingState;
      mailbox: Mailbox;
      report: ScoutReport;
      mailId: string;
    }
  | { ok: false; reason: string };

/**
 * Free weekly search: instant report (no wait); usable any game day until the
 * weekly quota runs out (resets on Sunday). A full roster only stops the
 * signing, not the search. Rolls ~young prospect with special traits; legend
 * is rare and brings unique moves.
 */
export function freeSundaySearch(input: {
  state: ScoutingState;
  mailbox: Mailbox;
  date: string;
  gymId: string;
  seedKey: string;
  gymPopularity: number;
  weightClass?: string | null;
}): FreeSearchResult {
  const remaining = freeSearchesRemaining(input.state, input.date);
  if (remaining <= 0) {
    return {
      ok: false,
      reason: `Ya usaste las ${scoutingConfig.freeSearch.perWeek} búsquedas gratis de esta semana (se reinician el domingo)`,
    };
  }
  const weekStart = freeSearchWeekStartOf(input.date);
  const used = freeSearchesUsedInWeek(input.state, weekStart);
  const missionKey = `gratis:${input.gymId}:${input.date}:${input.state.sent + 1}`;
  const report = generateReport({
    seedKey: input.seedKey,
    missionId: missionKey,
    scoutId: scoutingConfig.scouts[0]!.id,
    weightClass: PLAYABLE_WEIGHT_CLASS,
    date: input.date,
    gymPopularity: input.gymPopularity,
  });
  const rng = createRng(missionSeed(input.seedKey, missionKey) ^ 0x5f3759df);
  const traitCount = 2 + Math.floor(rng.next() * 2); // 2–3 traits
  const traits = pickTraits(rng, traitCount);
  const prospect = applyTraitsToProspect(report.prospect, traits);
  const traitLabels = traits.map((t) => t.label).join(", ");
  const enriched: ScoutReport = {
    ...report,
    prospect,
    description: `${report.description} Rasgos: ${traitLabels || "ninguno"}.`,
  };
  const mailId = scoutMailId(input.gymId, missionKey);
  return {
    ok: true,
    report: enriched,
    mailId,
    scouting: {
      ...input.state,
      sent: input.state.sent + 1,
      lastFreeSearchOn: input.date,
      freeSearchWeekStart: weekStart,
      freeSearchesUsed: used + 1,
    },
    mailbox: addMail(input.mailbox, [
      {
        id: mailId,
        gymId: input.gymId,
        date: input.date,
        read: false,
        kind: "ojeador" as const,
        status: "abierto" as const,
        report: enriched,
      },
    ]),
  };
}

/* ------------------------------ gym search ---------------------------- */

/** Game days to wait between two searches in the own gym. */
export const GYM_SEARCH_COOLDOWN_DAYS = scoutingConfig.gymSearch.cooldownDays;

export type AgeGroup = "joven" | "mayor";

/** Quality odds of a gym search: set by the gym level, or by the holiday. */
export function gymSearchOdds(gymLevel: number, date: string): Record<string, number> {
  const { levelQuality, holidayQuality } = scoutingConfig.gymSearch;
  if (holidayOn(date)) return holidayQuality;
  const i = Math.min(levelQuality.length, Math.max(1, Math.floor(gymLevel))) - 1;
  return levelQuality[i]!.quality;
}

export type GymSearchStatus =
  | { ready: true; holiday: GameHoliday | null }
  | { ready: false; holiday: GameHoliday | null; daysLeft: number; nextOn: string };

/** Whether the gym can search today, or how many game days are left. */
export function gymSearchStatus(
  state: Pick<ScoutingState, "lastGymSearchOn">,
  date: string,
): GymSearchStatus {
  const holiday = holidayOn(date);
  const last = state.lastGymSearchOn;
  if (!last) return { ready: true, holiday };
  const nextOn = addDays(last, GYM_SEARCH_COOLDOWN_DAYS);
  const daysLeft = daysBetween(date, nextOn);
  return daysLeft <= 0 ? { ready: true, holiday } : { ready: false, holiday, daysLeft, nextOn };
}

/** The boxer found in the gym: the same key and search give the same one. */
export function generateGymReport(input: {
  seedKey: string;
  searchId: string;
  gymLevel: number;
  date: string;
}): ScoutReport {
  const cfg = scoutingConfig.gymSearch;
  const seed = fightSeed("gym-busqueda", input.seedKey, input.searchId);
  const rng = createRng(seed);
  const classId = PLAYABLE_WEIGHT_CLASS;
  const qualityId = weighted(rng, qualityIds(), gymSearchOdds(input.gymLevel, input.date));
  const quality = scoutingConfig.qualities.find((q) => q.id === qualityId)!;
  const skillDef = pick(rng, scoutingConfig.skills);
  const ageGroup: AgeGroup = rng.next() < cfg.olderChance ? "mayor" : "joven";
  const profile = ageGroup === "mayor" ? cfg.older : cfg.young;
  const statTotal: Range = [
    Math.round(quality.statTotal[0] * profile.statMult),
    Math.round(quality.statTotal[1] * profile.statMult),
  ];
  const rival = generateRival({
    seed,
    weightClass: classId,
    difficulty: "facil",
    idPrefix: "gym-prospecto",
    style: "",
    profile: {
      ...scoutingConfig.base,
      age: profile.age,
      statTotal,
      moveSkill: profile.moveSkill,
      fights: profile.fights,
    },
  });
  const skills = { ...rival.skills };
  const left = Object.keys(skills);
  const boosted = Math.min(left.length, int(rng, skillDef.boostMoves));
  for (let i = 0; i < boosted; i++) {
    const move = left.splice(Math.min(left.length - 1, Math.floor(rng.next() * left.length)), 1)[0]!;
    skills[move] = Math.min(100, skills[move]! + int(rng, skillDef.boost));
  }
  const { difficulty: _difficulty, ...fighter } = rival;
  const prospect: Prospect = {
    ...fighter,
    skills,
    learnedCombos: starterCombos(skills, rival.combosSkill, rival.style),
    quality: quality.id,
    skillLevel: skillDef.id,
    scoutId: scoutingConfig.scouts[0]!.id,
    potential: ageGroup === "mayor" ? "bajo" : "alto",
  };
  const holiday = holidayOn(input.date);
  const who =
    ageGroup === "mayor"
      ? "Un boxeador veterano que entrena en tu gym pidió una oportunidad: tiene oficio, pero le queda poco por crecer y puede empezar a declinar"
      : "Un chico joven que entrena en tu gym quiere competir: todavía está verde, pero tiene mucho potencial";
  const description = `${who}. Lo ves de nivel ${quality.label.toLowerCase()} y ${pick(rng, skillDef.phrases)}.`;
  return {
    scoutId: prospect.scoutId,
    source: "gym",
    ...(holiday ? { holidayId: holiday.id } : {}),
    description,
    ranges: {
      fuerza: approximate(rng, prospect.fuerza, cfg.statRange),
      agilidad: approximate(rng, prospect.agilidad, cfg.statRange),
      vitalidad: approximate(rng, prospect.vitalidad, cfg.statRange),
      habilidad: approximate(rng, averageSkill(skills), cfg.skillRange),
    },
    weightClass: classId,
    expiresOn: addDays(input.date, scoutingConfig.validDays),
    prospect,
  };
}

export type GymSearchResult =
  | { ok: true; scouting: ScoutingState; mailbox: Mailbox; report: ScoutReport; mailId: string }
  | { ok: false; reason: string };

/**
 * Free search in the own gym, once every `GYM_SEARCH_COOLDOWN_DAYS` game
 * days. The find arrives at once as a report in the mail; a full roster only
 * stops the signing, not the search.
 */
export function gymSearch(input: {
  state: ScoutingState;
  mailbox: Mailbox;
  date: string;
  gymId: string;
  seedKey: string;
  gymLevel: number;
}): GymSearchResult {
  const status = gymSearchStatus(input.state, input.date);
  if (!status.ready) {
    return {
      ok: false,
      reason: `Podrás volver a buscar en ${status.daysLeft} ${status.daysLeft === 1 ? "día" : "días"} de juego`,
    };
  }
  const searchId = `gym:${input.gymId}:${input.date}:${input.state.sent + 1}`;
  const report = generateGymReport({
    seedKey: input.seedKey,
    searchId,
    gymLevel: input.gymLevel,
    date: input.date,
  });
  const mailId = scoutMailId(input.gymId, searchId);
  return {
    ok: true,
    report,
    mailId,
    scouting: { ...input.state, sent: input.state.sent + 1, lastGymSearchOn: input.date },
    mailbox: addMail(input.mailbox, [
      {
        id: mailId,
        gymId: input.gymId,
        date: input.date,
        read: false,
        kind: "ojeador" as const,
        status: "abierto" as const,
        report,
      },
    ]),
  };
}
