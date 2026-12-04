import { describe, expect, it } from "vitest";
import {
  allowedWeightClasses,
  baseWeight,
  bodyConfig,
  bodyForId,
  classIdealKg,
  classLimitKg,
  classWeightRange,
  clampReach,
  complexionAllowsClass,
  defaultReach,
  feasibleClassChanges,
  getComplexion,
  heightRange,
  normalizeWeightClassId,
  randomBody,
  reachAccuracyBonus,
  reachRange,
  weightClassLabel,
  weightClassOfWeight,
  weightClasses,
  weightOnDay,
} from "../src/body.js";
import { createRng } from "../src/rng.js";

const IDS = weightClasses().map((c) => c.id);

describe("weight classes", () => {
  it("has the eight simplified classes, lightest first", () => {
    expect(IDS).toEqual([
      "mosca",
      "gallo",
      "pluma",
      "ligero",
      "welter",
      "mediano",
      "semipesado",
      "pesado",
    ]);
  });

  it("puts a weight in the lightest class whose limit it does not exceed", () => {
    for (const c of weightClasses()) {
      if (c.maxKg === null) continue;
      expect(weightClassOfWeight(c.maxKg)).toBe(c.id);
    }
    const first = weightClasses()[0]!;
    expect(weightClassOfWeight(first.maxKg! + 0.1)).toBe(IDS[1]);
    expect(weightClassOfWeight(40)).toBe("mosca");
    expect(weightClassOfWeight(120)).toBe("pesado");
  });

  it("the open class has no limit; the others stack above the previous limit", () => {
    expect(classLimitKg("pesado")).toBeNull();
    expect(classLimitKg("ligero")).toBe(61);
    expect(classWeightRange("mosca").minKg).toBe(bodyConfig.floorKg);
    expect(classWeightRange("gallo").minKg).toBe(classLimitKg("mosca"));
    expect(classWeightRange("pesado").maxKg).toBe(bodyConfig.openCapKg);
  });

  it("reads old names: labels with accents, casing and the old Medio", () => {
    expect(normalizeWeightClassId("Ligero")).toBe("ligero");
    expect(normalizeWeightClassId("Medio")).toBe("mediano");
    expect(normalizeWeightClassId("  SEMIPESADO ")).toBe("semipesado");
    expect(normalizeWeightClassId("Crucero")).toBeNull();
    expect(weightClassLabel("mediano")).toBe("Mediano");
  });
});

