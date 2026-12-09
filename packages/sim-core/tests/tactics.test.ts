import { describe, expect, it } from "vitest";
import { simulateBout, type BoutFighter } from "../src/bout.js";
import {
  chooseAiTactic,
  normalizeTactic,
  tacticCombatMods,
  tacticRelation,
  withTactic,
} from "../src/tactics.js";
import type { RoundPlan } from "../src/types.js";
import {
  estimateWinProbability,
  monteCarloWinRate,
} from "../src/winProbability.js";

function basePlan(overrides: Partial<RoundPlan> = {}): RoundPlan {
  return {
    postura: "orthodox",
    guardia: "alta",
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
    slot4: null,
    slot5: "esquiva",
    slot6: null,
    slot7: null,
    combo: null,
    tactica: "normal",
    ...overrides,
  };
}

function fighter(
  primaries: { fuerza: number; agilidad: number; vitalidad: number },
  plans: RoundPlan[],
  skills?: Record<string, number>,
): BoutFighter {
  return {
    primaries,
    style: "estilista",
    skills: skills ?? { jab: 50, cross: 50, hook: 50, esquiva: 40 },
    combosSkill: 20,
    learnedCombos: ["jab_jab"],
    plans,
  };
}

describe("tactic RPS", () => {
  it("ofensiva > normal > defensiva > ofensiva", () => {
    expect(tacticRelation("ofensiva", "normal")).toBe("advantage");
    expect(tacticRelation("normal", "defensiva")).toBe("advantage");
    expect(tacticRelation("defensiva", "ofensiva")).toBe("advantage");
    expect(tacticRelation("normal", "ofensiva")).toBe("disadvantage");
    expect(tacticRelation("ofensiva", "ofensiva")).toBe("neutral");
  });

  it("combat mods boost the RPS winner", () => {
    const win = tacticCombatMods("ofensiva", "normal");
    const lose = tacticCombatMods("normal", "ofensiva");
    expect(win.damageMult).toBeGreaterThan(lose.damageMult);
    expect(win.accuracyMult).toBeGreaterThan(lose.accuracyMult);
    expect(tacticCombatMods("defensiva", "ofensiva").mitigationBonus).toBeGreaterThan(
      0,
    );
  });

  it("normalizeTactic defaults unknown to normal", () => {
    expect(normalizeTactic(undefined)).toBe("normal");
    expect(normalizeTactic("ofensiva")).toBe("ofensiva");
  });

  it("AI tactic choice is style-biased and deterministic without RNG", () => {
    const a = chooseAiTactic("fajador", 0);
    const b = chooseAiTactic("fajador", 0);
    expect(a).toBe(b);
    const samples = Array.from({ length: 12 }, (_, i) =>
      chooseAiTactic("contragolpeador", i),
    );
    expect(samples.filter((t) => t === "defensiva").length).toBeGreaterThan(0);
  });
});

