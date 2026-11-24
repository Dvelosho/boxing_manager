import { describe, expect, it } from "vitest";
import {
  accumulateRoundDamage,
  applyGetupStandingReset,
  attemptGetup,
  calculateRoundDamageThreshold,
  checkRoundKnockdown,
  getStandingRoom,
  resetRoundAccumulators,
  resolveKnockdownRules,
} from "../src/knockdown.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";

describe("standing room + residual damage", () => {
  it("threshold grows with vitalidad and fuerza", () => {
    const rules = resolveKnockdownRules();
    const soft = initFighterState(
      { fuerza: 20, agilidad: 50, vitalidad: 20 },
      "estilista",
      "orthodox",
      "media",
      "soft",
    );
    const tough = initFighterState(
      { fuerza: 90, agilidad: 50, vitalidad: 90 },
      "estilista",
      "orthodox",
      "media",
      "tough",
    );
    // Equalize resistencia so primaries drive the delta
    soft.stats.resistencia = 40;
    tough.stats.resistencia = 40;
    soft.roundDamageThreshold = 0;
    tough.roundDamageThreshold = 0;
    const tSoft = calculateRoundDamageThreshold(soft, rules);
    const tTough = calculateRoundDamageThreshold(tough, rules);
    expect(tTough).toBeGreaterThan(tSoft);
  });

  it("bar starts full and depletes to 0 at knockdown", () => {
    const rules = resolveKnockdownRules();
    const f = initFighterState(
      { fuerza: 55, agilidad: 55, vitalidad: 55 },
      "fajador",
      "orthodox",
      "media",
      "f",
    );
    f.roundDamageThreshold = 40;
    f.roundDamage = 0;
    f.fightResidualDamage = 0;
    expect(getStandingRoom(f, rules).ratio).toBeCloseTo(1);

    accumulateRoundDamage(f, 25, rules);
    const mid = getStandingRoom(f, rules);
    expect(mid.remaining).toBeCloseTo(15);
    expect(mid.ratio).toBeCloseTo(15 / 40);

    accumulateRoundDamage(f, 20, rules);
    const kd = checkRoundKnockdown(f, {
      damage: 20,
      attackerId: "atk",
      rng: createRng(3),
      tick: 40,
      rules,
    });
    expect(kd.knockedDown).toBe(true);
    expect(getStandingRoom(f, rules).remaining).toBeLessThan(40);
  });

  it("getup refills bar but residual keeps it from starting full", () => {
    const rules = resolveKnockdownRules({
      residualPerKnockdown: 8,
      residualHardMultiplier: 1,
      residualMaxFraction: 0.65,
      residualGetupPenalty: 0.04,
      getupChances: [1, 1, 1],
    });
    const f = initFighterState(
      { fuerza: 55, agilidad: 55, vitalidad: 55 },
      "fajador",
      "orthodox",
      "media",
      "f",
    );
    f.roundDamageThreshold = 40;
    f.roundDamage = 0;
    f.fightResidualDamage = 0;

    accumulateRoundDamage(f, 45, rules);
    checkRoundKnockdown(f, {
      damage: 45,
      attackerId: "atk",
      rng: createRng(1),
      tick: 50,
      rules,
    });
    expect(f.isDown).toBe(true);
    expect(f.fightResidualDamage).toBeGreaterThan(0);

    const getup = attemptGetup(f, { rng: createRng(2), tick: 60, rules });
    expect(getup.success).toBe(true);
    const after = getStandingRoom(f, rules);
    expect(after.ratio).toBeLessThan(1);
    expect(after.residual).toBeGreaterThan(0);
    expect(after.roundDamage).toBe(after.residual);
    expect(after.remaining).toBe(after.threshold - after.residual);
  });

  it("several knockdowns stack residual and harden getups", () => {
    const rules = resolveKnockdownRules({
      residualPerKnockdown: 6,
      residualHardMultiplier: 1,
      residualMaxFraction: 0.65,
      residualGetupPenalty: 0.05,
      getupChances: [1, 1, 1],
    });
    const f = initFighterState(
      { fuerza: 50, agilidad: 50, vitalidad: 50 },
      "estilista",
      "orthodox",
      "media",
      "f",
    );
    f.roundDamageThreshold = 30;

    const knockAndStand = (seed: number) => {
      f.isDown = false;
      f.cannotAttack = false;
      f.roundDamage = f.roundDamageThreshold;
      checkRoundKnockdown(f, {
        damage: f.roundDamageThreshold,
        attackerId: "atk",
        rng: createRng(seed),
        tick: seed,
        rules,
      });
      attemptGetup(f, { rng: createRng(seed + 100), tick: seed + 1, rules });
    };

    knockAndStand(10);
    const residual1 = f.fightResidualDamage;
    const penalty1 = f.getupPenalty;
    knockAndStand(20);
    expect(f.fightResidualDamage).toBeGreaterThan(residual1);
    expect(f.getupPenalty).toBeGreaterThan(penalty1);

    knockAndStand(30);
    const standing = getStandingRoom(f, rules);
    expect(standing.ratio).toBeLessThan(0.85);
    expect(standing.residual).toBeLessThanOrEqual(
      standing.threshold * rules.residualMaxFraction,
    );
  });

  it("resetRoundAccumulators keeps residual floor across rounds", () => {
    const f = initFighterState(
      { fuerza: 55, agilidad: 55, vitalidad: 55 },
      "estilista",
      "orthodox",
      "media",
      "f",
    );
    f.fightResidualDamage = 12;
    f.roundDamage = 40;
    f.knockdownsThisRound = 2;
    resetRoundAccumulators(f);
    expect(f.knockdownsThisRound).toBe(0);
    expect(f.fightResidualDamage).toBeGreaterThan(0);
    expect(f.roundDamage).toBe(f.fightResidualDamage);
    const room = getStandingRoom(f);
    expect(room.ratio).toBeLessThan(1);
  });

  it("applyGetupStandingReset is idempotent with residual", () => {
    const f = initFighterState(
      { fuerza: 60, agilidad: 50, vitalidad: 70 },
      "fajador",
      "orthodox",
      "media",
      "f",
    );
    f.fightResidualDamage = 10;
    f.roundDamage = 22;
    const a = applyGetupStandingReset(f);
    const b = applyGetupStandingReset(f);
    expect(a).toEqual(b);
    expect(f.roundDamage).toBe(f.fightResidualDamage);
  });
});
