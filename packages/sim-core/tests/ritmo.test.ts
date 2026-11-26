import { describe, expect, it } from "vitest";
import { simulateMatch, simulateRest, type MatchRoundPlans } from "../src/match.js";
import type { RNG } from "../src/rng.js";
import { resolveHit } from "../src/resolve.js";
import {
  applyRitmoDelta,
  registerRitmoReceived,
  registerRitmoSuccess,
  resetRitmo,
  ritmoCombosConfig,
  ritmoMax,
  ritmoSuccessGain,
  spendRitmo,
} from "../src/ritmo.js";
import { initFighterState } from "../src/stats.js";
import type { Action, FighterState, MatchConfig, RoundPlan } from "../src/types.js";

const BASE = { fuerza: 55, agilidad: 55, vitalidad: 55 } as const;
const { gains, losses } = ritmoCombosConfig.ritmo;

function fighter(id = "f"): FighterState {
  return initFighterState(BASE, "", "orthodox", "media", id);
}

function fixedRng(value: number): RNG {
  return {
    get seed() {
      return 1;
    },
    next: () => value,
    fork() {
      return fixedRng(value);
    },
  };
}

const JAB: Action = {
  id: "jab",
  type: "offensive",
  cost: 4,
  ticks: 8,
  skill: 50,
  kFue: 0.2,
  baseDamage: 6,
  accuracy: 0.7,
  equilibriumDamage: 2,
  recoveryTicks: 2,
  category: "light",
  target: "opponent",
  punchTarget: "head",
};

describe("ritmo constants", () => {
  it("all quantities come from data/ritmoCombos.json", () => {
    expect(ritmoMax()).toBe(ritmoCombosConfig.ritmo.max);
    expect(gains.hitLanded).toBe(1);
    expect(gains.evaded).toBe(1);
    expect(gains.guardHit).toBe(2);
    expect(gains.streakGainCap).toBe(3);
    expect(losses.receivedHead).toBe(-3);
    expect(losses.receivedBody).toBe(-2);
    expect(losses.receivedGuard).toBe(-1);
  });
});

describe("ritmo gains and streak", () => {
  it("streak of hits gives +1, +2, +3, then stays at the +3 cap", () => {
    expect([1, 2, 3, 4, 5].map((n) => ritmoSuccessGain("hitLanded", n))).toEqual([
      1, 2, 3, 3, 3,
    ]);
    const f = fighter();
    const deltas = [0, 1, 2, 3].map(() => registerRitmoSuccess(f, "hitLanded"));
    expect(deltas).toEqual([1, 2, 3, 3]);
    expect(f.ritmo).toBe(9);
    expect(f.ritmoStreak).toBe(4);
  });

  it("an evaded punch gives +1 and counts for the streak", () => {
    const f = fighter();
    expect(registerRitmoSuccess(f, "evaded")).toBe(1);
    expect(registerRitmoSuccess(f, "hitLanded")).toBe(2);
    expect(registerRitmoSuccess(f, "evaded")).toBe(3);
  });

  it("hitting the rival's guard gives +2 and counts as a streak success", () => {
    const f = fighter();
    expect(registerRitmoSuccess(f, "guardHit")).toBe(2);
    expect(f.ritmoStreak).toBe(1);
    // 2nd in a row: same +2 as the streak; 3rd: +3
    expect(registerRitmoSuccess(f, "hitLanded")).toBe(2);
    expect(registerRitmoSuccess(f, "guardHit")).toBe(3);
    expect(f.ritmo).toBe(7);
  });

  it("the streak bonus never exceeds streakGainCap", () => {
    for (let n = 1; n <= 20; n++) {
      expect(ritmoSuccessGain("hitLanded", n)).toBeLessThanOrEqual(gains.streakGainCap);
      expect(ritmoSuccessGain("guardHit", n)).toBeLessThanOrEqual(gains.streakGainCap);
    }
  });

  it("ritmo is capped at max", () => {
    const f = fighter();
    for (let i = 0; i < 10; i++) registerRitmoSuccess(f, "hitLanded");
    expect(f.ritmo).toBe(ritmoMax());
    expect(applyRitmoDelta(f, 5)).toBe(0);
  });
});

