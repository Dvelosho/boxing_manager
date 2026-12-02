/**
 * Food of the gym's boxers while game days pass: the weight moves with the
 * plan and the training of each day, and the gym's cash box pays the food
 * (minus the best sponsor discount of every day).
 */
import { chargeCash, type GymState } from "@boxing-manager/sim-core/gym";
import {
  advanceNutrition,
  getQuality,
  settleWeight,
  withWeight,
  type DaySessions,
  type NutritionStop,
  type QualityId,
} from "@boxing-manager/sim-core/nutrition";
import { foodSponsor, type SponsorshipState } from "@boxing-manager/sim-core/sponsors";
import type { FoodPerk } from "@boxing-manager/sim-core/storyEvents";
import { addDays } from "@boxing-manager/sim-core/training";
import type { ManagerBoxer } from "./types";

function betterQuality(a: QualityId, b: QualityId | undefined): QualityId {
  if (!b) return a;
  const rank = (id: string) => getQuality(id).costPerDay;
  return rank(b) > rank(a) ? b : a;
}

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
  /** Temporary story food perk (quality bump and/or discount). */
  foodPerk?: FoodPerk | null;
  /** Extra efficiency while a day-nutritionist is hired (1 = none). */
  efficiencyMult?: number;
};

/** Days of food for every boxer of the gym (rivals do not eat on the gym's account). */
export function eatDays(input: EatInput): FoodRun {
  let gymState = input.gymState;
  const food: BoxerFood[] = [];
  const toDate = addDays(input.fromDate, input.days);
  const perk = input.foodPerk ?? null;
  const efficiencyMult = input.efficiencyMult ?? 1;
  const discountOn = (date: string) => {
    const sponsorPct = foodSponsor(input.sponsorship, input.gymId, date)?.pct ?? 0;
    return Math.max(sponsorPct, perk?.discountPct ?? 0);
  };
  const boxers = input.boxers.map((stored) => {
    if (stored.isRival || input.days <= 0) return stored;
    const b = settleWeight(stored, input.fromDate);
    const nutrition = {
      ...b.nutrition,
      quality: betterQuality(b.nutrition.quality, perk?.quality),
    };
    const run = advanceNutrition({
      body: { heightCm: b.heightCm, weightKg: b.weightKg, age: b.age },
      nutrition,
      fromDate: input.fromDate,
      days: input.training?.[b.id] ?? input.days,
      discountOn,
      efficiencyMult,
    });
    // Keep the boxer's saved quality; the perk only applies while it lasts.
    const savedNutrition = { ...run.nutrition, quality: b.nutrition.quality };
    const sponsor = foodSponsor(input.sponsorship, input.gymId, input.fromDate);
    const coverParts: string[] = [];
    if (run.discount > 0 && sponsor) {
      coverParts.push(
        `${sponsor.brandName} cubre ${Math.round((run.discount / run.gross) * 100)}%`,
      );
    } else if (run.discount > 0 && perk) {
      coverParts.push(`${perk.label} cubre ${Math.round((run.discount / run.gross) * 100)}%`);
    }
    const covered = coverParts.length > 0 ? ` (${coverParts.join("; ")})` : "";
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
      sponsor:
        run.discount > 0
          ? sponsor?.brandName ?? (perk ? perk.label : null)
          : null,
      ...(run.stopped ? { stopped: run.stopped } : {}),
    });
    return withWeight({ ...b, nutrition: savedNutrition }, run.weightKg, toDate);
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