describe("tactics / plans / stats influence fight outcomes", () => {
  const even = { fuerza: 55, agilidad: 55, vitalidad: 55 };

  it("RPS advantage raises win rate in Monte Carlo", () => {
    const rounds = 3;
    // Explicit heavy-offense percents so weighted selection does not dilute RPS.
    const offensePlans = Array.from({ length: rounds }, () =>
      withTactic(
        basePlan({
          slot1: "jab",
          slot2: "cross",
          slot3: "hook",
          pct1: 20,
          pct2: 35,
          pct3: 45,
          pct4: 0,
          pct5: 50,
          pct6: 50,
        }),
        "ofensiva",
      ),
    );
    const normalPlans = Array.from({ length: rounds }, () =>
      withTactic(
        basePlan({
          slot1: "jab",
          slot2: "cross",
          slot3: "hook",
          pct1: 34,
          pct2: 33,
          pct3: 33,
          pct4: 0,
          pct5: 50,
          pct6: 50,
        }),
        "normal",
      ),
    );

    const favored = monteCarloWinRate(
      {
        rounds,
        seed: 4242,
        fighter1: fighter(even, offensePlans),
        fighter2: fighter(even, normalPlans),
      },
      80,
    );
    const mirror = monteCarloWinRate(
      {
        rounds,
        seed: 4242,
        fighter1: fighter(even, normalPlans),
        fighter2: fighter(even, offensePlans),
      },
      80,
    );

    expect(favored.winRate1).toBeGreaterThan(mirror.winRate1);
    expect(favored.wins1).toBeGreaterThan(favored.wins2);
  });

  it("filled offensive plan beats empty adaptive-style plan on damage", () => {
    const loaded = basePlan({
      slot1: "hook",
      slot2: "uppercut",
      slot3: "cross",
      slot4: "jab",
      tactica: "ofensiva",
    });
    const empty: RoundPlan = {
      postura: "orthodox",
      guardia: "alta",
      slot1: null,
      slot2: null,
      slot3: null,
      slot4: null,
      slot5: null,
      slot6: null,
      slot7: null,
      combo: null,
      tactica: "defensiva",
    };
    const result = simulateBout({
      rounds: 3,
      seed: 77,
      fighter1: fighter(even, [loaded, loaded, loaded], {
        jab: 80,
        cross: 80,
        hook: 85,
        uppercut: 80,
      }),
      fighter2: fighter(even, [empty, empty, empty], { jab: 20 }),
    });
    const dmg1 = result.roundStats.reduce(
      (s, r) => s + r.fighter1.damageDealt,
      0,
    );
    const dmg2 = result.roundStats.reduce(
      (s, r) => s + r.fighter2.damageDealt,
      0,
    );
    expect(dmg1).toBeGreaterThan(dmg2);
  });

  it("higher primary stats raise win% preview and MC win rate", () => {
    const plans = Array.from({ length: 3 }, () => basePlan());
    const strong = { fuerza: 75, agilidad: 70, vitalidad: 72 };
    const weak = { fuerza: 40, agilidad: 42, vitalidad: 38 };

    const preview = estimateWinProbability(
      { ...strong, skills: { jab: 60 }, plans },
      { ...weak, skills: { jab: 30 }, plans },
    );
    expect(preview.winPercent).toBeGreaterThan(60);
    expect(preview.statsEdge).toBeGreaterThan(0);

    const mc = monteCarloWinRate(
      {
        rounds: 3,
        seed: 99,
        fighter1: fighter(strong, plans),
        fighter2: fighter(weak, plans),
      },
      30,
    );
    expect(mc.winRate1).toBeGreaterThan(0.55);
  });

  it("win% preview moves with tactics RPS and plan slots", () => {
    const emptyPlans = Array.from({ length: 3 }, () =>
      basePlan({
        slot1: null,
        slot2: null,
        slot3: null,
        slot4: null,
        slot5: null,
        tactica: "normal",
      }),
    );
    const strongPlans = Array.from({ length: 3 }, () =>
      basePlan({
        slot1: "jab",
        slot2: "cross",
        slot3: "hook",
        slot4: "uppercut",
        slot5: "esquiva",
        tactica: "ofensiva",
      }),
    );
    const evenStats = { fuerza: 55, agilidad: 55, vitalidad: 55 };
    const withPlan = estimateWinProbability(
      {
        ...evenStats,
        skills: { jab: 70, cross: 70, hook: 70, uppercut: 70, esquiva: 50 },
        plans: strongPlans,
      },
      { ...evenStats, skills: {}, plans: emptyPlans },
    );
    const without = estimateWinProbability(
      { ...evenStats, skills: {}, plans: emptyPlans },
      {
        ...evenStats,
        skills: { jab: 70, cross: 70, hook: 70, uppercut: 70, esquiva: 50 },
        plans: strongPlans,
      },
    );
    expect(withPlan.winPercent).toBeGreaterThan(without.winPercent);
    expect(withPlan.tacticEdge).toBeGreaterThan(0);
    expect(withPlan.planEdge).toBeGreaterThan(0);
  });
});
