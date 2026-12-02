/**
 * Random rivals by weight class and difficulty. Easy is a basic boxer (the
 * same level a new boxer starts with); medium, hard and elite match the
 * rival levels of data/economy.json by rating. Weight class only decides the
 * body (height, reach, weight), never power or speed.
 *
 * Pure and deterministic: the same seed, class and difficulty give the same
 * rival (mulberry32, no clock). Every number lives in data/rivals.json.
 */

import { z } from "zod";
import rivalsJson from "../data/rivals.json" with { type: "json" };
import { randomBody, getWeightClass } from "./body.js";
import { starterCombos } from "./combos.js";
import { economyConfig } from "./career.js";
import { createRng, fightSeed, type RNG } from "./rng.js";

const RangeSchema = z.tuple([z.number(), z.number()]).refine(([a, b]) => a <= b);

const DifficultySchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  /** Rival level of data/economy.json this difficulty targets. */
  level: z.string().min(1),
  /** Sum of fuerza + agilidad + vitalidad. */
  statTotal: RangeSchema,
  moveCount: z.number().int().positive(),
  moveSkill: RangeSchema,
  guardCount: z.number().int().positive(),
  combosSkill: RangeSchema,
  age: RangeSchema,
  popularity: RangeSchema,
  fights: RangeSchema,
  winRate: RangeSchema,
});

const RivalsConfigSchema = z.object({
  version: z.string(),
  /** Rivals offered each time the manager asks for new ones. */
  batchSize: z.number().int().positive(),
  /** Generated rivals kept in a save before the oldest unused ones are dropped. */
  maxStored: z.number().int().positive(),
  styles: z.array(z.string()).min(1),
  moves: z.array(z.string()).min(1),
  guards: z.array(z.string()).min(1),
  statBounds: z.object({
    min: z.number().positive(),
    max: z.number().positive(),
    /** Each primary may sit this far from the average. */
    spread: z.number().nonnegative(),
  }),
  difficulties: z.array(DifficultySchema).min(1),
  names: z.object({
    first: z.array(z.string()).min(1),
    last: z.array(z.string()).min(1),
    nicknames: z.array(z.string()).min(1),
  }),
});

export type RivalsConfig = z.infer<typeof RivalsConfigSchema>;
export type DifficultyDef = RivalsConfig["difficulties"][number];
/** Numbers of a difficulty that another generator (the scout) may replace. */
export type RivalProfile = Partial<Omit<DifficultyDef, "id" | "label" | "level">>;
export type DifficultyId = string;

export const rivalsConfig: RivalsConfig = RivalsConfigSchema.parse(rivalsJson);

for (const d of rivalsConfig.difficulties) {
  if (!economyConfig.rivalLevels.some((l) => l.id === d.level)) {
    throw new Error(`Dificultad ${d.id}: nivel de rival desconocido ${d.level}`);
  }
  if (d.moveCount > rivalsConfig.moves.length || d.guardCount > rivalsConfig.guards.length) {
    throw new Error(`Dificultad ${d.id}: más golpes o guardias que el catálogo`);
  }
}

export function listDifficulties(): readonly DifficultyDef[] {
  return rivalsConfig.difficulties;
}

export function getDifficulty(id: string): DifficultyDef | undefined {
  return rivalsConfig.difficulties.find((d) => d.id === id);
}

export type GeneratedRival = {
  id: string;
  name: string;
  nickname: string;
  difficulty: DifficultyId;
  weightClass: string;
  age: number;
  heightCm: number;
  reachCm: number;
  weightKg: number;
  complexion: string;
  fuerza: number;
  agilidad: number;
  vitalidad: number;
  style: string;
  learnedGuards: string[];
  skills: Record<string, number>;
  combosSkill: number;
  learnedCombos: string[];
  popularity: number;
  wins: number;
  losses: number;
  draws: number;
};

function int(rng: RNG, [lo, hi]: readonly [number, number]): number {
  return Math.round(lo + rng.next() * (hi - lo));
}

function float(rng: RNG, [lo, hi]: readonly [number, number]): number {
  return lo + rng.next() * (hi - lo);
}

