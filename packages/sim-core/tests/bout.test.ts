import { describe, expect, it } from "vitest";
import {
  BOUT_FIGHTER_IDS,
  fightSeed,
  simulateBout,
  type BoutFighter,
  type BoutInput,
} from "../src/bout.js";
import { simulateMatch } from "../src/match.js";
import { initFighterState } from "../src/stats.js";
import type { RoundPlan } from "../src/types.js";

function plan(guardia = "alta", slot1: string | null = null): RoundPlan {
  return {
    postura: "orthodox",
    guardia,
    slot1,
    slot2: null,
    slot3: null,
    slot4: null,
    slot5: null,
    slot6: null,
    slot7: null,
  };
}

const player: BoutFighter = {
  primaries: { fuerza: 55, agilidad: 50, vitalidad: 55 },
  style: "estilista",
  // Skill 50 matches the former flat catalog skill so reach/seed fixtures stay useful.
  skills: { jab: 50, cross: 50 },
  combosSkill: 10,
  learnedCombos: [],
  plans: [plan("alta", "jab")],
};

const rival: BoutFighter = {
  primaries: { fuerza: 72, agilidad: 52, vitalidad: 60 },
  style: "fajador",
  skills: { jab: 55, cross: 50, hook: 48, uppercut: 42 },
  combosSkill: 40,
  learnedCombos: [],
  plans: [plan("philly_shell")],
};

function input(seed: number, rounds = 3): BoutInput {
  return { rounds, seed, fighter1: player, fighter2: rival };
}

describe("fightSeed", () => {
  it("is a stable unsigned 32-bit hash of its parts", () => {
    const a = fightSeed("uid-1", "event-1", "boxer-1", "rival-1", "2026-11-27");
    expect(a).toBe(
      fightSeed("uid-1", "event-1", "boxer-1", "rival-1", "2026-11-27"),
    );
    expect(Number.isInteger(a)).toBe(true);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(2 ** 32);
  });

  it("changes when any part changes", () => {
    const base = fightSeed("uid-1", "event-1", "2026-11-27");
    expect(fightSeed("uid-2", "event-1", "2026-11-27")).not.toBe(base);
    expect(fightSeed("uid-1", "event-2", "2026-11-27")).not.toBe(base);
    expect(fightSeed("uid-1", "event-1", "2026-11-28")).not.toBe(base);
  });
});

describe("simulateBout", () => {
  it("same seed and fighters → identical result", () => {
    expect(simulateBout(input(42))).toEqual(simulateBout(input(42)));
  });

  it("different seeds give different fights", () => {
    const logs = new Set(
      [1, 2, 3, 4, 5].map((s) => JSON.stringify(simulateBout(input(s)).eventLog)),
    );
    expect(logs.size).toBeGreaterThan(1);
  });

  it("stamps both fighters' vitals on every event", () => {
    const res = simulateBout(input(7));
    expect(res.eventLog.length).toBeGreaterThan(0);
    for (const e of res.eventLog) {
      const vitals = e.data.vitals as Record<string, { hp: number }>;
      expect(vitals[BOUT_FIGHTER_IDS.a]?.hp).toBeTypeOf("number");
      expect(vitals[BOUT_FIGHTER_IDS.b]?.hp).toBeTypeOf("number");
    }
    const last = res.eventLog[res.eventLog.length - 1]!;
    const vitals = last.data.vitals as Record<string, { hp: number }>;
    expect(vitals.fighter1!.hp).toBeCloseTo(res.fighter1.hp);
    expect(vitals.fighter2!.hp).toBeCloseTo(res.fighter2.hp);
  });

  it("vitals never change the outcome", () => {
    const plans = Array.from({ length: 3 }, () => ({
      plan1: plan("alta", "jab"),
      plan2: plan("philly_shell"),
    }));
    const fighters = () => ({
      fighter1: initFighterState(player.primaries, player.style, "orthodox", "alta", "fighter1", player),
      fighter2: initFighterState(rival.primaries, rival.style, "orthodox", "philly_shell", "fighter2", rival),
    });
    for (const seed of [3, 11, 19]) {
      const config = { rounds: 3, seed, ticksPerRound: 300, tickDurationMs: 100, restTicksBetweenRounds: 150 };
      const plain = simulateMatch(config, plans, seed, fighters());
      const stamped = simulateMatch(config, plans, seed, { ...fighters(), vitals: true });
      expect(stamped.winner).toBe(plain.winner);
      expect(stamped.method).toBe(plain.method);
      expect(stamped.roundStats).toEqual(plain.roundStats);
      expect(stamped.eventLog.map((e) => e.type)).toEqual(
        plain.eventLog.map((e) => e.type),
      );
    }
  });

  it("round_end carries the round number", () => {
    const res = simulateBout(input(3));
    const ends = res.eventLog.filter((e) => e.type === "round_end");
    ends.forEach((e, i) => expect(e.data.round).toBe(i + 1));
  });

  it("repeats the last plan when a fighter has fewer plans than rounds", () => {
    const short = simulateBout({ ...input(9, 5) });
    expect(short.roundStats.length).toBeGreaterThan(0);
  });
});

describe("body in the bout", () => {
  it("starts with less energy after a weigh-in fine, and keeps it with no penalty", () => {
    const full = simulateBout({ ...input(5, 1), fighter1: { ...player, startEnergy: 1 } });
    const same = simulateBout({ ...input(5, 1), fighter1: player });
    expect(full.eventLog).toEqual(same.eventLog);
    const tired = simulateBout({ ...input(5, 1), fighter1: { ...player, startEnergy: 0.6 } });
    expect(tired.eventLog).not.toEqual(same.eventLog);
  });

  it("an equal reach is the same fight as no reach; a different one changes it", () => {
    // Seed 3: reach bonus actually flips at least one jab roll (seed 11 no longer does).
    const base = simulateBout(input(3, 3));
    const equal = simulateBout({
      ...input(3, 3),
      fighter1: { ...player, reachCm: 180 },
      fighter2: { ...rival, reachCm: 180 },
    });
    expect(equal.eventLog).toEqual(base.eventLog);
    const longer = simulateBout({
      ...input(3, 3),
      fighter1: { ...player, reachCm: 195 },
      fighter2: { ...rival, reachCm: 175 },
    });
    expect(longer.eventLog).not.toEqual(base.eventLog);
  });

  it("longer reach wins a little more: moderate, never decisive", () => {
    const mirror = (reachCm: number): BoutFighter => ({
      primaries: { fuerza: 60, agilidad: 60, vitalidad: 60 },
      style: "estilista",
      skills: { jab: 50, cross: 50, hook: 50, uppercut: 50 },
      combosSkill: 30,
      learnedCombos: [],
      reachCm,
      plans: [
        { ...plan("alta", "adaptativo"), slot2: "adaptativo", slot3: "adaptativo" },
      ],
    });
    let longWins = 0;
    let shortWins = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const a = simulateBout({ rounds: 3, seed, fighter1: mirror(195), fighter2: mirror(180) });
      const b = simulateBout({ rounds: 3, seed, fighter1: mirror(180), fighter2: mirror(195) });
      if (a.winner === "fighter1") longWins++;
      if (a.winner === "fighter2") shortWins++;
      if (b.winner === "fighter2") longWins++;
      if (b.winner === "fighter1") shortWins++;
    }
    expect(longWins).toBeGreaterThan(shortWins);
    expect(longWins / (longWins + shortWins)).toBeLessThan(0.7);
  });
});
