/**
 * Daily nutrition of a boxer: a plan (keep, lose or gain weight) and a food
 * quality. Calories come from height, weight, age and the training of the day;
 * eating below or above what the body spends moves the weight a little every
 * day, so making weight is a matter of days, not of luck. Food costs money
 * from the gym's cash box (a sponsor can discount it).
 *
 * Pure and deterministic: no randomness, time only enters as game dates.
 * Every number lives in data/nutrition.json.
 */

import { z } from "zod";
import nutritionJson from "../data/nutrition.json" with { type: "json" };
import { addDays, daysBetween, discountAmount } from "./training.js";

const PlanSchema = z.object({
  label: z.string().min(1),
  description: z.string(),
  /** Calories eaten as a share of what the body spends that day. */
  kcalFactor: z.number().positive(),
  /** -1 loses weight, 0 keeps it, 1 gains it. */
  direction: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
});

const QualitySchema = z.object({
  label: z.string().min(1),
  description: z.string(),
  costPerDay: z.number().int().nonnegative(),
  /** How much of the planned change the body shows (1 = as planned). */
  efficiency: z.number().positive(),
});

const NutritionConfigSchema = z.object({
  version: z.string(),
  defaultPlan: z.string(),
  defaultQuality: z.string(),
  plans: z.record(z.string(), PlanSchema),
  qualities: z.record(z.string(), QualitySchema),
  energy: z.object({
    /** Calories of surplus or deficit per kg of weight change. */
    kcalPerKg: z.number().positive(),
    maxDailyChangeKg: z.number().positive(),
    /** Activity multiplier of a day without training. */
    baseActivity: z.number().positive(),
    /** Added to the multiplier by each session of the type (`default` for the rest). */
    sessionActivity: z.record(z.string(), z.number().nonnegative()),
  }),
  limits: z.object({
    minBmi: z.number().positive(),
    maxBmi: z.number().positive(),
  }),
  goal: z.object({ marginKg: z.number().nonnegative() }),
  preview: z.object({ maxDays: z.number().int().positive() }),
  nutritionist: z.object({
    /** Gym fame needed to hire a day nutritionist. */
    fameUnlock: z.number().nonnegative(),
    costPerDay: z.number().int().nonnegative(),
    /** Multiplies food efficiency while hired (speeds weight change). */
    efficiencyMult: z.number().positive(),
    maxHireDays: z.number().int().positive(),
  }),
  rankingLeave: z.object({
    /** Boxer popularity lost when leaving a ranking to change weight class. */
    popularityPenalty: z.number().positive(),
  }),
});

export type NutritionConfig = z.infer<typeof NutritionConfigSchema>;
export type PlanDef = z.infer<typeof PlanSchema>;
export type QualityDef = z.infer<typeof QualitySchema>;

export const nutritionConfig: NutritionConfig = NutritionConfigSchema.parse(nutritionJson);

if (!nutritionConfig.plans[nutritionConfig.defaultPlan]) {
  throw new Error("nutrition.json: unknown defaultPlan");
}
if (!nutritionConfig.qualities[nutritionConfig.defaultQuality]) {
  throw new Error("nutrition.json: unknown defaultQuality");
}
if (!Object.values(nutritionConfig.plans).some((p) => p.direction === 0)) {
  throw new Error("nutrition.json: a plan must keep the weight");
}

export type PlanId = string;
export type QualityId = string;

/** How long a saved nutrition plan stays active. */
export type NutritionScope = "hoy" | "hasta_pelea" | "siempre";

/** What a boxer eats: saved on the boxer. `goalKg` ends a lose/gain plan by itself. */
export type Nutrition = {
  plan: PlanId;
  quality: QualityId;
  /** Weight (kg) where a lose/gain plan stops and goes back to keeping weight. */
  goalKg?: number;
  /** Weight class the plan is heading to (shown in the UI). */
  targetClass?: string;
  /**
   * How long the plan stays active after saving. Missing = `siempre` (legacy
   * saves keep working until the player changes the plan).
   */
  scope?: NutritionScope;
  /** Inclusive last game day the plan applies; omitted when scope is `siempre`. */
  scopeEndsOn?: string;
};

