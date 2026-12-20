import { describe, expect, it } from "vitest";
import { classIdealKg, classLimitKg, randomBody } from "../src/body.js";
import { createRng } from "../src/rng.js";
import { defaultNutrition } from "../src/nutrition.js";
import {
  assessEventWeight,
  eventTargetKg,
  sensibleEventPlan,
  SENSIBLE_QUALITY,
} from "../src/eventWeight.js";
import {
  applyWeightGateToListing,
  assessListingWeight,
  championshipsConfig,
  defaultEnrollmentLeadDays,
  enrollmentFightDate,
  enrollmentWeightLimit,
  listEventsForBoxer,
} from "../src/championships.js";

const FROM = "2026-03-02";

describe("eventWeight gate", () => {
  it("already on weight is ok with no plan change", () => {
    const body = randomBody(createRng(1), "ligero", 22);
    const a = assessEventWeight({
      body: { ...body, weightClass: "ligero", age: 22, nutrition: defaultNutrition() },
      limit: { classId: "ligero", rule: "strict" },
      fromDate: FROM,
      daysAvailable: 3,
    });
    expect(a.status).toBe("ok");
    expect(a.daysNeeded).toBe(0);
    expect(a.recommended).toBeNull();
  });

  it("short lead + large gap is impossible; longer lead needs a sensible plan", () => {
    const body = randomBody(createRng(2), "welter", 22);
    const short = assessEventWeight({
      body: { ...body, weightClass: "welter", age: 22, nutrition: defaultNutrition() },
      limit: { classId: "ligero", rule: "strict" },
      fromDate: FROM,
      daysAvailable: 3,
    });
    expect(short.status).toBe("impossible");
    expect(short.message).toMatch(/peso/i);

    const long = assessEventWeight({
      body: { ...body, weightClass: "welter", age: 22, nutrition: defaultNutrition() },
      limit: { classId: "ligero", rule: "strict" },
      fromDate: FROM,
      daysAvailable: championshipsConfig.novatos.daysUntilStart,
    });
    expect(long.status).toBe("needs_plan");
    expect(long.recommended).toMatchObject({
      plan: "bajar",
      quality: SENSIBLE_QUALITY,
      goalKg: eventTargetKg("ligero"),
    });
    expect(long.daysNeeded).toBeGreaterThan(0);
    expect(long.daysNeeded!).toBeLessThanOrEqual(championshipsConfig.novatos.daysUntilStart);
  });

  it("sensible plan aims at class ideal inside the limit", () => {
    const plan = sensibleEventPlan(66, "ligero");
    expect(plan.plan).toBe("bajar");
    expect(plan.goalKg).toBe(classIdealKg("ligero"));
    expect(plan.goalKg!).toBeLessThan(classLimitKg("ligero")!);
  });

  it("listing gate locks mediano for novatos and leaves ligero open", () => {
    const field = [
      {
        id: "a",
        name: "A",
        popularity: 10,
        weightClass: "mediano",
        wins: 0,
        losses: 0,
        draws: 0,
      },
    ];
    const listing = listEventsForBoxer(field[0]!, field).find((e) => e.kind === "novatos")!;
    const medianoBody = {
      ...randomBody(createRng(9), "mediano", 22),
      weightClass: "mediano",
      age: 22,
      nutrition: defaultNutrition(),
    };
    const locked = applyWeightGateToListing(listing, medianoBody, FROM);
    expect(locked.locked).toBe(true);
    expect(locked.lockReason).toMatch(/peso/i);

    const ligeroBody = {
      ...randomBody(createRng(3), "ligero", 22),
      weightClass: "ligero",
      age: 22,
      nutrition: defaultNutrition(),
    };
    const open = applyWeightGateToListing(
      { ...listing, locked: false, eligible: true, lockReason: null },
      ligeroBody,
      FROM,
    );
    expect(open.locked).toBe(false);
  });

  it("enrollment fight date uses novatos window and stretches specials", () => {
    expect(defaultEnrollmentLeadDays("novatos")).toBe(14);
    expect(defaultEnrollmentLeadDays("special")).toBe(
      championshipsConfig.weightGate.specialMinLeadDays,
    );
    const needs = assessListingWeight(
      {
        kind: "circuit",
        eventType: "ranking",
        specialEventId: "gala_regional",
      },
      {
        ...randomBody(createRng(4), "mediano", 22),
        weightClass: "mediano",
        age: 22,
        nutrition: defaultNutrition(),
      },
      FROM,
    );
    expect(needs?.status).toBe("needs_plan");
    const date = enrollmentFightDate("circuit", FROM, needs);
    expect(date > FROM).toBe(true);
  });

  it("la velada diaria no pide pesaje; ranking y torneos sí", () => {
    expect(
      enrollmentWeightLimit(
        { eventType: "friendly", specialEventId: "evento_diario" },
        "welter",
      ),
    ).toBeUndefined();
    expect(
      enrollmentWeightLimit({ eventType: "ranking" }, "welter"),
    ).toEqual({ classId: "welter", rule: "fine" });
    expect(
      enrollmentWeightLimit(
        { eventType: "friendly", specialEventId: "torneo_novatos" },
        "ligero",
      ),
    ).toEqual({ classId: "ligero", rule: "strict" });
  });
});
