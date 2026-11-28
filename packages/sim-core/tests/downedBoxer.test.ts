import { describe, expect, it } from "vitest";
import {
  ENGINE_VERSION,
  LEGACY_ENGINE_VERSION,
  engineVersionOf,
  isCurrentEngine,
} from "../src/engineVersion.js";
import { simulateMatch, type MatchRoundPlans } from "../src/match.js";
import { resolveHit } from "../src/resolve.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";
import type { Action, GameEvent, MatchConfig, RoundPlan } from "../src/types.js";

const plan = (a: string, b: string, c: string | null = "guardia"): RoundPlan => ({
  postura: "orthodox",
  guardia: "media",
  slot1: a,
  slot2: b,
  slot3: c,
});

const config = (seed: number): MatchConfig => ({
  rounds: 3,
  ticksPerRound: 300,
  tickDurationMs: 100,
  seed,
  restTicksBetweenRounds: 150,
});

const plans: MatchRoundPlans[] = Array.from({ length: 3 }, () => ({
  plan1: plan("gancho", "directo", "uppercut"),
  plan2: plan("gancho", "jab", "uppercut"),
}));

const PUNCH_TYPES = new Set(["punch_landed", "punch_missed", "punch_blocked", "COUNTER_HIT"]);

/** Punch events aimed at a boxer while he was on the canvas. */
function punchesOnDowned(log: readonly GameEvent[]): GameEvent[] {
  const down = new Set<string>();
  const offenders: GameEvent[] = [];
  for (const e of log) {
    if (e.type === "round_start") down.clear();
    else if (e.type === "KNOCKDOWN") down.add(e.target);
    else if (e.type === "getup" && e.data.getupType !== "FAILED") down.delete(e.target);
    else if (PUNCH_TYPES.has(e.type) && down.has(e.target)) offenders.push(e);
  }
  return offenders;
}

describe("a downed boxer cannot be hit", () => {
  it("no punch event targets a boxer between his knockdown and his get-up", () => {
    let knockdowns = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const r = simulateMatch(config(seed), plans, seed, {
        style1: "fajador",
        style2: "fajador",
      });
      knockdowns += r.eventLog.filter((e) => e.type === "KNOCKDOWN").length;
      expect(punchesOnDowned(r.eventLog), `seed ${seed}`).toEqual([]);
    }
    expect(knockdowns).toBeGreaterThan(30);
  });

  it("resolveHit ignores a downed defender", () => {
    const attacker = initFighterState(
      { fuerza: 90, agilidad: 60, vitalidad: 60 }, "fajador", "orthodox", "media", "atk",
    );
    const defender = initFighterState(
      { fuerza: 50, agilidad: 50, vitalidad: 50 }, "estilista", "orthodox", "media", "def",
    );
    defender.isDown = true;
    const hp = defender.hp;
    const gancho: Action = {
      id: "gancho",
      type: "offensive",
      cost: 12,
      ticks: 22,
      skill: 50,
      kFue: 0.45,
      baseDamage: 24,
      accuracy: 0.62,
      equilibriumDamage: 18,
      recoveryTicks: 8,
      category: "heavy",
      target: "opponent",
    };
    const res = resolveHit(attacker, defender, gancho, createRng(5), { distance: "mid" });
    expect(res.hit).toBe(false);
    expect(res.damage).toBe(0);
    expect(res.events).toEqual([]);
    expect(defender.hp).toBe(hp);
  });

  it("the same seed still gives the same fight", () => {
    const run = () =>
      simulateMatch(config(77), plans, 77, { style1: "fajador", style2: "estilista" });
    const a = run();
    const b = run();
    expect(a.eventLog).toEqual(b.eventLog);
    expect(a.winner).toBe(b.winner);
  });
});

describe("engine version", () => {
  it("a played fight carries the current version", () => {
    const r = simulateMatch(config(9), plans, 9);
    expect(r.engineVersion).toBe(ENGINE_VERSION);
    const end = r.eventLog[r.eventLog.length - 1]!;
    expect(end.type).toBe("match_end");
    expect(end.data.engineVersion).toBe(ENGINE_VERSION);
  });

  it("fights saved without a version count as the legacy engine", () => {
    expect(LEGACY_ENGINE_VERSION).toBe(1);
    expect(ENGINE_VERSION).toBeGreaterThan(LEGACY_ENGINE_VERSION);
    expect(engineVersionOf(undefined)).toBe(LEGACY_ENGINE_VERSION);
    expect(engineVersionOf(null)).toBe(LEGACY_ENGINE_VERSION);
    expect(engineVersionOf(Number.NaN)).toBe(LEGACY_ENGINE_VERSION);
    expect(isCurrentEngine(undefined)).toBe(false);
    expect(isCurrentEngine(LEGACY_ENGINE_VERSION)).toBe(false);
    expect(isCurrentEngine(ENGINE_VERSION)).toBe(true);
  });
});
