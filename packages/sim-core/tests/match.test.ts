import { describe, expect, it } from "vitest";
import {
  simulateMatch,
  simulateRest,
  simulateRound,
  type MatchRoundPlans,
} from "../src/match.js";
import { getCatalogAction } from "../src/catalog.js";
import { initFighterState } from "../src/stats.js";
import type { MatchConfig, RoundPlan } from "../src/types.js";

const BASE = { fuerza: 55, agilidad: 55, vitalidad: 55 } as const;

function plan(
  slot1: string,
  slot2: string,
  slot3: string,
): RoundPlan {
  return {
    postura: "orthodox",
    guardia: "media",
    slot1,
    slot2,
    slot3,
  };
}

function config(rounds: number, seed = 123): MatchConfig {
  return {
    rounds,
    ticksPerRound: 300,
    tickDurationMs: 100,
    seed,
    restTicksBetweenRounds: 150,
  };
}

describe("simulateRound", () => {
  it("plan affects chosen actions", () => {
    const cfg = config(1, 99);
    const jabPlan = plan("jab", "jab", "jab");
    const hookPlan = plan("gancho", "uppercut", "gancho");
    const idleOpp = plan("guardia", "guardia", "respiro");

    const jabRound = simulateRound(cfg, jabPlan, idleOpp, 99, {
      style1: "estilista",
      style2: "estilista",
    });
    const hookRound = simulateRound(cfg, hookPlan, idleOpp, 99, {
      style1: "fajador",
      style2: "estilista",
    });

    const jabActions = jabRound.finalStats.fighter1.actions;
    const hookActions = hookRound.finalStats.fighter1.actions;

    expect((jabActions.jab ?? 0)).toBeGreaterThan(0);
    expect((hookActions.gancho ?? 0) + (hookActions.uppercut ?? 0)).toBeGreaterThan(
      0,
    );
    // Different plans → different action histograms
    expect(jabActions).not.toEqual(hookActions);
  });

  it("round stats are ready for React UI", () => {
    const result = simulateRound(
      config(1),
      plan("jab", "directo", "esquiva"),
      plan("gancho", "guardia", "clinch"),
      7,
    );
    const s = result.finalStats;

    expect(s.round).toBe(1);
    expect(s.durationTicks).toBeGreaterThan(0);
    expect(s.fighter1).toMatchObject({
      id: expect.any(String),
      damageDealt: expect.any(Number),
      punchesThrown: expect.any(Number),
      punchesLanded: expect.any(Number),
      hpEnd: expect.any(Number),
      hpMax: expect.any(Number),
      energyEnd: expect.any(Number),
      score: expect.any(Number),
      actions: expect.any(Object),
    });
    expect(s.fighter2.hpEnd).toBeLessThanOrEqual(s.fighter2.hpMax);
    expect(result.eventLog.length).toBeGreaterThan(0);
    expect(result.eventLog.some((e) => e.type === "round_start")).toBe(true);
  });
});

describe("counter window (inRecovery)", () => {
  it("COUNTER_LIMPIO only fires during the recovery right after the attacker's punch", () => {
    const adaptive = plan("adaptativo", "adaptativo", "adaptativo");
    let counters = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const result = simulateRound(config(1, seed), adaptive, adaptive, seed, {
        style1: "fajador",
        style2: "contragolpeador",
      });
      const log = result.eventLog;
      log.forEach((ev, i) => {
        if (ev.type !== "phase_event" || ev.data.eventId !== "COUNTER_LIMPIO") return;
        counters += 1;
        const lastPunch = log
          .slice(0, i)
          .reverse()
          .find(
            (e) =>
              (e.type === "punch_landed" ||
                e.type === "punch_missed" ||
                e.type === "punch_blocked") &&
              e.data.attackerId === ev.target,
          );
        expect(lastPunch).toBeDefined();
        const entry = getCatalogAction(String(lastPunch!.data.actionId))!;
        const punchEnds = lastPunch!.tick + (entry.baseTicks ?? 1);
        expect(ev.tick).toBeGreaterThanOrEqual(punchEnds);
        expect(ev.tick).toBeLessThan(punchEnds + (entry.recoveryTicks ?? 0));
      });
    }
    expect(counters).toBeGreaterThan(0);
  });
});

describe("simulateRest", () => {
  it("recovers energy/hp and clears cuts", () => {
    const f1 = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    const f2 = initFighterState(BASE, "fajador", "orthodox", "media", "b");
    f1.energy = f1.energyMax * 0.2;
    f1.hp = f1.hpMax * 0.5;
    f1.equilibrium = 0;
    f1.visual = "cut";
    f1.bleedPerTick = 0.5;

    const beforeE = f1.energy;
    const beforeHp = f1.hp;
    const rest = simulateRest(f1, f2, config(3));

    expect(rest.fighter1.energy).toBeGreaterThan(beforeE);
    expect(rest.fighter1.hp).toBeGreaterThan(beforeHp);
    expect(rest.fighter1.equilibrium).toBe(rest.fighter1.equilibriumMax);
    expect(rest.fighter1.visual).toBeNull();
    expect(rest.fighter1.bleedPerTick).toBe(0);
    expect(rest.summary.cutHealed1).toBe(true);
  });
});

describe("simulateMatch", () => {
  it.each([3, 6, 10, 12])("supports %i rounds from config", (rounds) => {
    const plans: MatchRoundPlans[] = Array.from({ length: rounds }, () => ({
      plan1: plan("jab", "directo", "esquiva"),
      plan2: plan("gancho", "uppercut", "guardia"),
    }));

    const result = simulateMatch(config(rounds, rounds * 11), plans, rounds * 11);

    expect(result.roundStats.length).toBeGreaterThan(0);
    expect(result.roundStats.length).toBeLessThanOrEqual(rounds);
    // If no early stop, all rounds present
    if (result.method === "decision") {
      expect(result.roundStats.length).toBe(rounds);
    }
    expect(["fighter1", "fighter2", "draw"]).toContain(result.winner);
    expect(["ko", "tko", "decision"]).toContain(result.method);
    expect(result.eventLog.some((e) => e.type === "match_end")).toBe(true);
  });
});
