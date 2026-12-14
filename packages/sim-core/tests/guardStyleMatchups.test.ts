import { describe, expect, it } from "vitest";
import {
  ENGINE_VERSION,
  simulateBout,
  type BoutFighter,
  type BoutInput,
} from "../src/bout.js";
import {
  guardStyleTip,
  guardVsStyleRelation,
  recommendedGuardsAgainst,
} from "../src/guardStyleMatchups.js";
import { catalogGuardMitigation, resolveGuardIntercept } from "../src/targets.js";
import { initFighterState } from "../src/stats.js";
import type { Action, RoundPlan } from "../src/types.js";
import { monteCarloWinRate } from "../src/winProbability.js";

describe("ENGINE_VERSION 5 guard style RPS", () => {
  it("is version 5", () => {
    expect(ENGINE_VERSION).toBe(5);
  });

  it("maps preferred guards vs styles", () => {
    expect(guardVsStyleRelation("larga", "estilista")).toBe("advantage");
    expect(guardVsStyleRelation("philly_shell", "fajador")).toBe("advantage");
    expect(guardVsStyleRelation("peek_a_boo", "contragolpeador")).toBe(
      "advantage",
    );
    expect(guardVsStyleRelation("philly_shell", "estilista")).toBe(
      "disadvantage",
    );
    expect(guardVsStyleRelation("baja", "estilista")).toBe("disadvantage");
    expect(guardVsStyleRelation("media", "estilista")).toBe("neutral");
  });

  it("tip and recommendations are Spanish and non-empty", () => {
    const tip = guardStyleTip("fajador");
    expect(tip).toMatch(/fajador/i);
    expect(tip).toMatch(/Philly Shell|cruzada/);
    expect(recommendedGuardsAgainst("fajador")).toEqual(
      expect.arrayContaining(["philly_shell", "cruzada"]),
    );
  });

  it("catalog mitigation is scaled, not full guards.json", () => {
    const raw = 0.15; // alta
    const scaled = catalogGuardMitigation("alta");
    expect(scaled).toBeGreaterThan(0);
    expect(scaled).toBeLessThan(raw);
    expect(scaled).toBeCloseTo(raw * 0.15, 5);
  });
});

describe("correct vs wrong guard win rate", () => {
  function plan(guardia: string): RoundPlan {
    return {
      postura: "orthodox",
      guardia,
      slot1: "jab",
      slot2: "cross",
      slot3: "hook",
      slot4: "uppercut",
      slot5: "esquiva",
      slot6: null,
      slot7: null,
      combo: null,
      tactica: "normal",
      pct1: 25,
      pct2: 25,
      pct3: 25,
      pct4: 25,
      pct5: 100,
      pct6: 0,
    };
  }

  function fighter(style: string, guardia: string): BoutFighter {
    return {
      primaries: { fuerza: 60, agilidad: 58, vitalidad: 58 },
      style,
      skills: { jab: 55, cross: 52, hook: 50, uppercut: 48, esquiva: 50 },
      combosSkill: 20,
      learnedCombos: [],
      plans: [plan(guardia)],
    };
  }

  it("correct guard vs fajador beats wrong guard by several points", () => {
    const samples = 200;
    const seed = 0x6a4d11ce;
    // cruzada vs larga: both cover head only — isolates style↔guard RPS.
    const correct = monteCarloWinRate(
      {
        rounds: 3,
        seed,
        fighter1: fighter("estilista", "cruzada"),
        fighter2: fighter("fajador", "media"),
      },
      samples,
    );
    const wrong = monteCarloWinRate(
      {
        rounds: 3,
        seed,
        fighter1: fighter("estilista", "larga"),
        fighter2: fighter("fajador", "media"),
      },
      samples,
    );
    const deltaPp = (correct.winRate1 - wrong.winRate1) * 100;
    // Target band ~4–8 pp; allow Monte Carlo noise.
    expect(deltaPp).toBeGreaterThanOrEqual(2);
    expect(deltaPp).toBeLessThanOrEqual(22);
  });

  it("same seed + different guards → different event damage fingerprints", () => {
    const input = (guard: string): BoutInput => ({
      rounds: 3,
      seed: 424242,
      fighter1: fighter("estilista", guard),
      fighter2: fighter("fajador", "alta"),
    });
    const a = simulateBout(input("alta"));
    const b = simulateBout(input("baja"));
    expect(a.engineVersion).toBe(5);
    const fp = (r: typeof a) =>
      r.eventLog
        .filter((e) => e.type === "punch_landed" || e.type === "punch_blocked")
        .map((e) => `${e.type}:${e.data.damage}`)
        .join("|");
    expect(fp(a)).not.toEqual(fp(b));
  });
});

describe("passive cover intercept", () => {
  it("alta covers head punches without guarding", () => {
    const def = initFighterState(
      { fuerza: 50, agilidad: 50, vitalidad: 50 },
      "estilista",
      "orthodox",
      "alta",
      "d",
    );
    const jab: Action = {
      id: "jab",
      type: "offensive",
      cost: 5,
      ticks: 14,
      skill: 50,
      kFue: 0.15,
      baseDamage: 12,
      accuracy: 0.8,
      equilibriumDamage: 6,
      category: "light",
      target: "opponent",
      punchTarget: "head",
      validDistances: ["mid", "long"],
    };
    const r = resolveGuardIntercept(def, jab);
    expect(r.intercepted).toBe(false);
    expect(r.reason).toBe("catalog_cover");
    expect(r.damageMult).toBeCloseTo(0.92);
  });
});
