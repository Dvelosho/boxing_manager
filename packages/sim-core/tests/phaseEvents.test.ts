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

    const factor = Number(
      (counter.effects.find((e) => e.type === "applyDamageModifier") as {
        factor?: number;
      }).factor,
    );
    expect(factor).toBeGreaterThan(1);
    expect(applied.gameEvent.data.eventId).toBe("COUNTER_LIMPIO");
    expect(defender.damageModifier).toBeCloseTo(factor);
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

describe("COUNTER_LIMPIO restrictions", () => {
  function counterPair() {
    const attacker = initFighterState(BASE, "fajador", "orthodox", "media", "atk");
    const defender = initFighterState(
      BASE,
      "contragolpeador",
      "orthodox",
      "media",
      "def",
    );
    return { attacker, defender };
  }

  it("needs the attacker in recovery and passes the rng gate", () => {
    const { attacker, defender } = counterPair();
    const engine = new PhaseEventEngine(createRng(3));
    const def = engine
      .poolFor(Phase.MIDDLE)
      .find((e) => e.id === "COUNTER_LIMPIO")!;
    const ctx = { tick: 100, attacker, defender };

    attacker.inRecovery = false;
    expect(
      evaluatePhaseCondition(def.condition, { ...ctx, conditionRng: 0 }, createRng(1)),
    ).toBe(false);

    attacker.inRecovery = true;
    expect(
      evaluatePhaseCondition(def.condition, { ...ctx, conditionRng: 0 }, createRng(1)),
    ).toBe(true);
    expect(
      evaluatePhaseCondition(def.condition, { ...ctx, conditionRng: 0.99 }, createRng(1)),
    ).toBe(false);
  });

  it("respects cooldownTicks per attacker→defender pair", () => {
    const { attacker, defender } = counterPair();
    attacker.inRecovery = true;
    const base = new PhaseEventEngine(createRng(1));
    const counter = base
      .poolFor(Phase.MIDDLE)
      .find((e) => e.id === "COUNTER_LIMPIO")!;
    expect(counter.cooldownTicks).toBeGreaterThan(0);

    // Pool with only COUNTER_LIMPIO and an always-true gate.
    const onlyCounter = { ...counter, condition: "defender.style == 'contragolpeador' && attacker.inRecovery" };
    const engine = new PhaseEventEngine(createRng(1), {
      ...base.config,
      phases: {
        ...base.config.phases,
        middle: { events: [onlyCounter] },
      },
    });

    expect(engine.rollPhaseEvent({ tick: 100, attacker, defender })?.event.id).toBe(
      "COUNTER_LIMPIO",
    );
    expect(engine.rollPhaseEvent({ tick: 101, attacker, defender })).toBeNull();
    expect(
      engine.rollPhaseEvent({ tick: 100 + counter.cooldownTicks - 1, attacker, defender }),
    ).toBeNull();
    expect(
      engine.rollPhaseEvent({ tick: 100 + counter.cooldownTicks, attacker, defender })?.event.id,
    ).toBe("COUNTER_LIMPIO");
  });
});