export function planIds(): PlanId[] {
  return Object.keys(nutritionConfig.plans);
}

export function qualityIds(): QualityId[] {
  return Object.keys(nutritionConfig.qualities);
}

export function getPlan(id: string): PlanDef {
  return nutritionConfig.plans[id] ?? nutritionConfig.plans[nutritionConfig.defaultPlan]!;
}

export function getQuality(id: string): QualityDef {
  return (
    nutritionConfig.qualities[id] ?? nutritionConfig.qualities[nutritionConfig.defaultQuality]!
  );
}

export function planLabel(id: string): string {
  return nutritionConfig.plans[id]?.label ?? id;
}

export function qualityLabel(id: string): string {
  return nutritionConfig.qualities[id]?.label ?? id;
}

export function defaultNutrition(): Nutrition {
  return { plan: nutritionConfig.defaultPlan, quality: nutritionConfig.defaultQuality };
}

const SCOPE_IDS: readonly NutritionScope[] = ["hoy", "hasta_pelea", "siempre"];

function normalizeScope(raw: Partial<Nutrition> | undefined): {
  scope?: NutritionScope;
  scopeEndsOn?: string;
} {
  const scope =
    raw?.scope && SCOPE_IDS.includes(raw.scope as NutritionScope)
      ? (raw.scope as NutritionScope)
      : undefined;
  if (!scope || scope === "siempre") return scope ? { scope: "siempre" } : {};
  const ends =
    typeof raw?.scopeEndsOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.scopeEndsOn)
      ? raw.scopeEndsOn
      : undefined;
  return ends ? { scope, scopeEndsOn: ends } : { scope: "siempre" };
}

/** Saved (possibly missing or old) nutrition → a valid one. */
export function normalizeNutrition(raw: Partial<Nutrition> | undefined): Nutrition {
  const def = defaultNutrition();
  const plan = raw?.plan && nutritionConfig.plans[raw.plan] ? raw.plan : def.plan;
  const quality = raw?.quality && nutritionConfig.qualities[raw.quality] ? raw.quality : def.quality;
  const goal =
    getPlan(plan).direction !== 0 && typeof raw?.goalKg === "number" && Number.isFinite(raw.goalKg)
      ? { goalKg: raw.goalKg }
      : {};
  return {
    plan,
    quality,
    ...goal,
    ...(raw?.targetClass && goal.goalKg !== undefined ? { targetClass: raw.targetClass } : {}),
    ...normalizeScope(raw),
  };
}

/**
 * Plan in force on `date`: timed scopes that already ended fall back to
 * keeping weight (same quality). Effects while active match the stored plan.
 */
export function nutritionOnDate(nutrition: Nutrition, date: string): Nutrition {
  const n = normalizeNutrition(nutrition);
  if (!n.scope || n.scope === "siempre" || !n.scopeEndsOn || date <= n.scopeEndsOn) {
    return n;
  }
  return normalizeNutrition({
    plan: nutritionConfig.defaultPlan,
    quality: n.quality,
    scope: "siempre",
  });
}