describe("height, reach and weight", () => {
  it("young boxers are shorter at the top of the range", () => {
    const adult = heightRange("welter", 25);
    const young = heightRange("welter", 18);
    expect(young.minCm).toBe(adult.minCm);
    expect(young.maxCm).toBe(adult.maxCm - bodyConfig.young.heightPenaltyCm);
  });

  it("reach comes from height inside the configured ratio", () => {
    const { min, max, default: def } = bodyConfig.reach.ratio;
    const range = reachRange(180);
    expect(range.minCm).toBe(Math.round(180 * min));
    expect(range.maxCm).toBe(Math.round(180 * max));
    expect(defaultReach(180)).toBe(Math.round(180 * def));
    expect(clampReach(180, 300)).toBe(range.maxCm);
    expect(clampReach(180, 100)).toBe(range.minCm);
  });

  it("a build weighs more with a heavier complexion, always inside its class and near the ideal", () => {
    const light = baseWeight(172, "ligera", "welter");
    const strong = baseWeight(172, "robusta", "welter");
    expect(strong).toBeGreaterThan(light);
    const band = bodyConfig.idealBandKg;
    for (const id of IDS) {
      const ideal = classIdealKg(id);
      const { minKg, maxKg } = classWeightRange(id);
      const { minCm, maxCm } = heightRange(id, 25);
      for (const complexion of bodyConfig.complexions) {
        if (!complexionAllowsClass(complexion.id, id)) continue;
        for (const h of [minCm, maxCm]) {
          const w = baseWeight(h, complexion.id, id);
          expect(w).toBeGreaterThan(minKg);
          expect(w).toBeLessThan(maxKg);
          expect(Math.abs(w - ideal)).toBeLessThanOrEqual(band + 1e-9);
        }
      }
    }
  });

  it("unknown complexions fall back to the default one", () => {
    expect(getComplexion("?").id).toBe(bodyConfig.defaultComplexion);
  });

  it("contextura gates which classes a build may enter", () => {
    expect(allowedWeightClasses("ligera")).toEqual(["mosca", "gallo", "pluma", "ligero"]);
    expect(allowedWeightClasses("media")).toEqual(IDS);
    expect(allowedWeightClasses("robusta")).toEqual([
      "ligero",
      "welter",
      "mediano",
      "semipesado",
      "pesado",
    ]);
    expect(complexionAllowsClass("ligera", "pesado")).toBe(false);
    expect(complexionAllowsClass("robusta", "mosca")).toBe(false);
    expect(complexionAllowsClass("media", "welter")).toBe(true);
    const thin = feasibleClassChanges({
      currentClass: "ligero",
      heightCm: 175,
      age: 24,
      complexion: "ligera",
    });
    expect(thin.every((c) => ["mosca", "gallo", "pluma"].includes(c.id))).toBe(true);
    expect(thin.some((c) => c.id === "welter")).toBe(false);
  });

  it("random bodies are valid for every class and age, and the same for the same seed", () => {
    const band = bodyConfig.idealBandKg;
    for (const id of IDS) {
      const ideal = classIdealKg(id);
      for (let seed = 1; seed <= 30; seed++) {
        const age = 18 + (seed % 10);
        const body = randomBody(createRng(seed), id, age);
        const h = heightRange(id, age);
        const r = reachRange(body.heightCm);
        expect(body.heightCm).toBeGreaterThanOrEqual(h.minCm);
        expect(body.heightCm).toBeLessThanOrEqual(h.maxCm);
        expect(body.reachCm).toBeGreaterThanOrEqual(r.minCm);
        expect(body.reachCm).toBeLessThanOrEqual(r.maxCm);
        expect(weightClassOfWeight(body.weightKg)).toBe(id);
        expect(complexionAllowsClass(body.complexion, id)).toBe(true);
        expect(Math.abs(body.weightKg - ideal)).toBeLessThanOrEqual(band + 1e-9);
        expect(body).toEqual(randomBody(createRng(seed), id, age));
      }
    }
  });

  it("migrates a saved boxer to a stable, coherent body from his id", () => {
    const a = bodyForId("boxer-1", "ligero", 24);
    expect(a).toEqual(bodyForId("boxer-1", "ligero", 24));
    expect(weightClassOfWeight(a.weightKg)).toBe("ligero");
    const bodies = new Set(
      ["a", "b", "c", "d", "e", "f"].map((id) => bodyForId(id, "ligero", 24).heightCm),
    );
    expect(bodies.size).toBeGreaterThan(1);
  });

  it("weight of the day is the saved weight without a nutrition record", () => {
    expect(weightOnDay({ weightKg: 60.4 }, "2026-11-27")).toBe(60.4);
  });

  it("weight of the day carries the saved weight forward with the plan", () => {
    const boxer = {
      weightKg: 62,
      weightDate: "2026-03-02",
      heightCm: 172,
      age: 22,
      nutrition: { plan: "bajar", quality: "buena" },
    };
    expect(weightOnDay(boxer, "2026-03-02")).toBe(62);
    expect(weightOnDay(boxer, "2026-02-01")).toBe(62);
    expect(weightOnDay(boxer, "2026-03-06")).toBeLessThan(weightOnDay(boxer, "2026-03-04"));
    expect(weightOnDay(boxer, "2026-03-06")).toBeLessThan(62);
  });
});

describe("reach in combat", () => {
  it("favors jab and cross from afar, moderately, and costs the shorter boxer the same", () => {
    const longJab = reachAccuracyBonus("jab", "long", 190, 175);
    expect(longJab).toBeCloseTo(bodyConfig.combat.accuracyBonus.long);
    expect(reachAccuracyBonus("cross", "long", 190, 175)).toBeCloseTo(longJab);
    expect(reachAccuracyBonus("jab", "long", 175, 190)).toBeCloseTo(-longJab);
    expect(longJab).toBeLessThanOrEqual(0.1);
  });

  it("helps less at mid range, not at all up close, and caps the difference", () => {
    const mid = reachAccuracyBonus("jab", "mid", 190, 175);
    const long = reachAccuracyBonus("jab", "long", 190, 175);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(long);
    expect(reachAccuracyBonus("jab", "close", 190, 175)).toBe(0);
    expect(reachAccuracyBonus("jab", "long", 210, 170)).toBeCloseTo(long);
  });

  it("does not touch other punches, equal reach, or boxers without reach", () => {
    expect(reachAccuracyBonus("hook", "long", 190, 175)).toBe(0);
    expect(reachAccuracyBonus("jab", "long", 180, 180)).toBe(0);
    expect(reachAccuracyBonus("jab", "long", undefined, 180)).toBe(0);
    expect(reachAccuracyBonus("jab", "long", 180, undefined)).toBe(0);
    expect(reachAccuracyBonus("jab", "medium", 190, 175)).toBeCloseTo(
      reachAccuracyBonus("jab", "mid", 190, 175),
    );
  });
});
