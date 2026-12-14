import { describe, expect, it } from "vitest";
import {
  activityFactor,
  advanceNutrition,
  basalKcal,
  dayCalories,
  daysToReach,
  defaultNutrition,
  foodCostPerDay,
  normalizeNutrition,
  nutritionConfig,
  nutritionOnDate,
  projectWeight,
  settleNutritionScope,
  settleWeight,
  weightBounds,
  weightTrend,
  withWeight,
} from "../src/nutrition.js";
import { addDays } from "../src/training.js";
import {
  adjacentClasses,
  canChangeClass,
  classGoalKg,
  feasibleClassChanges,
  classLimitKg,
  weightClassOfWeight,
  weightOnDay,
} from "../src/body.js";

const BODY = { heightCm: 175, weightKg: 64, age: 22 };
const D0 = "2026-03-02";
const plan = (p: string, quality = "buena") => ({ plan: p, quality });

describe("calories", () => {
  it("grow with weight and height, and shrink with age", () => {
    expect(basalKcal({ ...BODY, weightKg: 70 })).toBeGreaterThan(basalKcal(BODY));
    expect(basalKcal({ ...BODY, heightCm: 185 })).toBeGreaterThan(basalKcal(BODY));
    expect(basalKcal({ ...BODY, age: 35 })).toBeLessThan(basalKcal(BODY));
  });

  it("training raises what the body spends, and every plan eats a share of it", () => {
    expect(activityFactor(["cardio", "pesas"])).toBeGreaterThan(activityFactor([]));
    expect(activityFactor(["descanso"])).toBe(activityFactor([]));
    const rest = dayCalories(BODY, "mantener", []);
    const trained = dayCalories(BODY, "mantener", ["sparring", "cardio"]);
    expect(trained.maintenanceKcal).toBeGreaterThan(rest.maintenanceKcal);
    expect(rest.targetKcal).toBe(rest.maintenanceKcal);
    expect(dayCalories(BODY, "bajar", []).targetKcal).toBeLessThan(rest.maintenanceKcal);
    expect(dayCalories(BODY, "subir", []).targetKcal).toBeGreaterThan(rest.maintenanceKcal);
  });
});