/** Persist the expired fallback when the calendar has moved past the scope. */
export function settleNutritionScope(nutrition: Nutrition, date: string): Nutrition {
  const n = normalizeNutrition(nutrition);
  if (!n.scope || n.scope === "siempre" || !n.scopeEndsOn || date <= n.scopeEndsOn) {
    return n;
  }
  return normalizeNutrition({
    plan: nutritionConfig.defaultPlan,
    quality: n.quality,
    scope: "siempre",
  });
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/* -------------------------------- calories ---------------------------- */

export type NutritionBody = { heightCm: number; weightKg: number; age: number };

/** Basal metabolic rate (Mifflin-St Jeor, men), kcal/day. */
export function basalKcal(body: NutritionBody): number {
  return 10 * body.weightKg + 6.25 * body.heightCm - 5 * body.age + 5;
}

/** Activity multiplier of a day with the given training sessions. */
export function activityFactor(sessionTypes: readonly string[]): number {
  const { baseActivity, sessionActivity } = nutritionConfig.energy;
  return (
    baseActivity +
    sessionTypes.reduce((sum, type) => sum + (sessionActivity[type] ?? sessionActivity.default ?? 0), 0)
  );
}

export type DayCalories = {
  /** What the body spends that day. */
  maintenanceKcal: number;
  /** What the plan has him eat. */
  targetKcal: number;
};

export function dayCalories(
  body: NutritionBody,
  plan: PlanId,
  sessionTypes: readonly string[],
): DayCalories {
  const maintenance = basalKcal(body) * activityFactor(sessionTypes);
  return {
    maintenanceKcal: Math.round(maintenance),
    targetKcal: Math.round(maintenance * getPlan(plan).kcalFactor),
  };
}

/** Weight (kg) a boxer of this height can reach: his body mass index stays healthy. */
export function weightBounds(heightCm: number): { minKg: number; maxKg: number } {
  const m = heightCm / 100;
  const { minBmi, maxBmi } = nutritionConfig.limits;
  return { minKg: round2(minBmi * m * m), maxKg: round2(maxBmi * m * m) };
}

/** Money one day of food costs (before any discount). */
export function foodCostPerDay(quality: QualityId): number {
  return getQuality(quality).costPerDay;
}

/* ------------------------------- advancing ---------------------------- */

/** Training sessions (type ids) of one day; an empty list is a day without training. */
export type DaySessions = readonly string[];

export type NutritionDayLog = {
  /** Game date the weight is for (the end of that day). */
  date: string;
  sessions: number;
  maintenanceKcal: number;
  targetKcal: number;
  deltaKg: number;
  weightKg: number;
};

export type NutritionStop = "meta" | "limite";

export type NutritionAdvance = {
  weightKg: number;
  /** Plan after the days: it goes back to keeping weight at the goal or at a limit. */
  nutrition: Nutrition;
  logs: NutritionDayLog[];
  toDate: string;
  /** Why a lose/gain plan ended during these days. */
  stopped?: { reason: NutritionStop; date: string };
  /** Food before discount. */
  gross: number;
  discount: number;
  /** What the gym pays. */
  cost: number;
};

export type NutritionAdvanceInput = {
  body: NutritionBody;
  nutrition: Nutrition;
  fromDate: string;
  /** Sessions of each day to pass, or a number of days without training. */
  days: readonly DaySessions[] | number;
  /** Share (0–1) of the food a sponsor pays on a game date. */
  discountOn?: (date: string) => number;
  /**
   * Extra efficiency multiplier (e.g. hired nutritionist). Applied on top of
   * food quality; 1 = no change.
   */
  efficiencyMult?: number;
};

/** True when gym fame unlocks hiring a day nutritionist. */
export function nutritionistUnlocked(gymPopularity: number): boolean {
  return gymPopularity >= nutritionConfig.nutritionist.fameUnlock;
}

/** Cost to hire the nutritionist for `days` (clamped to the config max). */
export function nutritionistHireCost(days: number): number {
  const n = Math.min(
    nutritionConfig.nutritionist.maxHireDays,
    Math.max(0, Math.floor(days)),
  );
  return n * nutritionConfig.nutritionist.costPerDay;
}

/** Clamp requested hire days to the allowed range. */
export function clampNutritionistDays(days: number): number {
  return Math.min(
    nutritionConfig.nutritionist.maxHireDays,
    Math.max(1, Math.floor(days)),
  );
}

/**
 * Let days pass: every day the weight moves by (calories eaten − calories
 * spent) / `kcalPerKg`, scaled by the food quality and capped per day. A
 * lose/gain plan with a goal stops there; any plan stops at the healthy
 * limits of the body.
 */
export function advanceNutrition(input: NutritionAdvanceInput): NutritionAdvance {
  const { kcalPerKg, maxDailyChangeKg } = nutritionConfig.energy;
  const list: readonly DaySessions[] =
    typeof input.days === "number"
      ? Array.from({ length: Math.max(0, Math.floor(input.days)) }, () => [])
      : input.days;
  const quality = getQuality(input.nutrition.quality);
  const efficiency =
    quality.efficiency * Math.max(0.1, input.efficiencyMult ?? 1);
  const bounds = weightBounds(input.body.heightCm);
  let nutrition = input.nutrition;
  let weight = input.body.weightKg;
  let stopped: NutritionAdvance["stopped"];
  let discountRaw = 0;
  const logs: NutritionDayLog[] = [];
  list.forEach((sessions, i) => {
    const date = addDays(input.fromDate, i + 1);
    // Scope is evaluated for the day being lived (fromDate + i), then the
    // resulting weight is stamped on `date` (end of that day).
    const dayDate = addDays(input.fromDate, i);
    nutrition = settleNutritionScope(nutrition, dayDate);
    const plan = getPlan(nutrition.plan);
    const kcal = dayCalories({ ...input.body, weightKg: weight }, nutrition.plan, sessions);
    const pct = input.discountOn ? Math.min(1, Math.max(0, input.discountOn(addDays(input.fromDate, i)))) : 0;
    discountRaw += quality.costPerDay * pct;
    let next = weight;
    if (plan.direction !== 0) {
      const raw = ((kcal.targetKcal - kcal.maintenanceKcal) / kcalPerKg) * efficiency;
      next = weight + Math.max(-maxDailyChangeKg, Math.min(maxDailyChangeKg, raw));
      const goal = nutrition.goalKg;
      if (goal !== undefined && (plan.direction < 0 ? next <= goal : next >= goal)) {
        const reached = plan.direction < 0 ? weight <= goal : weight >= goal;
        const clamped =
          plan.direction < 0 ? Math.max(goal, bounds.minKg) : Math.min(goal, bounds.maxKg);
        next = reached ? weight : clamped;
        stopped ??= { reason: "meta", date };
        nutrition = { plan: nutritionConfig.defaultPlan, quality: nutrition.quality };
      }
      if (next <= bounds.minKg || next >= bounds.maxKg) {
        next = Math.min(bounds.maxKg, Math.max(bounds.minKg, next));
        if (nutrition.plan !== nutritionConfig.defaultPlan) {
          stopped ??= { reason: "limite", date };
          nutrition = { plan: nutritionConfig.defaultPlan, quality: nutrition.quality };
        }
      }
    }
    next = round2(next);
    logs.push({
      date,
      sessions: sessions.filter((t) => t !== "descanso").length,
      maintenanceKcal: kcal.maintenanceKcal,
      targetKcal: kcal.targetKcal,
      deltaKg: round2(next - weight),
      weightKg: next,
    });
    weight = next;
  });
  const gross = quality.costPerDay * list.length;
  const discount = discountAmount(gross, gross === 0 ? 0 : discountRaw / gross);
  return {
    weightKg: weight,
    nutrition,
    logs,
    toDate: addDays(input.fromDate, list.length),
    ...(stopped ? { stopped } : {}),
    gross,
    discount,
    cost: gross - discount,
  };
}

/* ------------------------------ projection ---------------------------- */

/** A boxer as the weight projection needs him. */
export type WeightedBoxer = {
  weightKg: number;
  /** Date `weightKg` is for; without it the weight is not projected. */
  weightDate?: string;
  heightCm?: number;
  age?: number;
  nutrition?: Nutrition;
};

/**
 * Weight on `date`: the saved weight carried forward with his plan, assuming
 * he does not train from then on. Dates up to the weight date return the
 * saved weight.
 */
export function projectWeight(boxer: WeightedBoxer, date: string): number {
  if (!boxer.weightDate || boxer.heightCm === undefined || boxer.age === undefined) {
    return boxer.weightKg;
  }
  const days = daysBetween(boxer.weightDate, date);
  if (days <= 0) return boxer.weightKg;
  return advanceNutrition({
    body: { heightCm: boxer.heightCm, weightKg: boxer.weightKg, age: boxer.age },
    nutrition: normalizeNutrition(boxer.nutrition),
    fromDate: boxer.weightDate,
    days,
  }).weightKg;
}

/* ---------------------------- dated weight ---------------------------- */

/** A stored weight is only meaningful with the date it is for. */
export type DatedWeight = { weightKg: number; weightDate: string };

/**
 * The only way to write a stored weight: `boxer` weighing `weightKg` on
 * `date`. Writing `weightKg` alone would leave `weightDate` pointing at
 * another day and every projection (weigh-ins, previews) would drift.
 */
export function withWeight<T extends object>(boxer: T, weightKg: number, date: string): T & DatedWeight {
  return { ...boxer, weightKg, weightDate: date };
}

function isGameDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
}

