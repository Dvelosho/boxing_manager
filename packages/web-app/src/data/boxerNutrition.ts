/**
 * Food of the gym's boxers while game days pass: the weight moves with the
 * plan and the training of each day, and the gym's cash box pays the food
 * (minus the best sponsor discount of every day).
 */
import { chargeCash, type GymState } from "@boxing-manager/sim-core/gym";
import {
  advanceNutrition,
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
  const boxers = input.boxers.map((b) => {
    if (b.isRival || input.days <= 0) return b;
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
    return { ...b, weightKg: run.weightKg, nutrition: run.nutrition, weightDate: toDate };
  });
  return { boxers, gymState, food };
}
