import { describe, expect, it } from "vitest";
import { createRng } from "../src/rng.js";
import {
  parseMatchConfig,
  parseRoundPlan,
  safeParseMatchConfig,
} from "../src/types.js";

describe("mulberry32 RNG", () => {
  it("same seed produces the same sequence of 1000 numbers", () => {
    const a = createRng(42);
    const b = createRng(42);

    const seqA: number[] = [];
    const seqB: number[] = [];
    for (let i = 0; i < 1000; i++) {
      seqA.push(a.next());
      seqB.push(b.next());
    }

    expect(seqA).toEqual(seqB);
    expect(seqA.every((n) => n >= 0 && n < 1)).toBe(true);
  });

  it("different seeds diverge", () => {
    const a = createRng(1);
    const b = createRng(2);
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).not.toEqual(seqB);
  });

  it("fork is independent and deterministic", () => {
    const forkA = createRng(99).fork();
    const forkB = createRng(99).fork();

    const a1 = Array.from({ length: 50 }, () => forkA.next());
    const b1 = Array.from({ length: 50 }, () => forkB.next());
    expect(a1).toEqual(b1);

    const parent2 = createRng(7);
    const child = parent2.fork();
    const before = child.next();
    for (let i = 0; i < 100; i++) parent2.next();
    const after = child.next();
    expect(before).not.toBe(after);

    const childReplay = createRng(7).fork();
    expect(childReplay.next()).toBe(before);
    expect(childReplay.next()).toBe(after);
  });
});

describe("Zod parse helpers", () => {
  it("parses MatchConfig with tuning defaults", () => {
    const config = parseMatchConfig({
      rounds: 8,
      seed: 12345,
    });
    expect(config.rounds).toBe(8);
    expect(config.ticksPerRound).toBe(300);
    expect(config.tickDurationMs).toBe(100);
    expect(config.restTicksBetweenRounds).toBe(150);
  });

  it("rejects invalid MatchConfig", () => {
    const result = safeParseMatchConfig({ rounds: 0, seed: 1 });
    expect(result.success).toBe(false);
  });

  it("parses RoundPlan with catalog string slots", () => {
    const plan = parseRoundPlan({
      postura: "orthodox",
      guardia: "alta",
      slot1: "jab",
      slot2: null,
      slot3: "gancho",
    });
    expect(plan.guardia).toBe("alta");
    expect(plan.slot2).toBeNull();
  });
});
