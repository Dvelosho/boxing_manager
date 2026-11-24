import { describe, expect, it } from "vitest";
import {
  accumulateRoundDamage,
  attemptGetup,
  calculateRoundDamageThreshold,
  checkRoundKnockdown,
  resetRoundAccumulators,
  resolveKnockdownRules,
} from "../src/knockdown.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";

const BASE = { fuerza: 55, agilidad: 55, vitalidad: 55 } as const;

describe("calculateRoundDamageThreshold", () => {
  it("scales with resistencia and clamps", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    const rules = resolveKnockdownRules();
    const t = calculateRoundDamageThreshold(fighter, rules);
    expect(t).toBeGreaterThanOrEqual(rules.minThreshold);
    expect(t).toBeLessThanOrEqual(rules.maxThreshold);

    const glass = initFighterState(
      { fuerza: 40, agilidad: 40, vitalidad: 10 },
      "estilista",
      "orthodox",
      "media",
      "glass",
    );
    glass.stats.resistencia = 0;
    const tGlass = calculateRoundDamageThreshold(glass, rules);
    // Still above min: vitalidad + fuerza contribute even with 0 resistencia
    expect(tGlass).toBeGreaterThanOrEqual(rules.minThreshold);
    expect(tGlass).toBeLessThan(t);
  });
});

describe("accumulateRoundDamage + checkRoundKnockdown", () => {
  it("triggers knockdown after crossing threshold", () => {
    const defender = initFighterState(BASE, "fajador", "orthodox", "media", "def");
    const rules = resolveKnockdownRules();
    defender.roundDamageThreshold = 30;
    accumulateRoundDamage(defender, 35, rules);
    const result = checkRoundKnockdown(defender, {
      damage: 35,
      attackerId: "atk",
      rng: createRng(7),
      tick: 80,
      phase: "middle",
      rules,
    });
    expect(result.knockedDown).toBe(true);
    expect(result.type).toBeTruthy();
    expect(defender.isDown).toBe(true);
    expect(result.events[0]?.data.eventId).toMatch(/^KNOCKDOWN_/);
    expect(["critical", "major"]).toContain(result.events[0]?.highlight);
  });
});

describe("attemptGetup probabilities", () => {
  it("uses ~85% then ~55% success chances", () => {
    const rules = resolveKnockdownRules({
      getupChances: [0.85, 0.55, 0.35],
      maxGetupAttempts: 3,
    });

    let firstSuccess = 0;
    const N = 400;
    for (let i = 0; i < N; i++) {
      const f = initFighterState(BASE, "estilista", "orthodox", "media", "f");
      f.isDown = true;
      f.getupAttemptsRemaining = 3;
      f.getupRolls = 0;
      f.getupPenalty = 0;
      const r = attemptGetup(f, { rng: createRng(1000 + i), tick: 90, rules });
      if (r.success) firstSuccess += 1;
    }
    const p1 = firstSuccess / N;
    expect(p1).toBeGreaterThan(0.75);
    expect(p1).toBeLessThan(0.95);

    let secondSuccess = 0;
    for (let i = 0; i < N; i++) {
      const f = initFighterState(BASE, "estilista", "orthodox", "media", "f");
      f.isDown = true;
      f.getupAttemptsRemaining = 2;
      f.getupRolls = 1; // second attempt index
      f.getupPenalty = 0;
      const r = attemptGetup(f, { rng: createRng(5000 + i), tick: 100, rules });
      if (r.success) secondSuccess += 1;
    }
    const p2 = secondSuccess / N;
    expect(p2).toBeGreaterThan(0.4);
    expect(p2).toBeLessThan(0.7);
  });

  it("KO when getupAttemptsRemaining is 0", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "f");
    f.isDown = true;
    f.getupAttemptsRemaining = 0;
    f.getupRolls = 3;
    const r = attemptGetup(f, { rng: createRng(1), tick: 120 });
    expect(r.success).toBe(false);
    expect(r.isKO).toBe(true);
    expect(r.type).toBe("FAILED");
    expect(r.events[0]?.data.eventId).toBe("FAILED_GETUP");
  });
});

describe("resetRoundAccumulators", () => {
  it("clears per-round state", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "f");
    f.roundDamage = 50;
    f.knockdownsThisRound = 2;
    f.isDown = true;
    f.downTicks = 5;
    f.getupRolls = 2;
    f.lastKnockdownEvent = "HARD";
    resetRoundAccumulators(f);
    expect(f.roundDamage).toBe(0);
    expect(f.knockdownsThisRound).toBe(0);
    expect(f.isDown).toBe(false);
    expect(f.downTicks).toBe(0);
    expect(f.getupRolls).toBe(0);
    expect(f.lastKnockdownEvent).toBeNull();
    expect(f.roundDamageThreshold).toBeGreaterThan(0);
  });
});
