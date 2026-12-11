/**
 * Training fatigue (0–max): sessions add load, every closed day recovers some,
 * and an explicit rest day recovers the most and makes the next day's first
 * session rested. Fatigue lowers training gains, the energy a boxer starts a
 * fight with and, past a threshold, may cause an overtraining injury (seeded
 * roll, never Math.random). Every number lives in data/fatigue.json.
 */

import { z } from "zod";
import fatigueJson from "../data/fatigue.json" with { type: "json" };
import { createRng, fightSeed } from "./rng.js";

const BandSchema = z.object({
  id: z.string(),
  from: z.number().nonnegative(),
  label: z.string(),
});

export const FatigueConfigSchema = z.object({
  version: z.string(),
  max: z.number().positive(),
  sessionLoad: z.record(z.string(), z.number().nonnegative()),
  secondSessionMult: z.number().positive(),
  recovery: z.object({
    restDay: z.number().nonnegative(),
    idleDay: z.number().nonnegative(),
    oneSession: z.number().nonnegative(),
    twoSessions: z.number().nonnegative(),
    vitalidadPivot: z.number(),
    vitalidadPerPoint: z.number(),
    ageMult: z.record(z.string(), z.number().positive()),
  }),
  gain: z.object({
    freeUntil: z.number().nonnegative(),
    minMult: z.number().min(0).max(1),
    restedBonus: z.number().positive(),
    restedMaxFatigue: z.number().nonnegative(),
  }),
  bands: z.array(BandSchema).min(1),
  fight: z.object({
    loadBase: z.number().nonnegative(),
    loadPerRound: z.number().nonnegative(),
    loadKoLoss: z.number().nonnegative(),
    startEnergyFreeUntil: z.number().nonnegative(),
    startEnergyMaxPenalty: z.number().min(0).max(1),
    minStartEnergy: z.number().min(0).max(1),
  }),
  injury: z.object({
    enabled: z.boolean(),
    from: z.number().nonnegative(),
    base: z.number().min(0).max(1),
    perPoint: z.number().nonnegative(),
    sessionMult: z.record(z.string(), z.number().nonnegative()).default({}),
    severity: z.enum(["leve", "media", "grave"]),
    days: z.number().int().positive(),
    source: z.string(),
  }),
});

export type FatigueConfig = z.infer<typeof FatigueConfigSchema>;
export type FatigueBand = z.infer<typeof BandSchema>;

export const fatigueConfig: FatigueConfig = FatigueConfigSchema.parse(fatigueJson);

const REST_TYPE = "descanso";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function clampFatigue(value: number | null | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return round2(Math.min(fatigueConfig.max, Math.max(0, value)));
}

/** Load of one session; `index` counts the day's training sessions (rest excluded). */
export function sessionLoad(type: string, index = 0): number {
  if (type === REST_TYPE) return 0;
  const load =
    fatigueConfig.sessionLoad[type] ?? fatigueConfig.sessionLoad.default ?? 0;
  return index > 0 ? load * fatigueConfig.secondSessionMult : load;
}

export type FatigueDayKind = "rest" | "idle" | "one" | "two";

/**
 * What a day was: only `descanso` → rest, nothing at all → idle, else the
 * number of training sessions.
 */
export function fatigueDayKind(sessionTypes: readonly string[]): FatigueDayKind {
  const active = sessionTypes.filter((t) => t !== REST_TYPE).length;
  if (active === 0) return sessionTypes.length > 0 ? "rest" : "idle";
  return active === 1 ? "one" : "two";
}

/** Who recovers: vitality and age bracket (ids of data/training.json). */
export type RecoverySubject = { vitalidad: number; ageBracketId: string };

/** Fatigue recovered when a day of this kind closes. */
export function dayRecovery(kind: FatigueDayKind, subject: RecoverySubject): number {
  const r = fatigueConfig.recovery;
  const base =
    kind === "rest"
      ? r.restDay
      : kind === "idle"
        ? r.idleDay
        : kind === "one"
          ? r.oneSession
          : r.twoSessions;
  const vit = Math.max(0, 1 + (subject.vitalidad - r.vitalidadPivot) * r.vitalidadPerPoint);
  const age = r.ageMult[subject.ageBracketId] ?? 1;
  return base * vit * age;
}

export type ClosedFatigueDay = {
  fatigue: number;
  /** True when the next day's first session gets the rested bonus. */
  rested: boolean;
};

