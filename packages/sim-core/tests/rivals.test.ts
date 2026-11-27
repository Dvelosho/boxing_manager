import { describe, expect, it } from "vitest";
import { classWeightRange, heightRange, reachRange, weightClasses } from "../src/body.js";
import { fighterRating, rivalLevel } from "../src/career.js";
import { simulateBout, type BoutFighter } from "../src/bout.js";
import {
  generateRival,
  generateRivalBatch,
  getDifficulty,
  listDifficulties,
  rivalSeed,
  rivalsConfig,
  type GeneratedRival,
} from "../src/rivals.js";
import type { RoundPlan } from "../src/types.js";

const CLASSES = weightClasses().map((c) => c.id);
const DIFFICULTIES = listDifficulties().map((d) => d.id);

function rating(r: GeneratedRival): number {
  return fighterRating({
    baseStats: { fuerza: r.fuerza, agilidad: r.agilidad, vitalidad: r.vitalidad },
    skills: r.skills,
  });
}

function plan(guardia: string): RoundPlan {
  return {
    postura: "orthodox",
    guardia,
    slot1: null,
    slot2: null,
    slot3: null,
    slot4: null,
    slot5: null,
    slot6: null,
    slot7: null,
  };
}

function fighter(r: GeneratedRival): BoutFighter {
  return {
    primaries: { fuerza: r.fuerza, agilidad: r.agilidad, vitalidad: r.vitalidad },
    style: r.style,
    skills: r.skills,
    combosSkill: r.combosSkill,
    learnedCombos: r.learnedCombos,
    reachCm: r.reachCm,
    plans: [plan(r.learnedGuards[0]!)],
  };
}

describe("random rivals", () => {
  it("is deterministic by seed and changes with it", () => {
    const input = { seed: 42, weightClass: "ligero", difficulty: "media" };
    expect(generateRival(input)).toEqual(generateRival(input));
    expect(generateRival({ ...input, seed: 43 })).not.toEqual(generateRival(input));
    expect(generateRival({ ...input, seed: 43 }).id).not.toBe(generateRival(input).id);
    expect(rivalSeed("gym", 0)).toBe(rivalSeed("gym", 0));
    expect(rivalSeed("gym", 0)).not.toBe(rivalSeed("gym", 1));
  });

  it("fits the weight class: body, height and reach", () => {
    for (const weightClass of CLASSES) {
      for (let seed = 1; seed <= 12; seed++) {
        const r = generateRival({ seed, weightClass, difficulty: "dificil" });
        const { minKg, maxKg } = classWeightRange(weightClass);
        const h = heightRange(weightClass, r.age);
        const reach = reachRange(r.heightCm);
        expect(r.weightClass).toBe(weightClass);
        expect(r.weightKg).toBeGreaterThan(minKg);
        expect(r.weightKg).toBeLessThan(maxKg);
        expect(r.heightCm).toBeGreaterThanOrEqual(h.minCm);
        expect(r.heightCm).toBeLessThanOrEqual(h.maxCm);
        expect(r.reachCm).toBeGreaterThanOrEqual(reach.minCm);
        expect(r.reachCm).toBeLessThanOrEqual(reach.maxCm);
      }
    }
  });

  it("each difficulty lands on its rival level and gets stronger", () => {
    const means: number[] = [];
    for (const id of DIFFICULTIES) {
      const diff = getDifficulty(id)!;
      const ratings: number[] = [];
      for (let seed = 1; seed <= 40; seed++) {
        const r = generateRival({ seed, weightClass: "welter", difficulty: id });
        ratings.push(rating(r));
        expect(rivalLevel(rating(r)).id).toBe(diff.level);
      }
      means.push(ratings.reduce((a, b) => a + b, 0) / ratings.length);
    }
    expect(means).toEqual([...means].sort((a, b) => a - b));
  });

  it("easy is a basic boxer: two punches at novice level and two guards", () => {
    const r = generateRival({ seed: 7, weightClass: "pluma", difficulty: "facil" });
    expect(Object.keys(r.skills)).toHaveLength(2);
    expect(r.learnedGuards).toHaveLength(2);
    for (const skill of Object.values(r.skills)) expect(skill).toBeLessThanOrEqual(34);
    expect(Math.max(r.fuerza, r.agilidad, r.vitalidad)).toBeLessThanOrEqual(60);
  });

  it("builds a valid record, stats and learned lists", () => {
    for (const difficulty of DIFFICULTIES) {
      for (let seed = 1; seed <= 20; seed++) {
        const r = generateRival({ seed, weightClass: "mediano", difficulty });
        const { min, max } = rivalsConfig.statBounds;
        for (const s of [r.fuerza, r.agilidad, r.vitalidad]) {
          expect(s).toBeGreaterThanOrEqual(min);
          expect(s).toBeLessThanOrEqual(max);
        }
        expect(r.wins + r.losses).toBeGreaterThanOrEqual(0);
        expect(r.losses).toBeGreaterThanOrEqual(0);
        expect(new Set(r.learnedGuards).size).toBe(r.learnedGuards.length);
        expect(rivalsConfig.styles).toContain(r.style);
        expect(r.name.length).toBeGreaterThan(3);
      }
    }
  });

  it("a batch has the configured size, distinct rivals, and asking again gives new ones", () => {
    const ask = (takenIds: ReadonlySet<string>) =>
      generateRivalBatch({ key: "gym", weightClass: "pluma", difficulty: "dificil", takenIds });
    const first = ask(new Set());
    expect(first).toHaveLength(rivalsConfig.batchSize);
    expect(new Set(first.map((r) => r.id)).size).toBe(first.length);
    expect(ask(new Set())).toEqual(first);
    const second = ask(new Set(first.map((r) => r.id)));
    expect(second.some((r) => first.some((f) => f.id === r.id))).toBe(false);
    for (const r of [...first, ...second]) {
      expect(r.weightClass).toBe("pluma");
      expect(r.difficulty).toBe("dificil");
    }
  });

  it("rejects unknown difficulties and classes", () => {
    expect(() => generateRival({ seed: 1, weightClass: "ligero", difficulty: "?" })).toThrow();
    expect(() => generateRival({ seed: 1, weightClass: "?", difficulty: "facil" })).toThrow();
  });

  it("can fight a real bout with the sim: same result for the same seed", () => {
    const a = generateRival({ seed: 1, weightClass: "ligero", difficulty: "media" });
    const b = generateRival({ seed: 2, weightClass: "ligero", difficulty: "elite" });
    const run = () =>
      simulateBout({ rounds: 3, seed: 99, fighter1: fighter(a), fighter2: fighter(b) });
    const first = run();
    expect(first.eventLog.length).toBeGreaterThan(10);
    expect(first.winner).toMatch(/fighter1|fighter2|draw/);
    expect(run().eventLog).toEqual(first.eventLog);
  });
});
