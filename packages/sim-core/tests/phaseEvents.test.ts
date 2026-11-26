import { describe, expect, it } from "vitest";
import {
  evaluatePhaseCondition,
  PhaseEventEngine,
} from "../src/phaseEvents.js";
import { Phase, getPhase } from "../src/phase.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";

const BASE = { fuerza: 60, agilidad: 55, vitalidad: 55 } as const;

function fighters(style = "estilista") {
  return {
    attacker: initFighterState(BASE, style, "orthodox", "media", "atk"),
    defender: initFighterState(BASE, "fajador", "orthodox", "media", "def"),
  };
}

describe("PhaseEventEngine pools", () => {
  it("uses initial/middle/final pools by tick", () => {
    const engine = new PhaseEventEngine(createRng(1));
    expect(engine.poolFor(Phase.INITIAL).map((e) => e.id)).toContain(
      "JAB_TANTEO",
    );
    expect(engine.poolFor(Phase.INITIAL).map((e) => e.id)).toContain(
      "RUSH_UPPERCUT",
    );
    expect(engine.poolFor(Phase.MIDDLE).map((e) => e.id)).toContain(
      "COMBO_CLEAN",
    );
    expect(engine.poolFor(Phase.FINAL).map((e) => e.id)).toContain(
      "CIERRE_AGRESIVO",
    );
    expect(getPhase(10)).toBe(Phase.INITIAL);
    expect(getPhase(100)).toBe(Phase.MIDDLE);
    expect(getPhase(260)).toBe(Phase.FINAL);
  });

  it("never fires events whose condition is false", () => {
    const { attacker, defender } = fighters("contragolpeador");
    // RUSH_UPPERCUT requires style != contragolpeador
    const ok = evaluatePhaseCondition(
      "style != 'contragolpeador' && energy > 0.70",
      { tick: 5, attacker, defender },
      createRng(1),
    );
    expect(ok).toBe(false);

    const never = evaluatePhaseCondition(
      "false",
      { tick: 5, attacker, defender },
      createRng(1),
    );
    expect(never).toBe(false);
  });

  it("rollPhaseEvent returns highlight phase with exact event ids", () => {
    const { attacker, defender } = fighters("estilista");
    attacker.energy = attacker.energyMax;
    const engine = new PhaseEventEngine(createRng(42));
    let found: string | null = null;
    for (let i = 0; i < 50; i++) {
      const applied = engine.rollPhaseEvent({
        tick: 5,
        attacker: { ...attacker },
        defender: { ...defender },
      });
      if (applied) {
        found = applied.event.id;
        expect(applied.gameEvent.highlight).toBe("phase");
        expect(applied.gameEvent.category).toBe("phase");
        expect([
          "RUSH_UPPERCUT",
          "JAB_TANTEO",
          "ESTUDIO_DISTANCIA",
          "PRESION_INICIAL",
          "BLOQUEO_INICIAL",
        ]).toContain(applied.event.id);
        break;
      }
    }
    expect(found).toBeTruthy();
  });
});

describe("PhaseEventEngine one-shot modifiers", () => {
  it("COUNTER_LIMPIO buffs the countering defender, not the attacker", () => {
    const attacker = initFighterState(BASE, "fajador", "orthodox", "media", "atk");
    const defender = initFighterState(
      BASE,
      "contragolpeador",
      "orthodox",
      "media",
      "def",
    );
    const engine = new PhaseEventEngine(createRng(7));
    const counter = engine
      .poolFor(Phase.MIDDLE)
      .find((e) => e.id === "COUNTER_LIMPIO")!;

    const applied = engine.applyEffects(counter, {
      tick: 100,
      attacker,
      defender,
    });

    expect(applied.forceCounter).toBe(true);
    expect(defender.damageModifier).toBeCloseTo(1.35);
    expect(attacker.damageModifier).toBe(1);
  });

  it("repeated events do not compound a pending damage modifier", () => {
    const { attacker, defender } = fighters("fajador");
    const engine = new PhaseEventEngine(createRng(7));
    const rush = engine
      .poolFor(Phase.FINAL)
      .find((e) => e.id === "ULTIMO_PUSH")!;

    for (let i = 0; i < 5; i++) {
      engine.applyEffects(rush, { tick: 260, attacker, defender });
    }

    expect(attacker.damageModifier).toBeCloseTo(1.25);
  });
});
