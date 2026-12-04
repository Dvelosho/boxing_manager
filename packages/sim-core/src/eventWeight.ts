/**
 * Enrollment weight gate: can this boxer make an event's weigh-in in time
 * with a sensible nutrition plan? Used by tournament listing / enroll UI so
 * a short lead or a cross-class cut fails with a clear Spanish message
 * instead of a silent withdrawn on fight day.
 */

import { classIdealKg, classLimitKg, weightOnDay } from "./body.js";
import {
  advanceNutrition,
  daysToReach,
  defaultNutrition,
  getPlan,
  normalizeNutrition,
  type Nutrition,
  type NutritionBody,
} from "./nutrition.js";
import { resolveWeighIn, weighInConfig, type WeighRule, type WeightLimit } from "./weighIn.js";

/** Food quality used as the "sensible" player plan for enrollment checks. */
export const SENSIBLE_QUALITY = "buena";

export type EventWeightBody = NutritionBody & {
  weightClass: string;
  weightDate?: string;
  nutrition?: Nutrition;
};

export type EventWeightStatus = "ok" | "needs_plan" | "impossible";

export type EventWeightAssessment = {
  status: EventWeightStatus;
  classId: string;
  rule: WeighRule;
  limitKg: number | null;
  /** Safe weigh-in target (ideal of the event class). */
  targetKg: number | null;
  currentKg: number;
  /** Weight on fight day with the plan that would be used. */
  projectedKg: number;
  daysAvailable: number;
  /** Days a sensible plan needs to hit `targetKg`; 0 if already there. */
  daysNeeded: number | null;
  /** Plan to apply when status is `needs_plan` (or already OK). */
  recommended: Nutrition | null;
  /** Spanish copy for notices / lock reasons. */
  message: string;
};

function formatKg(n: number): string {
  return `${n.toFixed(1).replace(".", ",")} kg`;
}

/** Goal weight for an event class: ideal when capped, null when open. */
export function eventTargetKg(classId: string): number | null {
  return classLimitKg(classId) === null ? null : classIdealKg(classId);
}

/** Sensible cut/gain plan toward the event target (or maintain if already there). */
export function sensibleEventPlan(currentKg: number, classId: string): Nutrition {
  const target = eventTargetKg(classId);
  if (target === null) return { ...defaultNutrition(), quality: SENSIBLE_QUALITY };
  const delta = currentKg - target;
  if (Math.abs(delta) < 0.05) {
    return { plan: "mantener", quality: SENSIBLE_QUALITY };
  }
  return {
    plan: delta > 0 ? "bajar" : "subir",
    quality: SENSIBLE_QUALITY,
    goalKg: target,
    targetClass: classId,
  };
}

function makesLimit(weightKg: number, classId: string): boolean {
  return resolveWeighIn({ classId, rule: "strict" }, weightKg).outcome === "ok";
}

function projectWithPlan(
  body: NutritionBody,
  nutrition: Nutrition,
  fromDate: string,
  days: number,
): number {
  if (days <= 0) return body.weightKg;
  return advanceNutrition({ body, nutrition, fromDate, days }).weightKg;
}

/**
 * Can the boxer make `limit` by fight day?
 * - `ok`: current plan (or already under the limit) passes.
 * - `needs_plan`: a sensible cut/gain plan would pass; caller should apply it.
 * - `impossible`: even a sensible plan cannot close the gap in time.
 */
export function assessEventWeight(input: {
  body: EventWeightBody;
  limit: WeightLimit;
  /** Game date the weight is known for (usually today). */
  fromDate: string;
  daysAvailable: number;
}): EventWeightAssessment {
  const { limit, fromDate } = input;
  const daysAvailable = Math.max(0, Math.floor(input.daysAvailable));
  const body: NutritionBody = {
    heightCm: input.body.heightCm,
    weightKg: input.body.weightKg,
    age: input.body.age,
  };
  const currentKg =
    input.body.weightDate && input.body.weightDate !== fromDate
      ? weightOnDay(input.body, fromDate)
      : body.weightKg;
  const settled: NutritionBody = { ...body, weightKg: currentKg };
  const currentPlan = normalizeNutrition(input.body.nutrition);
  const limitKg = classLimitKg(limit.classId);
  const targetKg = eventTargetKg(limit.classId);
  const base = {
    classId: limit.classId,
    rule: limit.rule,
    limitKg,
    targetKg,
    currentKg,
    daysAvailable,
  };

  if (limitKg === null || targetKg === null) {
    return {
      ...base,
      status: "ok",
      projectedKg: currentKg,
      daysNeeded: 0,
      recommended: null,
      message: "Categoría abierta: no hay peso que dar.",
    };
  }

  if (makesLimit(currentKg, limit.classId)) {
    return {
      ...base,
      status: "ok",
      projectedKg: currentKg,
      daysNeeded: 0,
      recommended: null,
      message: `Ya das el peso de ${limit.classId} (${formatKg(currentKg)} / ${limitKg} kg).`,
    };
  }

  const projectedCurrent = projectWithPlan(settled, currentPlan, fromDate, daysAvailable);
  if (makesLimit(projectedCurrent, limit.classId)) {
    return {
      ...base,
      status: "ok",
      projectedKg: projectedCurrent,
      daysNeeded: 0,
      recommended: currentPlan,
      message: `Con tu plan actual llegas al peso a tiempo (${formatKg(projectedCurrent)} / ${limitKg} kg).`,
    };
  }

  // Plan aims at the ideal (safe margin), but feasibility is the weigh-in
  // pass line (limit + tolerance). A boxer can make the scale before hitting ideal.
  const recommended = sensibleEventPlan(currentKg, limit.classId);
  const passKg =
    getPlan(recommended.plan).direction < 0
      ? limitKg
      : Math.min(limitKg + weighInConfig.toleranceKg, targetKg);
  const daysNeeded = daysToReach(settled, recommended, passKg);
  const projectedSensible = projectWithPlan(settled, recommended, fromDate, daysAvailable);

  if (makesLimit(projectedSensible, limit.classId)) {
    const dir = getPlan(recommended.plan).direction < 0 ? "bajar" : "subir";
    const need = daysNeeded ?? daysAvailable;
    return {
      ...base,
      status: "needs_plan",
      projectedKg: projectedSensible,
      daysNeeded: need,
      recommended,
      message:
        `Para dar el peso de ${limit.classId} (${limitKg} kg) necesitas ${dir} ` +
        `hacia ${formatKg(targetKg)} (~${need} día${need === 1 ? "" : "s"}). ` +
        `Se aplicará un plan ${SENSIBLE_QUALITY} al inscribirte.`,
    };
  }

  const gap = Math.round((currentKg - limitKg - weighInConfig.toleranceKg) * 10) / 10;
  const needText =
    daysNeeded === null
      ? "no llegas con un plan razonable"
      : `necesitas ~${daysNeeded} días y solo hay ${daysAvailable}`;
  return {
    ...base,
    status: "impossible",
    projectedKg: projectedSensible,
    daysNeeded,
    recommended,
    message:
      `No puedes dar el peso de ${limit.classId} a tiempo ` +
      `(vas ${formatKg(currentKg)}, límite ${limitKg} kg` +
      `${gap > 0 ? `, te faltan ${formatKg(gap)}` : ""}: ${needText}). ` +
      `Elige otra fecha, otra categoría o un torneo de tu peso.`,
  };
}
