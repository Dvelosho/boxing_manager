import { describe, expect, it } from "vitest";
import { EventLog } from "../src/eventLog.js";
import {
  simulateMatch,
  simulateRound,
  type MatchRoundPlans,
} from "../src/match.js";
import { getPhase, Phase } from "../src/phase.js";
import {
  InMemoryPreparationStorage,
  PreparationService,
} from "../src/preparation.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";
import type { MatchConfig, RoundPlan } from "../src/types.js";

const plan = (
  slot1: string,
  slot2: string,
  slot3: string | null = "guardia",
): RoundPlan => ({
  postura: "orthodox",
  guardia: "media",
  slot1,
  slot2,
  slot3,
});

const config = (seed = 42, rounds = 3): MatchConfig => ({
  rounds,
  ticksPerRound: 300,
  tickDurationMs: 100,
  seed,
  restTicksBetweenRounds: 150,
});

function plansFor(rounds: number): MatchRoundPlans[] {
  return Array.from({ length: rounds }, () => ({
    plan1: plan("jab", "directo", "uppercut"),
    plan2: plan("gancho", "guardia", "clinch"),
  }));
}

describe("REFACTOR v4 integration", () => {
  // Test 1 — determinism
  it("1: same seed produces identical event logs and outcomes", () => {
    const cfg = config(123, 2);
    const plans = plansFor(2);
    const a = simulateMatch(cfg, plans, 123);
    const b = simulateMatch(cfg, plans, 123);
    expect(a.winner).toBe(b.winner);
    expect(a.method).toBe(b.method);
    expect(a.score1).toBe(b.score1);
    expect(a.score2).toBe(b.score2);
    expect(a.eventLog).toEqual(b.eventLog);
  });

  // Test 2 — phases across a round
  it("2: round ticks map to INITIAL/MIDDLE/FINAL", () => {
    const result = simulateRound(
      config(7, 1),
      plan("jab", "directo"),
      plan("gancho", "guardia"),
      7,
    );
    const phases = new Set(
      result.eventLog.filter((e) => e.phase).map((e) => e.phase),
    );
    expect(getPhase(0)).toBe(Phase.INITIAL);
    expect(getPhase(50)).toBe(Phase.MIDDLE);
    expect(getPhase(250)).toBe(Phase.FINAL);
    expect(phases.has(Phase.INITIAL) || phases.has("initial")).toBe(true);
    expect(result.duration).toBeGreaterThan(0);
  });

  // Test 3 — phase events can appear with highlight phase
  it("3: phase events (when present) use highlight=phase and catalog ids", () => {
    const result = simulateRound(
      config(99, 1),
      plan("jab", "directo", "jab"),
      plan("guardia", "respiro", "juegoPies"),
      99,
      { style1: "estilista", style2: "estilista" },
    );
    const phaseEvents = result.eventLog.filter((e) => e.type === "phase_event");
    for (const e of phaseEvents) {
      expect(e.highlight).toBe("phase");
      expect(e.category).toBe("phase");
      expect(typeof e.data.eventId).toBe("string");
    }
    // Soft assert: with open styles and many ticks we usually see at least one
    // (not mandatory every seed — empty is ok if conditions never matched)
    expect(result.eventLog.length).toBeGreaterThan(2);
  });

  // Test 4 — round damage knockdown can fire
  it("4: accumulated round damage can produce KNOCKDOWN_* events", () => {
    // Lower threshold so KD is reachable in a short aggressive round
    const cfg: MatchConfig = {
      ...config(55, 1),
      knockdownRules: {
        baseThreshold: 12,
        resistenciaCoefficient: 0,
        minThreshold: 12,
        maxThreshold: 12,
        maxGetupAttempts: 3,
        getupChances: [0.85, 0.55, 0.35],
        countDurationTicks: 5,
        hardDamageRatio: 1.5,
        bodyshotCategories: ["heavy"],
      },
    };
    let sawKd = false;
    for (let seed = 1; seed <= 40; seed++) {
      const result = simulateRound(
        cfg,
        plan("uppercut", "gancho", "directo"),
        plan("jab", "jab", "jab"),
        seed,
        { style1: "fajador", style2: "estilista" },
      );
      if (
        result.eventLog.some(
          (e) =>
            e.type === "KNOCKDOWN" &&
            String(e.data.eventId ?? "").startsWith("KNOCKDOWN_"),
        )
      ) {
        sawKd = true;
        break;
      }
    }
    expect(sawKd).toBe(true);
  });

  // Test 5 — getup sequence / KO path
  it("5: getup highlights appear after knockdown (or KO on failed getup)", () => {
    const cfg: MatchConfig = {
      ...config(3, 1),
      knockdownRules: {
        baseThreshold: 10,
        resistenciaCoefficient: 0,
        minThreshold: 10,
        maxThreshold: 10,
        maxGetupAttempts: 1,
        getupChances: [0.0], // force failed getup → KO
        countDurationTicks: 3,
        hardDamageRatio: 1.2,
        bodyshotCategories: ["heavy"],
      },
    };
    let sawGetupOrKo = false;
    for (let seed = 1; seed <= 50; seed++) {
      const result = simulateRound(
        cfg,
        plan("uppercut", "gancho", "directo"),
        plan("jab", "esquiva", "guardia"),
        seed,
        { style1: "fajador", style2: "estilista" },
      );
      const has = result.eventLog.some(
        (e) =>
          e.category === "getup" ||
          e.data.eventId === "FAILED_GETUP" ||
          (e.type === "KO" && e.highlight === "epic"),
      );
      if (has) {
        sawGetupOrKo = true;
        break;
      }
    }
    expect(sawGetupOrKo).toBe(true);
  });

  // Test 6 — preparation overrides plansByRound
  it("6: preparation session overrides fighter1 plans per round", () => {
    const storage = new InMemoryPreparationStorage();
    const svc = new PreparationService(storage);
    let session = svc.ensureSession(
      {
        matchId: "int-1",
        scheduledAt: "2026-11-01",
        fightDate: "2026-11-30",
        rounds: 2,
      },
      "fighter1",
    );
    session = svc.savePlan(
      session,
      1,
      plan("guardia", "guardia", "respiro"),
      "2026-11-10",
    );
    session = svc.savePlan(
      session,
      2,
      plan("jab", "jab", "jab"),
      "2026-11-10",
    );

    const cfg = config(8, 2);
    const basePlans = plansFor(2);
    // Aggressive default plans would throw many punches; prep round1 is defensive
    const withPrep = simulateMatch(cfg, basePlans, 8, {
      preparation: session,
      style1: "estilista",
      style2: "estilista",
    });
    const without = simulateMatch(cfg, basePlans, 8, {
      style1: "estilista",
      style2: "estilista",
    });
    expect(withPrep.eventLog).not.toEqual(without.eventLog);
  });

  // Test 7 — EventLog critical filters
  it("7: EventLog getCriticalMoments captures KD/getup", () => {
    const log = new EventLog();
    log.push({
      type: "punch_landed",
      tick: 1,
      target: "b",
      highlight: "none",
      category: "combat",
      data: {},
    });
    log.push({
      type: "KNOCKDOWN",
      tick: 2,
      target: "b",
      highlight: "critical",
      category: "knockdown",
      data: { eventId: "KNOCKDOWN_CLEAN" },
    });
    log.push({
      type: "getup",
      tick: 12,
      target: "b",
      highlight: "major",
      category: "getup",
      data: { eventId: "GETUP_EASY" },
    });
    expect(log.getCriticalMoments()).toHaveLength(2);
    expect(createRng(1).next()).toBeGreaterThanOrEqual(0);

    const glass = initFighterState(
      { fuerza: 80, agilidad: 40, vitalidad: 40 },
      "fajador",
      "orthodox",
      "media",
      "glass",
    );
    expect(glass.roundDamageThreshold).toBeGreaterThan(0);
  });
});
