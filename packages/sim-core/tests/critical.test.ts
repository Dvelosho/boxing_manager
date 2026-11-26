import { describe, expect, it } from "vitest";
import { checkCut, checkKO } from "../src/critical.js";
import type { RNG } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";

const BASE = { fuerza: 50, agilidad: 50, vitalidad: 50 } as const;

function seqRng(values: number[]): RNG {
  let i = 0;
  let state = 1;
  return {
    get seed() {
      return state;
    },
    next() {
      const v = values[i] ?? 0;
      i += 1;
      state = (state + 1) >>> 0;
      return v;
    },
    fork() {
      return seqRng(values.slice(i));
    },
  };
}

describe("checkKO", () => {
  it("HP <= 0 → KO", () => {
    const fighter = initFighterState(BASE, "", "orthodox", "media", "f1");
    fighter.hp = 0;

    const result = checkKO(fighter);

    expect(result.ko).toBe(true);
    expect(result.tko).toBe(false);
    expect(result.events.some((e) => e.type === "KO")).toBe(true);
  });

  it("3 knockdowns in round → TKO", () => {
    const fighter = initFighterState(BASE, "", "orthodox", "media", "f2");
    fighter.hp = 50;
    fighter.knockdownsThisRound = 3;

    const result = checkKO(fighter);

    expect(result.tko).toBe(true);
    expect(result.ko).toBe(false);
    expect(result.events.some((e) => e.type === "TKO")).toBe(true);
  });
});

describe("checkCut", () => {
  it("corte aplica sangrado", () => {
    const fighter = initFighterState(BASE, "", "orthodox", "media", "f3");
    // damage > 25 and roll 0 < 0.15 → cut
    const result = checkCut(fighter, 30, seqRng([0]));

    expect(result.cut).toBe(true);
    expect(result.bleed).toBe(0.5);
    expect(fighter.bleedPerTick).toBe(0.5);
    expect(fighter.visual).toBe("cut");
    expect(result.events.some((e) => e.type === "CUT")).toBe(true);
  });

  it("no cut when damage is low or roll misses", () => {
    const a = initFighterState(BASE, "", "orthodox", "media", "f4");
    expect(checkCut(a, 10, seqRng([0])).cut).toBe(false);

    const b = initFighterState(BASE, "", "orthodox", "media", "f5");
    expect(checkCut(b, 30, seqRng([0.99])).cut).toBe(false);
  });
});
