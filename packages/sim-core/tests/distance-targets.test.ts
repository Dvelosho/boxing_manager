import { describe, expect, it } from "vitest";
import { DecisionEngine } from "../src/ai.js";
import { getCatalogAction } from "../src/catalog.js";
import {
  isDistanceValidForAction,
  normalizeDistance,
  shiftDistance,
} from "../src/distance.js";
import { simulateRound } from "../src/match.js";
import { createRng, type RNG } from "../src/rng.js";
import { resolveHit } from "../src/resolve.js";
import { skillMultipliers } from "../src/skills.js";
import { initFighterState } from "../src/stats.js";
import { guardCoversTarget, resolveGuardIntercept } from "../src/targets.js";
import type { Action, MatchConfig, RoundPlan } from "../src/types.js";

const BASE = { fuerza: 60, agilidad: 55, vitalidad: 55 } as const;

function alwaysHit(): RNG {
  return {
    seed: 1,
    next: () => 0,
    fork: () => alwaysHit(),
  };
}

function jabAt(skill = 50): Action {
  return {
    id: "jab",
    type: "offensive",
    cost: 5,
    ticks: 14,
    skill,
    kFue: 0.15,
    baseDamage: 12,
    accuracy: 0.8,
    equilibriumDamage: 6,
    category: "light",
    target: "opponent",
    punchTarget: "head",
    validDistances: ["mid", "long"],
  };
}

function plan(slots: [string, string, string]): RoundPlan {
  return {
    postura: "orthodox",
    guardia: "media",
    slot1: slots[0],
    slot2: slots[1],
    slot3: slots[2],
  };
}

describe("distance gates", () => {
  it("normalizes medium → mid and shifts close↔mid↔long", () => {
    expect(normalizeDistance("medium")).toBe("mid");
    expect(shiftDistance("mid", -1)).toBe("close");
    expect(shiftDistance("close", -1)).toBe("close");
    expect(shiftDistance("mid", 1)).toBe("long");
    expect(shiftDistance("long", 1)).toBe("long");
  });

  it("jab invalid at close → automatic miss", () => {
    const atk = initFighterState(BASE, "estilista", "orthodox", "media", "atk");
    const def = initFighterState(BASE, "fajador", "orthodox", "media", "def");
    const result = resolveHit(atk, def, jabAt(), alwaysHit(), {
      distance: "close",
    });
    expect(result.hit).toBe(false);
    expect(result.invalidDistance).toBe(true);
    expect(result.hitChance).toBe(0);
  });

  it("jab valid at mid lands", () => {
    const atk = initFighterState(BASE, "estilista", "orthodox", "media", "atk");
    const def = initFighterState(BASE, "fajador", "orthodox", "media", "def");
    const result = resolveHit(atk, def, jabAt(), alwaysHit(), {
      distance: "mid",
    });
    expect(result.hit).toBe(true);
    expect(result.invalidDistance).toBeFalsy();
  });

  it("catalog distances: hook close/mid, overhand mid, clinch_work close", () => {
    expect(
      isDistanceValidForAction(getCatalogAction("hook")!.validDistances, "long"),
    ).toBe(false);
    expect(
      isDistanceValidForAction(getCatalogAction("hook")!.validDistances, "close"),
    ).toBe(true);
    expect(
      isDistanceValidForAction(
        getCatalogAction("overhand")!.validDistances,
        "mid",
      ),
    ).toBe(true);
    expect(
      isDistanceValidForAction(
        getCatalogAction("clinch_work")!.validDistances,
        "long",
      ),
    ).toBe(false);
  });

  it("AI skips invalid-distance slots and can pick footwork", () => {
    const fighter = initFighterState(BASE, "fajador", "orthodox", "media", "a");
    // At long, hooks/uppercuts invalid; footwork_in should be preferred toward close
    const engine = new DecisionEngine(
      fighter,
      plan(["hook", "uppercut", "footwork_in"]),
      createRng(7),
    );
    const action = engine.chooseAction({
      opponent: initFighterState(BASE, "estilista", "orthodox", "media", "opp"),
      tick: 40,
      ticksPerRound: 300,
      distance: "long",
    });
    expect(action.id).toBe("footwork_in");
  });
});