function pick<T>(rng: RNG, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng.next() * list.length))]!;
}

/** `count` distinct entries of `list`, in a seeded order. */
function pickMany<T>(rng: RNG, list: readonly T[], count: number): T[] {
  const left = [...list];
  const out: T[] = [];
  while (out.length < count && left.length > 0) {
    out.push(left.splice(Math.min(left.length - 1, Math.floor(rng.next() * left.length)), 1)[0]!);
  }
  return out;
}

function primaries(rng: RNG, total: number): [number, number, number] {
  const { min, max, spread } = rivalsConfig.statBounds;
  const avg = total / 3;
  const a = (rng.next() * 2 - 1) * spread;
  const b = (rng.next() * 2 - 1) * spread;
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  return [clamp(avg + a), clamp(avg + b), clamp(avg - a - b)];
}

/** Seed of the n-th rival requested with `key` (ids, date…); stable across devices. */
export function rivalSeed(key: string, index: number): number {
  return fightSeed("rival", key, String(index));
}

/** One rival of the weight class and difficulty, fully determined by `seed`. */
export function generateRival(input: {
  seed: number;
  weightClass: string;
  difficulty: DifficultyId;
  /** Replaces numbers of the difficulty (the scout's prospects are younger and fresher). */
  profile?: RivalProfile;
  /** Force a fighting style (tutorial matchups). */
  style?: string;
  idPrefix?: string;
}): GeneratedRival {
  const base = getDifficulty(input.difficulty);
  if (!base) throw new Error(`Dificultad desconocida: ${input.difficulty}`);
  const diff: DifficultyDef = { ...base, ...input.profile };
  if (!getWeightClass(input.weightClass)) {
    throw new Error(`Categoría desconocida: ${input.weightClass}`);
  }
  const rng = createRng(input.seed);
  const age = int(rng, diff.age);
  const body = randomBody(rng, input.weightClass, age);
  const [fuerza, agilidad, vitalidad] = primaries(rng, int(rng, diff.statTotal));
  const skills: Record<string, number> = {};
  for (const move of pickMany(rng, rivalsConfig.moves, diff.moveCount)) {
    skills[move] = int(rng, diff.moveSkill);
  }
  const style = input.style ?? pick(rng, rivalsConfig.styles);
  const combosSkill = int(rng, diff.combosSkill);
  const fights = int(rng, diff.fights);
  const wins = Math.round(fights * float(rng, diff.winRate));
  const name = `${pick(rng, rivalsConfig.names.first)} ${pick(rng, rivalsConfig.names.last)}`;
  return {
    id: `${input.idPrefix ?? "rival-gen"}-${input.seed.toString(16).padStart(8, "0")}`,
    name,
    nickname: pick(rng, rivalsConfig.names.nicknames),
    difficulty: diff.id,
    weightClass: input.weightClass,
    age,
    ...body,
    fuerza,
    agilidad,
    vitalidad,
    style,
    learnedGuards: pickMany(rng, rivalsConfig.guards, diff.guardCount),
    skills,
    combosSkill,
    learnedCombos: starterCombos(skills, combosSkill, style),
    popularity: int(rng, diff.popularity),
    wins,
    losses: fights - wins,
    draws: 0,
  };
}

/**
 * The next `batchSize` rivals for `key` that are not in `takenIds` yet: asking
 * again gives new rivals, and the same save and request gives the same ones.
 */
export function generateRivalBatch(input: {
  key: string;
  weightClass: string;
  difficulty: DifficultyId;
  takenIds: ReadonlySet<string>;
  count?: number;
}): GeneratedRival[] {
  const count = input.count ?? rivalsConfig.batchSize;
  const taken = new Set(input.takenIds);
  const out: GeneratedRival[] = [];
  for (let index = 0; out.length < count; index++) {
    const rival = generateRival({
      seed: rivalSeed(`${input.key}:${input.weightClass}:${input.difficulty}`, index),
      weightClass: input.weightClass,
      difficulty: input.difficulty,
    });
    if (taken.has(rival.id)) continue;
    taken.add(rival.id);
    out.push(rival);
  }
  return out;
}
