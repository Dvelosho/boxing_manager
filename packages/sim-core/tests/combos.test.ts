import { describe, expect, it } from "vitest";
import { getCatalogAction } from "../src/catalog.js";
import {
  availableCombos,
  comboModifiers,
  getCombo,
  isComboAvailable,
  isComboValidAtDistance,
  learnCombo,
  learnableCombos,
  listCombos,
  starterCombos,
} from "../src/combos.js";
import { simulateMatch, simulateRound, type MatchRoundPlans } from "../src/match.js";
import type { RNG } from "../src/rng.js";
import { resolveHit } from "../src/resolve.js";
import { ritmoCombosConfig, ritmoMax } from "../src/ritmo.js";
import { skillMultipliers } from "../src/skills.js";
import { initFighterState } from "../src/stats.js";
import { createFighterProfile } from "../src/unlocks.js";
import type {
  Action,
  FighterState,
  GameEvent,
  MatchConfig,
  RoundPlan,
} from "../src/types.js";

const BASE = { fuerza: 55, agilidad: 55, vitalidad: 55 } as const;

const cfg: MatchConfig = {
  rounds: 3,
  ticksPerRound: 300,
  tickDurationMs: 100,
  seed: 11,
  restTicksBetweenRounds: 150,
};
const plan: RoundPlan = {
  postura: "orthodox",
  guardia: "media",
  slot1: "jab",
  slot2: "directo",
  slot3: "jab",
  slot4: null,
  slot5: null,
  slot6: null,
  slot7: null,
};
const plans: MatchRoundPlans[] = [1, 2, 3].map(() => ({ plan1: plan, plan2: plan }));

function fixedRng(value: number): RNG {
  return {
    get seed() {
      return 1;
    },
    next: () => value,
    fork() {
      return fixedRng(value);
    },
  };
}

function comboEvents(log: GameEvent[]): GameEvent[] {
  return log.filter((e) => e.type === "combo");
}

describe("combo catalog data", () => {
  it("has 8–10 combos of 2 and 3 punches from jab/cross/hook/uppercut", () => {
    const combos = listCombos();
    expect(combos.length).toBeGreaterThanOrEqual(8);
    expect(combos.length).toBeLessThanOrEqual(10);
    expect(combos.some((c) => c.punches.length === 2)).toBe(true);
    expect(combos.some((c) => c.punches.length === 3)).toBe(true);
    expect(combos.some((c) => c.punches.some((p) => p.endsWith("_body")))).toBe(true);
    const families = new Set(combos.flatMap((c) => c.punches.map((p) => p.split("_")[0])));
    expect([...families].sort()).toEqual(["cross", "hook", "jab", "uppercut"]);
    expect(new Set(combos.map((c) => c.id)).size).toBe(combos.length);
  });

  it("every punch exists and the combo's distances are reachable by all of them", () => {
    for (const c of listCombos()) {
      for (const p of c.punches) {
        const action = getCatalogAction(p);
        expect(action?.type, `${c.id}:${p}`).toBe("offensive");
        for (const d of c.validDistances) {
          expect(action?.validDistances, `${c.id}:${p}@${d}`).toContain(d);
        }
      }
      expect(c.ritmoCost).toBeLessThanOrEqual(ritmoMax());
      expect(c.bonus.staminaDiscount).toBeLessThan(1);
    }
  });
});

describe("combo availability and unlocks", () => {
  const skilled = {
    skills: { jab: 30, cross: 30, hook: 30 },
    combosSkill: 0,
    learnedCombos: ["jab_cross", "cross_hook"],
  };

  it("available = learned and requirements met", () => {
    expect(isComboAvailable("jab_cross", skilled)).toBe(true);
    // learned, but cross_hook needs combos skill 5
    expect(isComboAvailable("cross_hook", skilled)).toBe(false);
    // requirements met, but not learned
    expect(isComboAvailable("jab_jab", skilled)).toBe(false);
    expect(availableCombos(skilled).map((c) => c.id)).toEqual(["jab_cross"]);
  });

  it("learnableCombos lists unlearned combos whose requirements are met", () => {
    const ids = learnableCombos(skilled).map((c) => c.id);
    expect(ids).toContain("jab_jab");
    expect(ids).toContain("jab_hook");
    expect(ids).not.toContain("jab_cross");
    expect(ids).not.toContain("hook_uppercut");
  });

  it("learnCombo adds a learnable combo without mutating the profile", () => {
    const profile = createFighterProfile({
      skills: { jab: 30, cross: 30 },
      learnedCombos: [],
    });
    const ok = learnCombo(profile, "jab_jab");
    expect(ok.ok).toBe(true);
    expect(ok.profile.learnedCombos).toEqual(["jab_jab"]);
    expect(profile.learnedCombos).toEqual([]);
    expect(learnCombo(ok.profile, "jab_jab").ok).toBe(false);

    const hookless = learnCombo(profile, "jab_hook");
    expect(hookless.ok).toBe(false);
    const unknown = learnCombo(profile, "nope");
    expect(unknown.ok).toBe(false);
  });

  it("a new boxer starts with the combos of its 2 starting punches and a low combos skill", () => {
    const profile = createFighterProfile({ skills: { jab: 30, cross: 30 } });
    expect(profile.combosSkill).toBe(ritmoCombosConfig.combos.starterCombosSkill);
    expect(profile.learnedCombos.sort()).toEqual(["jab_cross", "jab_jab"]);
    expect(starterCombos({ hook: 30, uppercut: 30 })).toEqual(["hook_uppercut"]);
    // requirements not met → not granted
    expect(starterCombos({ jab: 10, cross: 10 })).toEqual([]);
  });
});

