import { describe, expect, it } from "vitest";
import { DecisionEngine } from "../src/ai.js";
import { ENGINE_VERSION } from "../src/engineVersion.js";
import { createRng } from "../src/rng.js";
import {
  equalPercents,
  normalizeTo100,
  percentsForPreset,
  rebalancePercents,
  resolveOffensePercents,
  withResolvedPercents,
  weightedIndex,
} from "../src/slotPercents.js";
import { initFighterState } from "../src/stats.js";
import { normalizeRoundPlan, parseRoundPlan, type RoundPlan } from "../src/types.js";

const BASE = { fuerza: 60, agilidad: 55, vitalidad: 55 } as const;

function filledPlan(overrides: Partial<RoundPlan> = {}): RoundPlan {
  return normalizeRoundPlan({
    guardia: "media",
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
    slot4: "uppercut",
    slot5: "esquiva",
    slot6: "guardia",
    ...overrides,
  });
}

describe("slot percent utils", () => {
  it("equalPercents splits 100 across n slots", () => {
    expect(equalPercents(4)).toEqual([25, 25, 25, 25]);
    expect(equalPercents(3).reduce((a, b) => a + b, 0)).toBe(100);
    expect(equalPercents(2)).toEqual([50, 50]);
  });

  it("rebalancePercents keeps sum 100 when moving one slider", () => {
    const next = rebalancePercents([25, 25, 25, 25], 0, 40);
    expect(next[0]).toBe(40);
    expect(next.reduce((a, b) => a + b, 0)).toBe(100);
    expect(next.slice(1)).toEqual([20, 20, 20]);
  });

  it("rebalance cannot drop a filled slot under 10", () => {
    const next = rebalancePercents([40, 20, 20, 20], 0, 100);
    expect(next[0]).toBe(70);
    expect(next.slice(1).every((v) => v >= 10)).toBe(true);
    expect(next.reduce((a, b) => a + b, 0)).toBe(100);
  });

  it("normalizeTo100 handles zeros and floats", () => {
    expect(normalizeTo100([0, 0, 0]).reduce((a, b) => a + b, 0)).toBe(100);
    expect(normalizeTo100([1, 1, 1, 1])).toEqual([25, 25, 25, 25]);
  });

  it("legacy plans without pct migrate to equal share among filled", () => {
    const plan = parseRoundPlan({
      postura: "orthodox",
      guardia: "alta",
      slot1: "jab",
      slot2: "cross",
      slot3: null,
    });
    expect(plan.pct1).toBe(50);
    expect(plan.pct2).toBe(50);
    expect(plan.pct3).toBe(0);
    expect(plan.pct4).toBe(0);
    expect((plan.pct5 ?? 0) + (plan.pct6 ?? 0)).toBe(100);
  });

  it("presets Más daño / Económico bias weights", () => {
    const plan = filledPlan();
    const dmg = percentsForPreset(plan, "mas_dano");
    const eco = percentsForPreset(plan, "economico");
    // uppercut is heavier than jab → more % on mas_dano
    expect((dmg.pct4 ?? 0) >= (dmg.pct1 ?? 0)).toBe(true);
    // jab is cheaper → more % on economico
    expect((eco.pct1 ?? 0) >= (eco.pct4 ?? 0)).toBe(true);
  });

  it("weightedIndex respects heavy weights", () => {
    let hits = 0;
    for (let i = 0; i < 200; i++) {
      if (weightedIndex([90, 10], i / 200) === 0) hits += 1;
    }
    expect(hits).toBeGreaterThan(150);
  });
});

describe("DecisionEngine weighted percents", () => {
  it("ENGINE_VERSION is 5", () => {
    expect(ENGINE_VERSION).toBe(5);
  });

  it("selects the heaviest offense slot most often", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    fighter.energy = fighter.energyMax;
    const plan = filledPlan({
      pct1: 70,
      pct2: 10,
      pct3: 10,
      pct4: 10,
      pct5: 50,
      pct6: 50,
      tactica: "ofensiva",
    });
    const engine = new DecisionEngine(fighter, plan, createRng(7));
    const opponent = initFighterState(BASE, "", "orthodox", "media", "opp");
    const counts: Record<string, number> = {};
    for (let i = 0; i < 80; i++) {
      const a = engine.chooseAction({
        opponent,
        tick: 40,
        ticksPerRound: 300,
        distance: "mid",
      });
      counts[a.id] = (counts[a.id] ?? 0) + 1;
    }
    expect(counts.jab ?? 0).toBeGreaterThan(30);
  });

  it("falls back to cheaper slot when heavy move is unaffordable", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    fighter.energyMax = 30;
    fighter.energy = 9;
    const plan = withResolvedPercents({
      postura: "orthodox",
      guardia: "media",
      slot1: "uppercut",
      slot2: "jab",
      slot3: null,
      slot4: null,
      slot5: null,
      slot6: null,
      slot7: null,
      combo: null,
      tactica: "ofensiva",
      pct1: 100,
      pct2: 0,
      pct3: 0,
      pct4: 0,
      pct5: 50,
      pct6: 50,
    });
    const engine = new DecisionEngine(fighter, plan, createRng(2));
    const opponent = initFighterState(BASE, "", "orthodox", "media", "opp");
    expect(
      engine.chooseAction({
        opponent,
        tick: 10,
        ticksPerRound: 300,
        distance: "mid",
      }).id,
    ).toBe("jab");
  });

  it("resolveOffensePercents reads explicit pcts", () => {
    const plan = filledPlan({ pct1: 70, pct2: 10, pct3: 10, pct4: 10 });
    expect(resolveOffensePercents(plan)).toEqual([70, 10, 10, 10]);
  });
});