/** Close one day: subtract its recovery from the fatigue left after its sessions. */
export function closeFatigueDay(
  fatigue: number,
  sessionTypes: readonly string[],
  subject: RecoverySubject,
): ClosedFatigueDay {
  const kind = fatigueDayKind(sessionTypes);
  const after = clampFatigue(fatigue - dayRecovery(kind, subject));
  return {
    fatigue: after,
    rested: kind === "rest" && after <= fatigueConfig.gain.restedMaxFatigue,
  };
}

/** Training gain multiplier for a session started at `fatigue`. */
export function fatigueGainMult(fatigue: number): number {
  const { freeUntil, minMult } = fatigueConfig.gain;
  const f = clampFatigue(fatigue);
  if (f <= freeUntil) return 1;
  const span = Math.max(1e-9, fatigueConfig.max - freeUntil);
  return 1 - (1 - minMult) * ((f - freeUntil) / span);
}

/** Share (0–1) of his maximum energy a boxer starts a fight with. */
export function fatigueStartEnergy(fatigue: number): number {
  const { startEnergyFreeUntil, startEnergyMaxPenalty } = fatigueConfig.fight;
  const f = clampFatigue(fatigue);
  if (f <= startEnergyFreeUntil) return 1;
  const span = Math.max(1e-9, fatigueConfig.max - startEnergyFreeUntil);
  return 1 - startEnergyMaxPenalty * ((f - startEnergyFreeUntil) / span);
}

/** Combine the weigh-in share with fatigue; undefined when nothing is lost. */
export function combinedStartEnergy(
  weighInShare: number | undefined,
  fatigue: number,
): number | undefined {
  const share = (weighInShare ?? 1) * fatigueStartEnergy(fatigue);
  if (share >= 1) return undefined;
  return Math.max(fatigueConfig.fight.minStartEnergy, round2(share));
}

/** Fatigue a fight adds: base + per round, more when lost inside the distance. */
export function fightFatigueLoad(rounds: number, koLoss = false): number {
  const f = fatigueConfig.fight;
  return f.loadBase + f.loadPerRound * Math.max(0, rounds) + (koLoss ? f.loadKoLoss : 0);
}

export function fatigueBand(fatigue: number): FatigueBand {
  const f = clampFatigue(fatigue);
  let band = fatigueConfig.bands[0]!;
  for (const b of fatigueConfig.bands) if (f >= b.from) band = b;
  return band;
}

/** Overtraining injury chance (0–1) of a session started at `fatigue`. */
export function injuryChance(fatigue: number, type: string): number {
  const inj = fatigueConfig.injury;
  if (!inj.enabled || type === REST_TYPE) return 0;
  const f = clampFatigue(fatigue);
  if (f < inj.from) return 0;
  const p = (inj.base + inj.perPoint * (f - inj.from)) * (inj.sessionMult[type] ?? 1);
  return Math.min(1, Math.max(0, p));
}

/** Seeded roll: same boxer, date and slot → same outcome on every device. */
export function rollsInjury(
  fatigue: number,
  type: string,
  seed: { boxerId: string; date: string; slot: number },
): boolean {
  const p = injuryChance(fatigue, type);
  if (p <= 0) return false;
  const rng = createRng(fightSeed("lesion", seed.boxerId, seed.date, String(seed.slot)));
  return rng.next() < p;
}

export type DayFatiguePreview = {
  /** Fatigue after the day's sessions (before the night's recovery). */
  after: number;
  /** Gain multiplier of each session, rest included (1). */
  mults: number[];
  /** Injury chance of each session. */
  injuryChances: number[];
};

/** Preview the fatigue a day's sessions add, starting at `start`. */
export function previewDayFatigue(
  start: number,
  sessionTypes: readonly string[],
  rested = false,
): DayFatiguePreview {
  let f = clampFatigue(start);
  let index = 0;
  const mults: number[] = [];
  const injuryChances: number[] = [];
  for (const type of sessionTypes) {
    if (type === REST_TYPE) {
      mults.push(1);
      injuryChances.push(0);
      continue;
    }
    const bonus = rested && index === 0 ? fatigueConfig.gain.restedBonus : 1;
    mults.push(fatigueGainMult(f) * bonus);
    injuryChances.push(injuryChance(f, type));
    f = clampFatigue(f + sessionLoad(type, index));
    index += 1;
  }
  return { after: f, mults, injuryChances };
}