describe("ritmo losses", () => {
  it("receiving: face -3, body -2, guard -1, and the streak resets", () => {
    const f = fighter();
    f.ritmo = 10;
    f.ritmoStreak = 3;
    expect(registerRitmoReceived(f, "head")).toBe(-3);
    expect(f.ritmoStreak).toBe(0);
    expect(registerRitmoReceived(f, "body")).toBe(-2);
    expect(registerRitmoReceived(f, "guard")).toBe(-1);
    expect(f.ritmo).toBe(4);
    // after a hit received, the next success starts again at +1
    expect(registerRitmoSuccess(f, "hitLanded")).toBe(1);
  });

  it("ritmo never goes below 0", () => {
    const f = fighter();
    f.ritmo = 2;
    expect(registerRitmoReceived(f, "head")).toBe(-2);
    expect(f.ritmo).toBe(0);
    registerRitmoReceived(f, "body");
    expect(f.ritmo).toBe(0);
  });

  it("spendRitmo only spends when enough ritmo is banked", () => {
    const f = fighter();
    f.ritmo = 4;
    expect(spendRitmo(f, 5)).toBe(false);
    expect(f.ritmo).toBe(4);
    expect(spendRitmo(f, 4)).toBe(true);
    expect(f.ritmo).toBe(0);
  });

  it("resetRitmo zeroes ritmo, streak and the last evade", () => {
    const f = fighter();
    f.lastEvadeTick = 50;
    f.ritmo = 7;
    f.ritmoStreak = 2;
    resetRitmo(f);
    expect(f.ritmo).toBe(0);
    expect(f.ritmoStreak).toBe(0);
    expect(f.lastEvadeTick).toBe(-1);
  });
});

describe("ritmo from resolveHit", () => {
  it("landed head punch: attacker +1, defender -3", () => {
    const a = fighter("a");
    const d = fighter("d");
    d.ritmo = 5;
    const r = resolveHit(a, d, JAB, fixedRng(0));
    expect(r.hit).toBe(true);
    expect(a.ritmo).toBe(1);
    expect(d.ritmo).toBe(2);
    expect(r.events[0]?.data.ritmo).toEqual({ a: 1, d: 2 });
  });

  it("landed body punch: defender -2", () => {
    const a = fighter("a");
    const d = fighter("d");
    d.ritmo = 5;
    resolveHit(a, d, { ...JAB, id: "jab_body", punchTarget: "body" }, fixedRng(0));
    expect(d.ritmo).toBe(3);
  });

  it("punch into an active guard: attacker +2, defender -1", () => {
    const a = fighter("a");
    const d = fighter("d");
    d.ritmo = 5;
    d.guarding = true;
    const r = resolveHit(a, d, JAB, fixedRng(0));
    expect(r.events[0]?.type).toBe("punch_blocked");
    expect(a.ritmo).toBe(2);
    expect(d.ritmo).toBe(4);
  });

  it("evaded punch: defender +1; plain miss changes nothing", () => {
    const a = fighter("a");
    const d = fighter("d");
    d.evasion = 0.2;
    const evaded = resolveHit(a, d, JAB, fixedRng(0.99), { tick: 77 });
    expect(evaded.evaded).toBe(true);
    expect(d.lastEvadeTick).toBe(77);
    expect(d.ritmo).toBe(1);
    expect(a.ritmo).toBe(0);

    const a2 = fighter("a2");
    const d2 = fighter("d2");
    a2.ritmo = 3;
    a2.ritmoStreak = 2;
    const missed = resolveHit(a2, d2, JAB, fixedRng(0.99));
    expect(missed.hit).toBe(false);
    expect(missed.evaded).toBe(false);
    expect(a2.ritmo).toBe(3);
    expect(a2.ritmoStreak).toBe(2);
    expect(d2.ritmo).toBe(0);
  });
});

describe("ritmo over a fight", () => {
  const cfg: MatchConfig = {
    rounds: 3,
    ticksPerRound: 300,
    tickDurationMs: 100,
    seed: 7,
    restTicksBetweenRounds: 150,
  };
  const p: RoundPlan = {
    postura: "orthodox",
    guardia: "media",
    slot1: "jab",
    slot2: "directo",
    slot3: "gancho",
    slot4: null,
    slot5: null,
    slot6: null,
    slot7: null,
  };
  const plans: MatchRoundPlans[] = [1, 2, 3].map(() => ({ plan1: p, plan2: p }));

  it("stays within [0, max] and restarts from 0 every round", () => {
    const r = simulateMatch(cfg, plans, 7, { style1: "estilista", style2: "fajador" });
    let firstAfterRoundStart = false;
    for (const e of r.eventLog) {
      if (e.type === "round_start") {
        expect(e.data.ritmoMax).toBe(ritmoMax());
        firstAfterRoundStart = true;
        continue;
      }
      const snap = e.data.ritmo as Record<string, number> | undefined;
      if (!snap) continue;
      for (const v of Object.values(snap)) {
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(ritmoMax());
      }
      if (firstAfterRoundStart && e.type.startsWith("punch_")) {
        // first punch of a round: at most one success (+2 guard) from 0
        for (const v of Object.values(snap)) expect(v).toBeLessThanOrEqual(2);
        firstAfterRoundStart = false;
      }
    }
  });

  it("simulateRest resets ritmo", () => {
    const a = fighter("a");
    const b = fighter("b");
    a.ritmo = 9;
    b.ritmoStreak = 3;
    const rest = simulateRest(a, b, cfg);
    expect(rest.fighter1.ritmo).toBe(0);
    expect(rest.fighter2.ritmoStreak).toBe(0);
  });
});
