/**
 * Food of the gym's boxers while game days pass: the weight moves with the
 * plan and the training of each day, and the gym's cash box pays the food
 * (minus the best sponsor discount of every day).
 */
import { chargeCash, type GymState } from "@boxing-manager/sim-core/gym";
import {
  advanceNutrition,
  settleWeight,
  withWeight,
  type DaySessions,
  type NutritionStop,
} from "@boxing-manager/sim-core/nutrition";
import { foodSponsor, type SponsorshipState } from "@boxing-manager/sim-core/sponsors";
import { addDays } from "@boxing-manager/sim-core/training";
import type { ManagerBoxer } from "./types";

/** What one boxer ate in a stretch of days. */
export type BoxerFood = {
  boxerId: string;
  boxerName: string;
  days: number;
  fromKg: number;
  toKg: number;
  cost: number;
  discount: number;
  sponsor: string | null;
  stopped?: { reason: NutritionStop; date: string };
};

export type FoodRun = {
  boxers: ManagerBoxer[];
  gymState: GymState;
  food: BoxerFood[];
};

export type EatInput = {
  boxers: readonly ManagerBoxer[];
  gymState: GymState;
  sponsorship: Pick<SponsorshipState, "contracts">;
  gymId: string;
  fromDate: string;
  /** Sessions of each day for the boxers that train; the rest pass `days` without training. */
  training?: Record<string, readonly DaySessions[]>;
  days: number;
};

/** Days of food for every boxer of the gym (rivals do not eat on the gym's account). */
export function eatDays(input: EatInput): FoodRun {
  let gymState = input.gymState;
  const food: BoxerFood[] = [];
  const toDate = addDays(input.fromDate, input.days);
  const discountOn = (date: string) =>
    foodSponsor(input.sponsorship, input.gymId, date)?.pct ?? 0;
  const boxers = input.boxers.map((stored) => {
    if (stored.isRival || input.days <= 0) return stored;
    const b = settleWeight(stored, input.fromDate);
    const run = advanceNutrition({
      body: { heightCm: b.heightCm, weightKg: b.weightKg, age: b.age },
      nutrition: b.nutrition,
      fromDate: input.fromDate,
      days: input.training?.[b.id] ?? input.days,
      discountOn,
    });
    const sponsor = foodSponsor(input.sponsorship, input.gymId, input.fromDate);
    const covered = run.discount > 0 && sponsor ? ` (${sponsor.brandName} cubre ${Math.round((run.discount / run.gross) * 100)}%)` : "";
    gymState = chargeCash(gymState, {
      kind: "comida",
      label: `Comida de ${b.name}, ${input.days} ${input.days === 1 ? "día" : "días"}${covered}`,
      amount: run.cost,
      date: input.fromDate,
      boxerId: b.id,
    });
    food.push({
      boxerId: b.id,
      boxerName: b.name,
      days: input.days,
      fromKg: b.weightKg,
      toKg: run.weightKg,
      cost: run.cost,
      discount: run.discount,
      sponsor: run.discount > 0 && sponsor ? sponsor.brandName : null,
      ...(run.stopped ? { stopped: run.stopped } : {}),
    });
    return withWeight({ ...b, nutrition: run.nutrition }, run.weightKg, toDate);
  });
  return { boxers, gymState, food };
}

/**
 * Every stored weight dated `date` (see settleWeight). The store runs it on
 * every save, so a flow that moves the calendar or rewrites a weight can
 * never leave `weightKg` and `weightDate` out of step.
 */
export function datedWeights(boxers: ManagerBoxer[], date: string): ManagerBoxer[] {
  let changed = false;
  const out = boxers.map((b) => {
    const settled = settleWeight(b, date);
    if (settled !== b) changed = true;
    return settled;
  });
  return changed ? out : boxers;
}
