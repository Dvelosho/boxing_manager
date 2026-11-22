import { describe, expect, it } from "vitest";
import type { RNG } from "../src/rng.js";
import { resolveCounter, resolveHit } from "../src/resolve.js";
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
  it("Fajador with gancho → +20% damage vs same punch without style actionMods", () => {
    const defenderA = initFighterState(BASE, "", "orthodox", "media", "def-a");
    const defenderB = cloneFighter(defenderA);
    defenderB.id = "def-b";

    const plain = initFighterState(BASE, "", "orthodox", "media", "atk-plain");
    // Match Fajador secondary daño so only actionMods.damage differs
    const fajador = initFighterState(BASE, "fajador", "orthodox", "media", "atk-faj");
    plain.stats = { ...fajador.stats };

    const rPlain = resolveHit(plain, defenderA, GANCHO, alwaysHit());
    const rFaj = resolveHit(fajador, defenderB, GANCHO, alwaysHit());

    expect(rPlain.hit).toBe(true);
    expect(rFaj.hit).toBe(true);
    expect(rFaj.damage).toBeCloseTo(rPlain.damage * 1.2, 5);
  });

  it("Contragolpeador counter → ×1.35 × 1.25 damage vs plain hit", () => {
    const striker = initFighterState(
      BASE,
      "contragolpeador",
      "orthodox",
      "media",
      "striker",
    );
    const target = initFighterState(BASE, "", "orthodox", "media", "target");
    // Zero defense so mitigation stays 0 (counter also halves mitigation)
    target.stats.defensa = 0;

    const plainTarget = cloneFighter(target);
    const plain = resolveHit(
      cloneFighter(striker),
      plainTarget,
      GANCHO,
      alwaysHit(),
    );

    // Original attacker in recovery; Contragolpeador fires the counter
    const originalAttacker = cloneFighter(target);
    originalAttacker.id = "original-atk";
    originalAttacker.inRecovery = true;
    const counterFighter = cloneFighter(striker);
    counterFighter.canCounter = true;

    const counter = resolveCounter(
      originalAttacker,
      counterFighter,
      GANCHO,
      alwaysHit(),
    );

    expect(counter).not.toBeNull();
    expect(counter!.hit).toBe(true);
    expect(counter!.events.some((e) => e.type === "COUNTER_HIT")).toBe(true);
    // isCounter ×1.35 and Contragolpeador counterDamageBonus +25% → ×1.25
    expect(counter!.damage).toBeCloseTo(plain.damage * 1.35 * 1.25, 5);
  });

  it("equilibrium damage reduces pool; at 0 emits STAGGER and resets to 50%", () => {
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

    // alwaysHit uses [0] — also forces knockdown roll to succeed after stagger
    const result = resolveHit(attacker, defender, heavy, alwaysHit());

    expect(result.hit).toBe(true);
    expect(result.equilibriumDamage).toBeGreaterThan(0);
    expect(result.events.some((e) => e.type === "STAGGER")).toBe(true);
    // checkKnockdown resets equilibrium to 50% of max after depleting it
    expect(defender.equilibrium).toBeCloseTo(defender.equilibriumMax * 0.5);
    expect(defender.staggerTicks).toBe(18);
    expect(defender.cannotAttack).toBe(true);
  });
});
