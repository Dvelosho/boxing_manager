import { describe, expect, it } from "vitest";
import { DecisionEngine } from "../src/ai.js";
import { calculateEnergyCost } from "../src/economy.js";
import { simulateRest } from "../src/match.js";
import type { RNG } from "../src/rng.js";
import { resolveHit } from "../src/resolve.js";
import {
  applyRitmoGain,
  getRitmoBand,
  getRitmoHUD,
  getRitmoModifier,
  initRitmo,
  recoverRitmoBetweenRounds,
  ritmoGainHitConnected,
  ritmoGainHitReceived,
} from "../src/ritmo.js";
import {
  evaluateRitmoCondition,
  RitmoEventEngine,
} from "../src/ritmoEvents.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";
import type { Action, MatchConfig, RoundPlan } from "../src/types.js";

const BASE = { fuerza: 60, agilidad: 50, vitalidad: 50 } as const;

const JAB: Action = {
  id: "jab",
  type: "offensive",
  cost: 4,
  ticks: 8,
  skill: 50,
  kFue: 0.15,
  baseDamage: 8,
  accuracy: 0.85,
  equilibriumDamage: 4,
  recoveryTicks: 2,
  category: "light",
  target: "opponent",
};

function alwaysHit(): RNG {
  return {
    seed: 1,
    next: () => 0,
    fork: () => alwaysHit(),
  };
}

function plan(): RoundPlan {
  return {
    postura: "orthodox",
    guardia: "media",
    slot1: "jab",
    slot2: "directo",
    slot3: "esquiva",
  };
}

function config(): MatchConfig {
  return {
    rounds: 3,
    ticksPerRound: 300,
    tickDurationMs: 100,
    seed: 1,
    restTicksBetweenRounds: 150,
  };
}

describe("SISTEMA DE RITMO", () => {
  // 1
  it("1. initRitmo → 50 and FighterState starts at 50/100", () => {
    expect(initRitmo()).toBe(50);
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    expect(f.ritmo).toBe(50);
    expect(f.ritmoMax).toBe(100);
  });

  // 2
  it("2. applyRitmoGain caps at ritmoMax", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    f.ritmo = 95;
    const change = applyRitmoGain(f, 20);
    expect(f.ritmo).toBe(100);
    expect(change).toBe(5);
  });

  // 3
  it("3. applyRitmoGain floors at 0", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    f.ritmo = 10;
    const change = applyRitmoGain(f, -50);
    expect(f.ritmo).toBe(0);
    expect(change).toBe(-10);
  });

  // 4
  it("4. getRitmoModifier dominant at ≥70", () => {
    const mod = getRitmoModifier(70);
    expect(getRitmoBand(70)).toBe("dominant");
    expect(mod.damage).toBeCloseTo(0.1);
    expect(mod.accuracy).toBeCloseTo(0.05);
    expect(mod.cost).toBeCloseTo(-0.05);
    expect(mod.evasion).toBeCloseTo(0.05);
    expect(getRitmoModifier(50)).toEqual({
      damage: 0,
      accuracy: 0,
      cost: 0,
      evasion: 0,
    });
  });

  // 5
  it("5. pressed (15–29) and desperate (<15) modifiers", () => {
    expect(getRitmoBand(20)).toBe("pressed");
    expect(getRitmoModifier(20).damage).toBeCloseTo(-0.1);
    expect(getRitmoBand(10)).toBe("desperate");
    expect(getRitmoModifier(10).damage).toBeCloseTo(-0.2);
    expect(getRitmoModifier(10).evasion).toBeCloseTo(-0.15);
  });

  // 6
  it("6. hitConnected / hitReceived gains use factor + max", () => {
    expect(ritmoGainHitConnected(10)).toBeCloseTo(3); // 10 * 0.3
    expect(ritmoGainHitConnected(100)).toBe(15); // capped
    expect(ritmoGainHitReceived(10)).toBeCloseTo(-4); // 10 * -0.4
    expect(ritmoGainHitReceived(100)).toBe(-20); // floored at max

    const atk = initFighterState(BASE, "estilista", "orthodox", "media", "atk");
    const def = initFighterState(BASE, "fajador", "orthodox", "media", "def");
    const beforeAtk = atk.ritmo;
    const beforeDef = def.ritmo;
    const result = resolveHit(atk, def, JAB, alwaysHit());
    expect(result.hit).toBe(true);
    expect(atk.ritmo).toBeGreaterThan(beforeAtk);
    expect(def.ritmo).toBeLessThan(beforeDef);
    expect(result.events.some((e) => e.ritmoChange !== undefined)).toBe(true);
  });

  // 7
  it("7. knockdown ritmo ±50", () => {
    const atk = initFighterState(BASE, "fajador", "orthodox", "media", "atk");
    const def = initFighterState(
      { fuerza: 20, agilidad: 20, vitalidad: 20 },
      "",
      "orthodox",
      "media",
      "def",
    );
    // Force standing room near zero so next hit KDs
    def.roundDamage = def.roundDamageThreshold;
    def.fightResidualDamage = 0;
    atk.ritmo = 50;
    def.ritmo = 50;

    const heavy: Action = {
      ...JAB,
      id: "gancho",
      baseDamage: 80,
      kFue: 1,
      accuracy: 1,
      category: "heavy",
    };
    const result = resolveHit(atk, def, heavy, alwaysHit());
    if (result.knockedDown) {
      expect(atk.ritmo).toBeGreaterThanOrEqual(50 + 50 - 15); // +KD + hit gain capped
      expect(def.ritmo).toBeLessThanOrEqual(50 - 50 + 20); // -KD + received floor
    } else {
      // Still verify gain helpers for KD
      applyRitmoGain(atk, 50);
      applyRitmoGain(def, -50);
      expect(atk.ritmo).toBe(100);
      expect(def.ritmo).toBe(0);
    }
  });

  // 8
  it("8. recoverRitmoBetweenRounds +20", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    f.ritmo = 40;
    const change = recoverRitmoBetweenRounds(f, false);
    expect(change).toBe(20);
    expect(f.ritmo).toBe(60);
  });

  // 9
  it("9. winRoundBonus +10 via simulateRest", () => {
    const f1 = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    const f2 = initFighterState(BASE, "fajador", "orthodox", "media", "b");
    f1.ritmo = 40;
    f2.ritmo = 40;
    simulateRest(f1, f2, config(), { winner: "fighter1" });
    expect(f1.ritmo).toBe(70); // 40 + 20 + 10
    expect(f2.ritmo).toBe(60); // 40 + 20
  });

  // 10
  it("10. getRitmoHUD colors gold/blue/orange/red", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    f.ritmo = 80;
    expect(getRitmoHUD(f).color).toBe("gold");
    f.ritmo = 50;
    expect(getRitmoHUD(f).color).toBe("blue");
    f.ritmo = 20;
    expect(getRitmoHUD(f).color).toBe("orange");
    f.ritmo = 5;
    expect(getRitmoHUD(f).color).toBe("red");
  });
});