describe("combo modifiers", () => {
  it("bonus scales with the combos skill (pivot-20 curve)", () => {
    const combo = getCombo("jab_cross")!;
    const m = comboModifiers(combo, 50);
    const curve = skillMultipliers(50);
    expect(m.accuracyBonus).toBe(combo.bonus.accuracy);
    expect(m.damageMult).toBeCloseTo((1 + combo.bonus.damage) * curve.damageMult);
    expect(m.energyFactor).toBeCloseTo((1 - combo.bonus.staminaDiscount) * curve.costMult);
    expect(comboModifiers(combo, 80).damageMult).toBeGreaterThan(m.damageMult);
  });

  it("distance validity", () => {
    expect(isComboValidAtDistance(getCombo("jab_cross")!, "long")).toBe(true);
    expect(isComboValidAtDistance(getCombo("jab_cross")!, "close")).toBe(false);
    expect(isComboValidAtDistance(getCombo("hook_uppercut")!, "close")).toBe(true);
    expect(isComboValidAtDistance(getCombo("hook_uppercut")!, "long")).toBe(false);
  });

  it("resolveHit applies the combo damage bonus through the normal pipeline", () => {
    const jab = getCatalogAction("jab") as Action;
    const mk = (id: string): FighterState =>
      initFighterState(BASE, "", "orthodox", "media", id);
    const plain = resolveHit(mk("a"), mk("d"), jab, fixedRng(0), { distance: "mid" });
    const modifiers = comboModifiers(getCombo("jab_jab")!, 50);
    const combo = resolveHit(mk("a"), mk("d"), jab, fixedRng(0), {
      distance: "mid",
      combo: { id: "jab_jab", step: 0, modifiers },
    });
    expect(combo.damage).toBeCloseTo(plain.damage * modifiers.damageMult, 6);
    expect(combo.events[0]?.data.comboId).toBe("jab_jab");
    expect(combo.events[0]?.data.comboStep).toBe(0);
  });
});

describe("combos in the simulation", () => {
  it("a combo spends its ritmo cost once and throws its punches in order", () => {
    const r = simulateMatch(cfg, plans, 11, { style1: "estilista", style2: "estilista" });
    const combos = comboEvents(r.eventLog);
    expect(combos.length).toBeGreaterThan(0);

    for (const ev of combos) {
      const def = getCombo(String(ev.data.comboId))!;
      const actor = ev.target;
      const idx = r.eventLog.indexOf(ev);
      const before = [...r.eventLog.slice(0, idx)]
        .reverse()
        .find((e) => (e.data.ritmo as Record<string, number> | undefined)?.[actor] !== undefined);
      const banked = (before?.data.ritmo as Record<string, number> | undefined)?.[actor] ?? 0;
      expect((ev.data.ritmo as Record<string, number>)[actor]).toBe(banked - def.ritmoCost);

      const steps = r.eventLog
        .slice(idx + 1)
        .filter(
          (e) =>
            e.type.startsWith("punch_") &&
            e.data.attackerId === actor &&
            e.data.comboId === def.id,
        )
        .slice(0, def.punches.length);
      steps.forEach((e, i) => expect(e.data.comboStep).toBe(i));
      expect(steps.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("no combos without learned combos", () => {
    const f1 = initFighterState(BASE, "estilista", "orthodox", "media", "fighter1", {
      skills: { jab: 50, cross: 50 },
      combosSkill: 50,
      learnedCombos: [],
    });
    const r = simulateRound(cfg, plan, plan, 11, {
      fighter1: f1,
      style1: "estilista",
      style2: "estilista",
    });
    expect(comboEvents(r.eventLog).every((e) => e.target !== "fighter1")).toBe(true);
    expect(r.finalStats.fighter1.combosUsed).toBe(0);
  });

  it("is deterministic for the same seed", () => {
    const a = simulateMatch(cfg, plans, 42, { style1: "estilista", style2: "fajador" });
    const b = simulateMatch(cfg, plans, 42, { style1: "estilista", style2: "fajador" });
    expect(a.eventLog).toEqual(b.eventLog);
    expect(comboEvents(a.eventLog).length).toBe(comboEvents(b.eventLog).length);
  });
});
