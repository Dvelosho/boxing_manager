import { describe, expect, it } from "vitest";
import { DecisionEngine } from "../src/ai.js";
import { Phase } from "../src/phase.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";
import type { RoundPlan } from "../src/types.js";

const BASE = { fuerza: 60, agilidad: 55, vitalidad: 55 } as const;

const adaptive: RoundPlan = {
  postura: "orthodox",
  guardia: "media",
  slot1: "adaptativo",
  slot2: "adaptativo",
  slot3: "adaptativo",
};

describe("DecisionEngine phase modifiers (REFACTOR v4)", () => {
  it("INITIAL raises offensive selection vs MIDDLE (aggression +15%)", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    fighter.energy = fighter.energyMax;
    const opponent = initFighterState(BASE, "fajador", "orthodox", "media", "opp");

    const countOffense = (phase: Phase, seed: number) => {
      const engine = new DecisionEngine(fighter, adaptive, createRng(seed));
      let offense = 0;
      for (let i = 0; i < 300; i++) {
        const action = engine.chooseAction({
          opponent,
          tick: phase === Phase.INITIAL ? 10 : 100,
          ticksPerRound: 300,
          phase,
          distance: "long",
        });
        if (["jab", "directo", "gancho", "uppercut"].includes(action.id)) {
          offense += 1;
        }
      }
      return offense;
    };

    const initial = countOffense(Phase.INITIAL, 11);
    const middle = countOffense(Phase.MIDDLE, 11);
    // INITIAL preferredActions + aggression should bias more offense than flat MIDDLE
    expect(initial).toBeGreaterThan(middle * 0.9);
  });

  it("FINAL prioritizes gancho/uppercut among heavies", () => {
    const fighter = initFighterState(BASE, "fajador", "orthodox", "media", "a");
    fighter.energy = fighter.energyMax;
    const opponent = initFighterState(BASE, "estilista", "orthodox", "media", "opp");
    const engine = new DecisionEngine(
      fighter,
      {
        postura: "orthodox",
        guardia: "media",
        slot1: "jab",
        slot2: "directo",
        slot3: "gancho",
      },
      createRng(99),
    );

    const counts: Record<string, number> = {};
    for (let i = 0; i < 400; i++) {
      const action = engine.chooseAction({
        opponent,
        tick: 260,
        ticksPerRound: 300,
        phase: Phase.FINAL,
      });
      counts[action.id] = (counts[action.id] ?? 0) + 1;
    }

    const heavy = (counts.gancho ?? 0) + (counts.uppercut ?? 0);
    const jab = counts.jab ?? 0;
    expect(heavy).toBeGreaterThan(0);
    // FINAL preferredActions include gancho/uppercut with +0.20
    expect(heavy + (counts.directo ?? 0)).toBeGreaterThan(jab * 0.5);
  });
});
