/**
 * Weigh-in before a fight with a weight limit. The rule depends on the
 * event: tournaments (special events) are strict, a boxer over the limit
 * does not fight and loses his entry; normal fights let him fight with a
 * fine and less energy. Every number lives in data/weighIn.json.
 *
 * Pure and deterministic: the weight of the day comes from the caller
 * (see `weightOnDay` in body.ts).
 */

import { z } from "zod";
import weighInJson from "../data/weighIn.json" with { type: "json" };
import { getSpecialEvent, listSpecialEvents } from "./career.js";
import { classLimitKg, getWeightClass } from "./body.js";
import type { MatchEventType } from "./types.js";

export type WeighRule = "strict" | "fine";

const RuleSchema = z.enum(["strict", "fine"]);

const WeighInConfigSchema = z.object({
  version: z.string(),
  /** Kg over the limit that still pass. */
  toleranceKg: z.number().nonnegative(),
  /** Rule by event type; `special` applies to every special event (tournaments). */
  eventRules: z.object({
    friendly: RuleSchema,
    ranking: RuleSchema,
    special: RuleSchema,
  }),
  fine: z.object({
    /** Money per kg over the limit. */
    perKg: z.number().nonnegative(),
    step: z.number().int().positive(),
    minimum: z.number().int().nonnegative(),
    /** Share of his maximum energy lost per kg over the limit. */
    energyPenaltyPerKg: z.number().nonnegative(),
    maxEnergyPenalty: z.number().min(0).max(1),
  }),
});

export type WeighInConfig = z.infer<typeof WeighInConfigSchema>;

export const weighInConfig: WeighInConfig = WeighInConfigSchema.parse(weighInJson);

for (const ev of listSpecialEvents()) {
  if (ev.weightClass !== undefined && !getWeightClass(ev.weightClass)) {
    throw new Error(`Evento ${ev.id}: categoría de peso desconocida ${ev.weightClass}`);
  }
}

/** Weight limit of an event: class (its limit in kg) and how strict the weigh-in is. */
export type WeightLimit = { classId: string; rule: WeighRule };

export type EventWeightInput = {
  eventType: MatchEventType;
  specialEventId?: string;
  /** Class limit chosen for a normal fight; a special event brings its own. */
  weightClass?: string;
};

/** Undefined when the event has no weight restriction. */
export function weightLimitFor(input: EventWeightInput): WeightLimit | undefined {
  const special = input.specialEventId ? getSpecialEvent(input.specialEventId) : undefined;
  const classId = special?.weightClass ?? input.weightClass;
  if (!classId || !getWeightClass(classId)) return undefined;
  const rule = special ? weighInConfig.eventRules.special : weighInConfig.eventRules[input.eventType];
  return { classId, rule };
}

export type WeighInOutcome = "ok" | "fined" | "withdrawn";

export type WeighInResult = {
  outcome: WeighInOutcome;
  rule: WeighRule;
  classId: string;
  limitKg: number | null;
  weightKg: number;
  /** Kg over the limit (0 when he makes weight). */
  overKg: number;
  /** Money charged (outcome `fined`). */
  fine: number;
  /** Share (0–1) of his maximum energy he starts the fight without (outcome `fined`). */
  energyPenalty: number;
};

const round1 = (n: number) => Math.round(n * 10) / 10;

/** What happens when a boxer of `weightKg` steps on the scale for `limit`. */
export function resolveWeighIn(limit: WeightLimit, weightKg: number): WeighInResult {
  const limitKg = classLimitKg(limit.classId);
  const base = {
    rule: limit.rule,
    classId: limit.classId,
    limitKg,
    weightKg: round1(weightKg),
    fine: 0,
    energyPenalty: 0,
  };
  const overKg = limitKg === null ? 0 : round1(weightKg - limitKg);
  if (overKg <= weighInConfig.toleranceKg) return { ...base, outcome: "ok", overKg: 0 };
  if (limit.rule === "strict") return { ...base, outcome: "withdrawn", overKg };
  const { perKg, step, minimum, energyPenaltyPerKg, maxEnergyPenalty } = weighInConfig.fine;
  return {
    ...base,
    outcome: "fined",
    overKg,
    fine: Math.max(minimum, Math.round((overKg * perKg) / step) * step),
    energyPenalty: Math.min(maxEnergyPenalty, Math.round(overKg * energyPenaltyPerKg * 100) / 100),
  };
}