describe("advanceNutrition", () => {
  it("keeping the plan keeps the weight; lose and gain move it the right way", () => {
    const keep = advanceNutrition({ body: BODY, nutrition: plan("mantener"), fromDate: D0, days: 7 });
    const lose = advanceNutrition({ body: BODY, nutrition: plan("bajar"), fromDate: D0, days: 7 });
    const gain = advanceNutrition({ body: BODY, nutrition: plan("subir"), fromDate: D0, days: 7 });
    expect(keep.weightKg).toBe(64);
    expect(lose.weightKg).toBeLessThan(63);
    expect(gain.weightKg).toBeGreaterThan(65);
    expect(lose.logs).toHaveLength(7);
    expect(lose.toDate).toBe("2026-03-09");
    expect(lose.logs[0]!.date).toBe("2026-03-03");
  });

  it("is deterministic and does not depend on how the days are split", () => {
    const run = (days: number, weightKg = 64, from = D0) =>
      advanceNutrition({ body: { ...BODY, weightKg }, nutrition: plan("bajar"), fromDate: from, days });
    expect(run(9)).toEqual(run(9));
    const a = run(4);
    const b = run(5, a.weightKg, a.toDate);
    expect(b.weightKg).toBe(run(9).weightKg);
  });

  it("training days change how much he loses; better food loses faster", () => {
    const days = (n: number, sessions: string[]) => Array.from({ length: n }, () => sessions);
    const rest = advanceNutrition({ body: BODY, nutrition: plan("bajar"), fromDate: D0, days: days(5, []) });
    const hard = advanceNutrition({ body: BODY, nutrition: plan("bajar"), fromDate: D0, days: days(5, ["sparring", "cardio"]) });
    expect(hard.weightKg).not.toBe(rest.weightKg);
    const loss = (q: string) =>
      64 - advanceNutrition({ body: BODY, nutrition: plan("bajar", q), fromDate: D0, days: 7 }).weightKg;
    expect(loss("basica")).toBeLessThan(loss("buena"));
    expect(loss("buena")).toBeLessThan(loss("premium"));
  });

  it("never changes more than the daily cap", () => {
    const run = advanceNutrition({ body: BODY, nutrition: plan("bajar", "premium"), fromDate: D0, days: 10 });
    for (const log of run.logs) {
      expect(Math.abs(log.deltaKg)).toBeLessThanOrEqual(nutritionConfig.energy.maxDailyChangeKg + 1e-9);
    }
  });

  it("making weight is not hard: a few kilos in about two weeks on basic food", () => {
    expect(daysToReach(BODY, plan("bajar", "basica"), 60)).toBeLessThanOrEqual(16);
    expect(daysToReach(BODY, plan("bajar", "premium"), 60)).toBeLessThan(daysToReach(BODY, plan("bajar", "basica"), 60)!);
    expect(daysToReach(BODY, plan("bajar"), 70)).toBe(0);
    expect(daysToReach(BODY, plan("mantener"), 60)).toBeNull();
  });

  it("stops at the goal and goes back to keeping weight", () => {
    const run = advanceNutrition({
      body: BODY,
      nutrition: { plan: "bajar", quality: "buena", goalKg: 62, targetClass: "ligero" },
      fromDate: D0,
      days: 20,
    });
    expect(run.weightKg).toBe(62);
    expect(run.nutrition).toEqual({ plan: "mantener", quality: "buena" });
    expect(run.stopped?.reason).toBe("meta");
    const reachedOn = run.logs.findIndex((l) => l.weightKg === 62);
    expect(run.logs.slice(reachedOn).every((l) => l.weightKg === 62)).toBe(true);
  });

  it("a goal already passed does not move the weight", () => {
    const run = advanceNutrition({
      body: { ...BODY, weightKg: 60 },
      nutrition: { plan: "bajar", quality: "buena", goalKg: 62 },
      fromDate: D0,
      days: 3,
    });
    expect(run.weightKg).toBe(60);
    expect(run.nutrition.plan).toBe("mantener");
  });

  it("never leaves the healthy range of the body", () => {
    const { minKg, maxKg } = weightBounds(BODY.heightCm);
    const lose = advanceNutrition({ body: BODY, nutrition: plan("bajar", "premium"), fromDate: D0, days: 200 });
    expect(lose.weightKg).toBe(minKg);
    expect(lose.stopped?.reason).toBe("limite");
    expect(lose.nutrition.plan).toBe("mantener");
    const gain = advanceNutrition({ body: BODY, nutrition: plan("subir", "premium"), fromDate: D0, days: 400 });
    expect(gain.weightKg).toBe(maxKg);
  });

  it("charges the food per day and applies the sponsor discount day by day", () => {
    const run = advanceNutrition({ body: BODY, nutrition: plan("mantener", "buena"), fromDate: D0, days: 10 });
    expect(run.gross).toBe(10 * foodCostPerDay("buena"));
    expect(run.discount).toBe(0);
    expect(run.cost).toBe(run.gross);
    const half = advanceNutrition({
      body: BODY,
      nutrition: plan("mantener", "buena"),
      fromDate: D0,
      days: 10,
      discountOn: () => 0.5,
    });
    expect(half.discount).toBe(Math.round(run.gross * 0.5));
    expect(half.cost).toBe(run.gross - half.discount);
    const partial = advanceNutrition({
      body: BODY,
      nutrition: plan("mantener", "buena"),
      fromDate: D0,
      days: 10,
      discountOn: (d) => (d <= "2026-03-06" ? 1 : 0),
    });
    expect(partial.discount).toBe(Math.round(run.gross * 0.5));
    expect(advanceNutrition({ body: BODY, nutrition: plan("bajar"), fromDate: D0, days: 0 }).cost).toBe(0);
  });

  it("food quality costs grow with the quality", () => {
    expect(foodCostPerDay("basica")).toBeLessThan(foodCostPerDay("buena"));
    expect(foodCostPerDay("buena")).toBeLessThan(foodCostPerDay("premium"));
  });
});