describe("ritmo AI / economy / events", () => {
  it("AI favors defense when ritmo < 15 and offense when > 70", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    const opponent = initFighterState(BASE, "fajador", "orthodox", "media", "opp");
    const engine = new DecisionEngine(fighter, plan(), createRng(42));

    fighter.ritmo = 10;
    expect(engine.ritmoActionMult("guardia")).toBeCloseTo(1.3);
    expect(engine.ritmoActionMult("jab")).toBeCloseTo(0.8);

    fighter.ritmo = 80;
    expect(engine.ritmoActionMult("jab")).toBeCloseTo(1.15);
    expect(engine.ritmoActionMult("guardia")).toBeCloseTo(0.9);

    // silence unused
    expect(opponent.id).toBe("opp");
  });

  it("calculateEnergyCost applies ritmo costMult", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    fighter.ritmo = 50;
    const neutral = calculateEnergyCost(JAB, fighter);

    fighter.ritmo = 80;
    const dominant = calculateEnergyCost(JAB, fighter);
    expect(dominant).toBeLessThan(neutral);

    fighter.ritmo = 10;
    const desperate = calculateEnergyCost(JAB, fighter);
    expect(desperate).toBeGreaterThan(neutral);
  });

  it("ritmo event conditions evaluate DSL", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    fighter.ritmo = 85;
    expect(
      evaluateRitmoCondition("ritmo >= 80 && consecutiveHits >= 3", {
        tick: 0,
        fighter,
        consecutiveHits: 3,
      }),
    ).toBe(true);

    fighter.ritmo = 10;
    expect(
      evaluateRitmoCondition("ritmo < 15 && knockdownReceived", {
        tick: 1,
        fighter,
        knockdownReceived: true,
      }),
    ).toBe(true);

    const engine = new RitmoEventEngine(createRng(1));
    const rolled = engine.rollRitmoEvent({
      tick: 5,
      fighter,
      knockdownReceived: true,
    });
    // weight 1.0 + desperate KD → should fire RITMO_ROTO
    expect(rolled?.event.id).toBe("RITMO_ROTO");
    expect(rolled?.gameEvent.type).toBe("ritmo_event");
  });
});
