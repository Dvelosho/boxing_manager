/**
 * Headless multi-seed sim: create boxer → enroll in tournaments at various
 * lead times → run nutrition → weigh-in on fight day. Reports pass rates.
 *
 * Run: `pnpm --filter @boxing-manager/sim-core test tournament-weight-sim`
 */
import { describe, expect, it } from "vitest";
import { randomBody, classIdealKg, classLimitKg, weightClasses } from "../src/body.js";
import { createRng } from "../src/rng.js";
import {
  advanceNutrition,
  defaultNutrition,
  type Nutrition,
} from "../src/nutrition.js";
import { resolveWeighIn, weighInConfig, weightLimitFor } from "../src/weighIn.js";
import { championshipsConfig, novatosWindow } from "../src/championships.js";
import { getSpecialEvent } from "../src/career.js";
import { daysBetween } from "../src/training.js";

const SEEDS = 200;
const AGE = 22;
const FROM = "2026-03-02";

type PlanKind = "default" | "sensible" | "premium";

type Scenario = {
  id: string;
  boxerClass: string;
  /** Force start weight relative to boxer-class ideal, or absolute kg. */
  start: "generated" | "above_ideal" | "below_ideal" | "above_limit" | number;
  eventClass: string;
  leadDays: number;
  plan: PlanKind;
  rule: "strict" | "fine";
};

function startWeight(
  classId: string,
  start: Scenario["start"],
  seed: number,
): { heightCm: number; weightKg: number; complexion: string } {
  const body = randomBody(createRng(seed), classId, AGE);
  const ideal = classIdealKg(classId);
  const limit = classLimitKg(classId);
  if (start === "generated") return body;
  if (start === "above_ideal") return { ...body, weightKg: Math.round((ideal + 0.9) * 10) / 10 };
  if (start === "below_ideal") return { ...body, weightKg: Math.round((ideal - 0.9) * 10) / 10 };
  if (start === "above_limit") {
    const over = limit === null ? ideal + 5 : limit + 2;
    return { ...body, weightKg: Math.round(over * 10) / 10 };
  }
  return { ...body, weightKg: start };
}

function fightDayWeight(
  body: { heightCm: number; weightKg: number },
  nutrition: Nutrition,
  days: number,
): number {
  if (days <= 0) return body.weightKg;
  return advanceNutrition({
    body: { ...body, age: AGE },
    nutrition,
    fromDate: FROM,
    days,
  }).weightKg;
}

function runScenario(s: Scenario, seeds = SEEDS): { pass: number; total: number; rate: number } {
  let pass = 0;
  for (let i = 0; i < seeds; i++) {
    const body = startWeight(s.boxerClass, s.start, 10_000 + i * 17 + s.id.length * 3);
    const goal = s.plan === "default" ? body.weightKg : classIdealKg(s.eventClass);
    const nutr: Nutrition =
      s.plan === "default"
        ? defaultNutrition()
        : {
            plan: body.weightKg > goal ? "bajar" : body.weightKg < goal ? "subir" : "mantener",
            quality: s.plan === "premium" ? "premium" : "buena",
            ...(body.weightKg === goal ? {} : { goalKg: goal }),
          };
    const kg = fightDayWeight(body, nutr, s.leadDays);
    const result = resolveWeighIn({ classId: s.eventClass, rule: s.rule }, kg);
    if (result.outcome === "ok") pass++;
  }
  return { pass, total: seeds, rate: pass / seeds };
}

const NOV_LEAD = championshipsConfig.novatos.daysUntilStart;
const NOV_CLASS = getSpecialEvent("torneo_novatos")!.weightClass!;
const GALA_CLASS = getSpecialEvent("gala_regional")!.weightClass!;
const SPECIAL_LEAD = championshipsConfig.weightGate.specialMinLeadDays;