describe("projection", () => {
  const boxer = { weightKg: 63, weightDate: D0, heightCm: 175, age: 22, nutrition: plan("bajar") };

  it("matches advancing day by day", () => {
    const run = advanceNutrition({ body: BODY, nutrition: plan("bajar"), fromDate: D0, days: 6 });
    expect(projectWeight({ ...boxer, weightKg: 64 }, "2026-03-08")).toBe(run.weightKg);
    const trend = weightTrend({ ...boxer, weightKg: 64 }, "2026-03-08");
    expect(trend).toHaveLength(7);
    expect(trend[0]).toEqual({ date: D0, weightKg: 64 });
    expect(trend.at(-1)!.weightKg).toBe(run.weightKg);
  });

  it("returns the saved weight for the past and for boxers without nutrition data", () => {
    expect(projectWeight(boxer, D0)).toBe(63);
    expect(projectWeight(boxer, "2026-01-01")).toBe(63);
    expect(projectWeight({ weightKg: 63 }, "2027-01-01")).toBe(63);
    expect(projectWeight({ ...boxer, nutrition: undefined }, "2026-03-20")).toBe(63);
  });
});

describe("dated weight", () => {
  const boxer = { weightKg: 64, weightDate: D0, heightCm: 175, age: 22, nutrition: plan("bajar") };
  const later = (days: number) => addDays(D0, days);

  it("withWeight always writes the weight with the date it is for", () => {
    const moved = withWeight({ ...boxer, name: "X" }, 61.5, later(3));
    expect(moved).toMatchObject({ name: "X", weightKg: 61.5, weightDate: later(3), nutrition: boxer.nutrition });
    expect(boxer.weightKg).toBe(64);
    expect(projectWeight(moved, later(3))).toBe(61.5);
  });

  it("settleWeight on the weight date changes nothing (same object)", () => {
    expect(settleWeight(boxer, D0)).toBe(boxer);
  });

  it("settleWeight carries the weight forward like the projection", () => {
    const settled = settleWeight(boxer, later(5));
    expect(settled.weightDate).toBe(later(5));
    expect(settled.weightKg).toBe(projectWeight(boxer, later(5)));
    expect(projectWeight(settled, later(5))).toBe(projectWeight(boxer, later(5)));
  });

  it("settling on the way gives the same weight as one jump, also when the goal is reached", () => {
    const goal = { ...boxer, nutrition: { ...plan("bajar"), goalKg: 63 } };
    const jump = projectWeight(goal, later(30));
    let step: typeof goal = goal;
    for (let d = 1; d <= 30; d++) step = settleWeight(step, later(d));
    expect(step.weightKg).toBe(jump);
    expect(step.weightKg).toBe(63);
    expect(step.nutrition.plan).toBe(nutritionConfig.defaultPlan);
    expect(settleWeight(goal, later(9))).toMatchObject({ weightKg: projectWeight(goal, later(9)) });
  });

  it("a weight dated in the future, or without a valid date, becomes the weight of the day", () => {
    expect(settleWeight({ ...boxer, weightDate: later(4) }, D0)).toMatchObject({ weightKg: 64, weightDate: D0 });
    expect(settleWeight({ ...boxer, weightDate: "ayer" }, D0)).toMatchObject({ weightKg: 64, weightDate: D0 });
    expect(settleWeight({ weightKg: 70 }, D0)).toEqual({ weightKg: 70, weightDate: D0 });
    expect(settleWeight({ weightKg: 70, weightDate: "2026-02-30x" }, D0).weightDate).toBe(D0);
  });

  it("weightOnDay agrees with the settled weight on any later day", () => {
    const settled = settleWeight(boxer, later(4));
    for (const d of [4, 6, 12]) expect(weightOnDay(settled, later(d))).toBe(weightOnDay(boxer, later(d)));
  });
});

describe("normalizeNutrition", () => {
  it("fills missing or unknown values with the defaults", () => {
    expect(normalizeNutrition(undefined)).toEqual(defaultNutrition());
    expect(normalizeNutrition({ plan: "ayuno", quality: "oro" })).toEqual(defaultNutrition());
    expect(normalizeNutrition({ plan: "subir", quality: "premium", goalKg: 66, targetClass: "welter" })).toEqual({
      plan: "subir",
      quality: "premium",
      goalKg: 66,
      targetClass: "welter",
    });
    expect(normalizeNutrition({ plan: "mantener", quality: "buena", goalKg: 66 })).toEqual({
      plan: "mantener",
      quality: "buena",
    });
  });
});

