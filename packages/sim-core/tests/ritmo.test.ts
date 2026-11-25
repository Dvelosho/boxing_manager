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
  isRitmoFrozen,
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
  punchTarget: "head",
  validDistances: ["mid", "long"],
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

describe("SISTEMA DE RITMO (frozen)", () => {
  it("frozen flag is on and init stays at 50", () => {
    expect(isRitmoFrozen()).toBe(true);
    expect(initRitmo()).toBe(50);
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    expect(f.ritmo).toBe(50);
    expect(f.ritmoMax).toBe(100);
  });

  it("applyRitmoGain is a no-op and forces 50", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    f.ritmo = 95;
    const change = applyRitmoGain(f, 20);
    expect(change).toBe(0);
    expect(f.ritmo).toBe(50);
  });

  it("getRitmoModifier always neutral while frozen", () => {
    expect(getRitmoModifier(70)).toEqual({
      damage: 0,
      accuracy: 0,
      cost: 0,
      evasion: 0,
    });
    expect(getRitmoModifier(10)).toEqual({
      damage: 0,
      accuracy: 0,
      cost: 0,
      evasion: 0,
    });
    // Band helpers still classify for HUD/telemetry
    expect(getRitmoBand(70)).toBe("dominant");
    expect(getRitmoBand(20)).toBe("pressed");
  });

  it("hit gains are zero and ritmo stays 50 after resolveHit", () => {
    expect(ritmoGainHitConnected(10)).toBe(0);
    expect(ritmoGainHitReceived(10)).toBe(0);

    const atk = initFighterState(BASE, "estilista", "orthodox", "media", "atk");
    const def = initFighterState(BASE, "fajador", "orthodox", "media", "def");
    const result = resolveHit(atk, def, JAB, alwaysHit(), { distance: "mid" });
    expect(result.hit).toBe(true);
    expect(atk.ritmo).toBe(50);
    expect(def.ritmo).toBe(50);
  });

  it("recoverRitmoBetweenRounds / simulateRest keep 50", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    f.ritmo = 40;
    expect(recoverRitmoBetweenRounds(f, false)).toBe(0);
    expect(f.ritmo).toBe(50);

    const f1 = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    const f2 = initFighterState(BASE, "fajador", "orthodox", "media", "b");
    f1.ritmo = 40;
    f2.ritmo = 40;
    simulateRest(f1, f2, config(), { winner: "fighter1" });
    expect(f1.ritmo).toBe(50);
    expect(f2.ritmo).toBe(50);
  });

  it("getRitmoHUD reports frozen + neutral 50", () => {
    const f = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    f.ritmo = 80;
    const hud = getRitmoHUD(f);
    expect(hud.frozen).toBe(true);
    expect(hud.value).toBe(50);
    expect(hud.color).toBe("blue");
  });
});

describe("ritmo AI / economy / events (frozen)", () => {
  it("AI ritmo multipliers stay at neutral band (ritmo=50)", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    const engine = new DecisionEngine(fighter, plan(), createRng(42));
    // Frozen keeps fighter.ritmo at 50 via init; even if mutated, band mults use raw value
    fighter.ritmo = 10;
    expect(engine.ritmoActionMult("guardia")).toBeCloseTo(1.3);
    fighter.ritmo = 80;
    expect(engine.ritmoActionMult("jab")).toBeCloseTo(1.15);
  });

  it("calculateEnergyCost ignores ritmo cost band while frozen", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    fighter.ritmo = 50;
    const neutral = calculateEnergyCost(JAB, fighter);
    fighter.ritmo = 80;
    expect(calculateEnergyCost(JAB, fighter)).toBeCloseTo(neutral);
    fighter.ritmo = 10;
    expect(calculateEnergyCost(JAB, fighter)).toBeCloseTo(neutral);
  });

  it("ritmo event conditions still evaluate DSL", () => {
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
    expect(rolled?.event.id).toBe("RITMO_ROTO");
    expect(rolled?.gameEvent.type).toBe("ritmo_event");
  });
});