const SCENARIOS: Scenario[] = [
  {
    id: "novatos_ligero_default",
    boxerClass: "ligero",
    start: "generated",
    eventClass: NOV_CLASS,
    leadDays: NOV_LEAD,
    plan: "default",
    rule: "strict",
  },
  {
    id: "novatos_ligero_sensible",
    boxerClass: "ligero",
    start: "generated",
    eventClass: NOV_CLASS,
    leadDays: NOV_LEAD,
    plan: "sensible",
    rule: "strict",
  },
  {
    id: "novatos_welter_default",
    boxerClass: "welter",
    start: "generated",
    eventClass: NOV_CLASS,
    leadDays: NOV_LEAD,
    plan: "default",
    rule: "strict",
  },
  {
    id: "novatos_welter_sensible",
    boxerClass: "welter",
    start: "generated",
    eventClass: NOV_CLASS,
    leadDays: NOV_LEAD,
    plan: "sensible",
    rule: "strict",
  },
  {
    id: "novatos_welter_sensible_3d_legacy",
    boxerClass: "welter",
    start: "generated",
    eventClass: NOV_CLASS,
    leadDays: 3,
    plan: "sensible",
    rule: "strict",
  },
  {
    id: "novatos_mediano_sensible",
    boxerClass: "mediano",
    start: "generated",
    eventClass: NOV_CLASS,
    leadDays: NOV_LEAD,
    plan: "sensible",
    rule: "strict",
  },
  {
    id: "friendly_over_3d_sensible",
    boxerClass: "ligero",
    start: "above_limit",
    eventClass: "ligero",
    leadDays: 3,
    plan: "sensible",
    rule: "fine",
  },
  {
    id: "friendly_over_14d_sensible",
    boxerClass: "ligero",
    start: "above_limit",
    eventClass: "ligero",
    leadDays: 14,
    plan: "sensible",
    rule: "fine",
  },
  {
    id: "friendly_over_21d_premium",
    boxerClass: "ligero",
    start: "above_limit",
    eventClass: "ligero",
    leadDays: 21,
    plan: "premium",
    rule: "fine",
  },
  {
    id: "own_above_ideal_3d_default",
    boxerClass: "welter",
    start: "above_ideal",
    eventClass: "welter",
    leadDays: 3,
    plan: "default",
    rule: "strict",
  },
  {
    id: "own_above_ideal_3d_sensible",
    boxerClass: "welter",
    start: "above_ideal",
    eventClass: "welter",
    leadDays: 3,
    plan: "sensible",
    rule: "strict",
  },
  {
    id: "own_below_ideal_3d_default",
    boxerClass: "welter",
    start: "below_ideal",
    eventClass: "welter",
    leadDays: 3,
    plan: "default",
    rule: "strict",
  },
  {
    id: "gala_welter_default",
    boxerClass: "welter",
    start: "generated",
    eventClass: GALA_CLASS,
    leadDays: SPECIAL_LEAD,
    plan: "default",
    rule: "strict",
  },
  {
    id: "gala_ligero_sensible",
    boxerClass: "ligero",
    start: "generated",
    eventClass: GALA_CLASS,
    leadDays: SPECIAL_LEAD,
    plan: "sensible",
    rule: "strict",
  },
  {
    id: "gala_mediano_sensible",
    boxerClass: "mediano",
    start: "generated",
    eventClass: GALA_CLASS,
    leadDays: SPECIAL_LEAD,
    plan: "sensible",
    rule: "strict",
  },
  {
    id: "sameday_own_default",
    boxerClass: "ligero",
    start: "generated",
    eventClass: "ligero",
    leadDays: 0,
    plan: "default",
    rule: "strict",
  },
  {
    id: "sameday_over_sensible",
    boxerClass: "ligero",
    start: "above_limit",
    eventClass: "ligero",
    leadDays: 0,
    plan: "sensible",
    rule: "strict",
  },
];

describe("tournament weight simulation (baseline / regression)", () => {
  it("reports pass rates across seeds, lead times, plans and tiers", () => {
    const rows = SCENARIOS.map((s) => ({ id: s.id, ...runScenario(s) }));
    // eslint-disable-next-line no-console
    console.log(
      "\n[tournament-weight-sim]\n" +
        rows.map((r) => `${r.id}: ${(r.rate * 100).toFixed(1)}% (${r.pass}/${r.total})`).join("\n"),
    );

    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));

    // After fix: novatos lead ≥14 so welter + sensible makes ligero.
    expect(NOV_LEAD).toBeGreaterThanOrEqual(14);
    expect(byId.novatos_ligero_default!.rate).toBeGreaterThan(0.95);
    expect(byId.novatos_welter_sensible!.rate).toBeGreaterThan(0.95);
    // Legacy 3-day lead still fails (documents why the gate exists).
    expect(byId.novatos_welter_sensible_3d_legacy!.rate).toBeLessThan(0.05);
    // Two-class cuts still need the enrollment block.
    expect(byId.novatos_mediano_sensible!.rate).toBeLessThan(0.05);
    // Without a cut plan, welter still misses ligero even with 14 days.
    expect(byId.novatos_welter_default!.rate).toBeLessThan(0.05);

    expect(byId.friendly_over_14d_sensible!.rate).toBeGreaterThan(0.95);
    expect(byId.friendly_over_3d_sensible!.rate).toBeLessThan(0.05);
    expect(byId.gala_mediano_sensible!.rate).toBeGreaterThan(0.95);
    expect(byId.sameday_over_sensible!.rate).toBe(0);

    expect(novatosWindow(FROM).startsOn).toBeTruthy();
    expect(weightLimitFor({ eventType: "friendly", specialEventId: "torneo_novatos" })?.classId).toBe(
      NOV_CLASS,
    );
    expect(weighInConfig.toleranceKg).toBeGreaterThanOrEqual(0);
    expect(daysBetween(FROM, novatosWindow(FROM).startsOn)).toBe(NOV_LEAD);
    expect(weightClasses().length).toBeGreaterThan(0);
  });
});
