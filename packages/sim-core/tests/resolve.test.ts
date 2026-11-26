import { describe, expect, it } from "vitest";
import { getStyleActionMods } from "../src/catalog.js";
import type { RNG } from "../src/rng.js";
import { resolveHit } from "../src/resolve.js";
import { initFighterState } from "../src/stats.js";
import type { Action, FighterState } from "../src/types.js";

const BASE = { fuerza: 60, agilidad: 50, vitalidad: 50 } as const;

const GANCHO: Action = {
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

/** Deterministic RNG that yields a fixed sequence (no Math.random). */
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

function alwaysHit(): RNG {
  return seqRng([0]); // 0 < any p ≥ 0.10
}

function cloneFighter(f: FighterState): FighterState {
  return {
    ...f,
    stats: { ...f.stats },
    primaries: f.primaries ? { ...f.primaries } : undefined,
  };
}

describe("resolveHit", () => {
  it("Fajador with gancho → styles.json actionMods.damage vs plain punch", () => {
    const defenderA = initFighterState(BASE, "", "orthodox", "media", "def-a");
    const defenderB = cloneFighter(defenderA);
    defenderB.id = "def-b";

    const plain = initFighterState(BASE, "", "orthodox", "media", "atk-plain");
    // Match Fajador secondary daño so only actionMods.damage differs
    const fajador = initFighterState(BASE, "fajador", "orthodox", "media", "atk-faj");
    plain.stats = { ...fajador.stats };
    const ganchoMod = getStyleActionMods("fajador", "gancho").damage ?? 0;

    const rPlain = resolveHit(plain, defenderA, GANCHO, alwaysHit());
    const rFaj = resolveHit(fajador, defenderB, GANCHO, alwaysHit());

    expect(rPlain.hit).toBe(true);
    expect(rFaj.hit).toBe(true);
    expect(rFaj.damage).toBeCloseTo(rPlain.damage * (1 + ganchoMod), 5);
  });

  it("equilibrium damage drains the pool to 0 without a stagger/knockdown side path", () => {
    const attacker = initFighterState(BASE, "fajador", "orthodox", "media", "atk");
    const defender = initFighterState(BASE, "", "orthodox", "media", "def");
    defender.equilibrium = 5;
    defender.equilibriumMax = 5;

    const heavy: Action = {
      ...GANCHO,
      equilibriumDamage: 100,
      baseDamage: 1,
      kFue: 0,
    };

    const result = resolveHit(attacker, defender, heavy, alwaysHit());

    expect(result.hit).toBe(true);
    expect(result.equilibriumDamage).toBeGreaterThan(0);
    expect(defender.equilibrium).toBe(0);
    expect(result.events.some((e) => e.type === "STAGGER")).toBe(false);
    expect(result.events.some((e) => e.type === "KNOCKDOWN")).toBe(false);
    expect(defender.staggerTicks).toBe(0);
    expect(defender.cannotAttack).toBe(false);
    expect(defender.knockdownsThisRound).toBe(0);
  });
});