describe("blancos / guard intercept", () => {
  it("active guarding intercepts head punch → hit-to-guard reduced damage", () => {
    const atk = initFighterState(BASE, "estilista", "orthodox", "media", "atk");
    const def = initFighterState(BASE, "fajador", "orthodox", "alta", "def");
    def.guarding = true;
    def.stats.defensa = 0;
    const open = initFighterState(BASE, "fajador", "orthodox", "baja", "open");
    open.stats.defensa = 0;
    open.guarding = false;

    const blocked = resolveHit(atk, def, jabAt(), alwaysHit(), {
      distance: "mid",
    });
    const landed = resolveHit(
      { ...atk, id: "atk2" },
      open,
      jabAt(),
      alwaysHit(),
      { distance: "mid" },
    );

    expect(blocked.hit).toBe(true);
    expect(blocked.hitToGuard).toBe(true);
    expect(landed.hitToGuard).toBeFalsy();
    expect(blocked.damage).toBeLessThan(landed.damage * 0.2);
    expect(blocked.events.some((e) => e.type === "punch_blocked")).toBe(true);
  });

  it("covers: alta→head, baja→body; v5 passive cover intercepts partially", () => {
    const defHead = initFighterState(BASE, "", "orthodox", "alta", "d1");
    const defBody = initFighterState(BASE, "", "orthodox", "baja", "d2");
    const headPunch = jabAt();
    const bodyPunch: Action = {
      ...jabAt(),
      id: "jab_body",
      punchTarget: "body",
    };

    expect(guardCoversTarget(defHead, "head")).toBe(true);
    expect(guardCoversTarget(defHead, "body")).toBe(false);
    expect(guardCoversTarget(defBody, "body")).toBe(true);
    expect(guardCoversTarget(defBody, "head")).toBe(false);

    // ENGINE_VERSION 5: catalog covers blunt damage without a full block event
    const passive = resolveGuardIntercept(defHead, headPunch);
    expect(passive.intercepted).toBe(false);
    expect(passive.reason).toBe("catalog_cover");
    expect(passive.damageMult).toBeGreaterThan(0.05);
    expect(passive.damageMult).toBeLessThan(1);
    expect(resolveGuardIntercept(defHead, bodyPunch).reason).toBe("open");

    defHead.guarding = true;
    const active = resolveGuardIntercept(defHead, headPunch);
    expect(active.intercepted).toBe(true);
    expect(active.reason).toBe("active_guard");
    expect(active.damageMult).toBeLessThan(passive.damageMult);
  });
});

describe("skill curves", () => {
  it("skill < 20 scales accuracy/damage up from 0.85 and cost down from 1.15", () => {
    const m0 = skillMultipliers(0);
    expect(m0.accuracyMult).toBeCloseTo(0.85);
    expect(m0.damageMult).toBeCloseTo(0.85);
    expect(m0.costMult).toBeCloseTo(1.15);

    const m10 = skillMultipliers(10);
    expect(m10.accuracyMult).toBeCloseTo(0.85 + 0.5 * 0.15);
    expect(m10.costMult).toBeCloseTo(1.15 - 0.5 * 0.15);
  });

  it("skill == 20 is neutral", () => {
    expect(skillMultipliers(20)).toEqual({
      accuracyMult: 1,
      damageMult: 1,
      costMult: 1,
    });
  });

  it("skill 100 → +25% damage, −15% cost, +10% accuracy", () => {
    const m = skillMultipliers(100);
    expect(m.damageMult).toBeCloseTo(1.25);
    expect(m.costMult).toBeCloseTo(0.85);
    expect(m.accuracyMult).toBeCloseTo(1.1);
  });

  it("higher skill deals more damage at same seed", () => {
    const defA = initFighterState(BASE, "", "orthodox", "media", "da");
    const defB = initFighterState(BASE, "", "orthodox", "media", "db");
    defA.stats.defensa = 0;
    defB.stats.defensa = 0;
    const low = resolveHit(
      initFighterState(BASE, "", "orthodox", "media", "a1"),
      defA,
      jabAt(10),
      alwaysHit(),
      { distance: "mid" },
    );
    const high = resolveHit(
      initFighterState(BASE, "", "orthodox", "media", "a2"),
      defB,
      jabAt(100),
      alwaysHit(),
      { distance: "mid" },
    );
    expect(high.damage).toBeGreaterThan(low.damage);
  });
});

describe("determinismo + shared distance", () => {
  it("same seed → identical event log", () => {
    const cfg: MatchConfig = {
      rounds: 1,
      ticksPerRound: 80,
      tickDurationMs: 100,
      seed: 4242,
      restTicksBetweenRounds: 10,
    };
    const p1 = plan(["jab", "footwork_in", "hook"]);
    const p2 = plan(["guardia", "footwork_out", "jab"]);
    const a = simulateRound(cfg, p1, p2, 4242, {
      style1: "estilista",
      style2: "fajador",
    });
    const b = simulateRound(cfg, p1, p2, 4242, {
      style1: "estilista",
      style2: "fajador",
    });
    expect(a.eventLog).toEqual(b.eventLog);
    expect(a.duration).toBe(b.duration);
  });
});