/**
 * The saved weight carried to `date` with his plan, as `projectWeight` sees
 * it (a lose/gain plan that reaches its goal or a limit on the way goes back
 * to keeping weight). A weight dated after `date`, or without a valid date,
 * is taken as the weight of `date`. Returns `boxer` itself when nothing moves.
 */
export function settleWeight<T extends WeightedBoxer>(boxer: T, date: string): T & DatedWeight {
  const from = boxer.weightDate;
  if (from === date) return boxer as T & DatedWeight;
  const days = isGameDate(from) ? daysBetween(from, date) : 0;
  if (days <= 0 || boxer.heightCm === undefined || boxer.age === undefined) {
    return withWeight(boxer, boxer.weightKg, date);
  }
  const run = advanceNutrition({
    body: { heightCm: boxer.heightCm, weightKg: boxer.weightKg, age: boxer.age },
    nutrition: normalizeNutrition(boxer.nutrition),
    fromDate: from!,
    days,
  });
  const nutrition = settleNutritionScope(run.nutrition, date);
  return {
    ...withWeight(boxer, run.weightKg, date),
    ...(boxer.nutrition ? { nutrition } : {}),
  };
}

export type WeightTrendPoint = { date: string; weightKg: number };

/** Day-by-day weights from the weight date up to `date` (the first point is today's weight). */
export function weightTrend(boxer: WeightedBoxer, date: string): WeightTrendPoint[] {
  const from = boxer.weightDate;
  if (!from || boxer.heightCm === undefined || boxer.age === undefined) {
    return [{ date, weightKg: boxer.weightKg }];
  }
  const days = Math.max(0, daysBetween(from, date));
  const run = advanceNutrition({
    body: { heightCm: boxer.heightCm, weightKg: boxer.weightKg, age: boxer.age },
    nutrition: normalizeNutrition(boxer.nutrition),
    fromDate: from,
    days,
  });
  return [
    { date: from, weightKg: boxer.weightKg },
    ...run.logs.map((l) => ({ date: l.date, weightKg: l.weightKg })),
  ];
}

/**
 * Days (without training) until a plan reaches `goalKg`; 0 when already
 * there, null when the plan never gets there (or not within the preview span).
 */
export function daysToReach(
  body: NutritionBody,
  nutrition: Nutrition,
  goalKg: number,
  efficiencyMult = 1,
): number | null {
  const direction = getPlan(nutrition.plan).direction;
  if (direction === 0) return Math.abs(body.weightKg - goalKg) < 0.05 ? 0 : null;
  if (direction < 0 ? body.weightKg <= goalKg : body.weightKg >= goalKg) return 0;
  const { minKg, maxKg } = weightBounds(body.heightCm);
  if (goalKg < minKg || goalKg > maxKg) return null;
  const { maxDays } = nutritionConfig.preview;
  const run = advanceNutrition({
    body,
    nutrition: { ...nutrition, goalKg },
    fromDate: "2000-01-01",
    days: maxDays,
    efficiencyMult,
  });
  const hit = run.stopped?.reason === "meta" ? run.stopped.date : null;
  return hit ? daysBetween("2000-01-01", hit) : null;
}

/** Margin (kg) a goal keeps inside a weight class. */
export function goalMarginKg(): number {
  return nutritionConfig.goal.marginKg;
}
