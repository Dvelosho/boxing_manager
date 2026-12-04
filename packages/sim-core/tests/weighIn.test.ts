import { describe, expect, it } from "vitest";
import { classLimitKg } from "../src/body.js";
import { listSpecialEvents } from "../src/career.js";
import { resolveWeighIn, weighInConfig, weightLimitFor } from "../src/weighIn.js";

const LIMIT = classLimitKg("ligero")!;

describe("weight limit of an event", () => {
  it("normal fights only have a limit if one is chosen, and use the fine rule", () => {
    expect(weightLimitFor({ eventType: "friendly" })).toBeUndefined();
    expect(weightLimitFor({ eventType: "friendly", weightClass: "welter" })).toEqual({
      classId: "welter",
      rule: "fine",
    });
    expect(weightLimitFor({ eventType: "ranking", weightClass: "welter" })?.rule).toBe(
      weighInConfig.eventRules.ranking,
    );
    expect(weightLimitFor({ eventType: "friendly", weightClass: "crucero" })).toBeUndefined();
  });

  it("tournaments bring their own class and are strict", () => {
    for (const ev of listSpecialEvents()) {
      const limit = weightLimitFor({
        eventType: ev.eventType,
        specialEventId: ev.id,
        weightClass: "pesado",
      });
      // Special events without weightClass (e.g. tutorial) inherit the chosen class.
      expect(limit).toEqual({
        classId: ev.weightClass ?? "pesado",
        rule: "strict",
      });
    }
  });
});

describe("weigh-in", () => {
  it("lets a boxer at, under, or barely over the limit fight with nothing to pay", () => {
    const near = LIMIT + weighInConfig.toleranceKg;
    for (const rule of ["strict", "fine"] as const) {
      for (const kg of [LIMIT - 2, LIMIT, near]) {
        const r = resolveWeighIn({ classId: "ligero", rule }, kg);
        expect(r).toMatchObject({ outcome: "ok", overKg: 0, fine: 0, energyPenalty: 0 });
        expect(r.limitKg).toBe(LIMIT);
      }
    }
  });

  it("strict: clearly over the limit does not fight and loses the entry", () => {
    const over = weighInConfig.toleranceKg + 0.5;
    const r = resolveWeighIn({ classId: "ligero", rule: "strict" }, LIMIT + over);
    expect(r).toMatchObject({ outcome: "withdrawn", overKg: over, fine: 0, energyPenalty: 0 });
  });

  it("fine: over the tolerance fights with a fine and less energy", () => {
    const { perKg, step, minimum, energyPenaltyPerKg } = weighInConfig.fine;
    const r = resolveWeighIn({ classId: "ligero", rule: "fine" }, LIMIT + 3);
    expect(r.outcome).toBe("fined");
    expect(r.overKg).toBe(3);
    expect(r.fine).toBe(Math.max(minimum, Math.round((3 * perKg) / step) * step));
    expect(r.energyPenalty).toBeCloseTo(3 * energyPenaltyPerKg);
  });

  it("fine: a small miss past tolerance still pays the minimum, a huge one is capped on energy", () => {
    const smallOver = weighInConfig.toleranceKg + 0.1;
    const small = resolveWeighIn({ classId: "ligero", rule: "fine" }, LIMIT + smallOver);
    expect(small.outcome).toBe("fined");
    expect(small.fine).toBe(weighInConfig.fine.minimum);
    const huge = resolveWeighIn({ classId: "ligero", rule: "fine" }, LIMIT + 40);
    expect(huge.energyPenalty).toBe(weighInConfig.fine.maxEnergyPenalty);
    expect(huge.fine).toBeGreaterThan(small.fine);
  });

  it("the open class never fails the weigh-in", () => {
    const r = resolveWeighIn({ classId: "pesado", rule: "strict" }, 140);
    expect(r).toMatchObject({ outcome: "ok", limitKg: null });
  });
});