describe("class changes", () => {
  it("lists the classes right above and below", () => {
    expect(adjacentClasses("ligero")).toEqual({ down: "pluma", up: "welter" });
    expect(adjacentClasses("mosca")).toEqual({ up: "gallo" });
    expect(adjacentClasses("pesado")).toEqual({ down: "semipesado" });
    expect(adjacentClasses("nada")).toEqual({});
  });

  it("a goal weight sits safely inside the target class", () => {
    const down = classGoalKg("pluma", "down");
    expect(down).toBeLessThan(classLimitKg("pluma")!);
    expect(weightClassOfWeight(down)).toBe("pluma");
    const up = classGoalKg("welter", "up");
    expect(up).toBeGreaterThan(classLimitKg("ligero")!);
    expect(weightClassOfWeight(up)).toBe("welter");
  });

  it("a boxer can move to a class only when his weight is already in it", () => {
    expect(canChangeClass(60, "ligero")).toBe(true);
    expect(canChangeClass(60, "pluma")).toBe(false);
    expect(canChangeClass(56.5, "pluma")).toBe(true);
  });

  it("lists feasible class changes by height and healthy BMI", () => {
    const mid = feasibleClassChanges({
      currentClass: "mediano",
      heightCm: 185,
      age: 24,
    });
    expect(mid.some((c) => c.id === "semipesado" && c.direction === "up")).toBe(true);
    expect(mid.some((c) => c.id === "pesado")).toBe(true);
    const short = feasibleClassChanges({
      currentClass: "ligero",
      heightCm: 166,
      age: 22,
    });
    expect(short.some((c) => c.id === "pesado")).toBe(false);
  });

  it("contextura blocks class changes outside the build's range", () => {
    const thin = feasibleClassChanges({
      currentClass: "ligero",
      heightCm: 178,
      age: 24,
      complexion: "ligera",
    });
    expect(thin.some((c) => c.id === "welter" || c.id === "mediano" || c.id === "pesado")).toBe(
      false,
    );
    expect(thin.some((c) => c.id === "pluma")).toBe(true);
    const strong = feasibleClassChanges({
      currentClass: "ligero",
      heightCm: 178,
      age: 24,
      complexion: "robusta",
    });
    expect(strong.some((c) => c.id === "mosca" || c.id === "gallo" || c.id === "pluma")).toBe(
      false,
    );
    expect(strong.some((c) => c.id === "welter")).toBe(true);
  });
});

describe("nutrition scope", () => {
  it("legacy saves without scope keep working as always-on", () => {
    const n = normalizeNutrition({ plan: "bajar", quality: "buena" });
    expect(n.scope).toBeUndefined();
    expect(nutritionOnDate(n, D0).plan).toBe("bajar");
  });

  it("solo hoy expires after the save day", () => {
    const n = normalizeNutrition({
      plan: "bajar",
      quality: "premium",
      scope: "hoy",
      scopeEndsOn: D0,
    });
    expect(nutritionOnDate(n, D0).plan).toBe("bajar");
    expect(nutritionOnDate(n, "2026-03-03").plan).toBe("mantener");
    expect(settleNutritionScope(n, "2026-03-03")).toMatchObject({
      plan: "mantener",
      quality: "premium",
      scope: "siempre",
    });
  });

  it("advanceNutrition stops applying a timed plan after scopeEndsOn", () => {
    const run = advanceNutrition({
      body: BODY,
      nutrition: {
        plan: "bajar",
        quality: "buena",
        scope: "hoy",
        scopeEndsOn: D0,
      },
      fromDate: D0,
      days: 3,
    });
    // Day D0 uses bajar; later days keep weight.
    expect(run.logs[0]!.deltaKg).toBeLessThan(0);
    expect(run.logs.slice(1).every((l) => l.deltaKg === 0)).toBe(true);
    expect(run.nutrition.plan).toBe("mantener");
  });
});
