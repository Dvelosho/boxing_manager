import { describe, expect, it } from "vitest";
import { DecisionEngine, type CombatContext } from "../src/ai.js";
import { createRng } from "../src/rng.js";
import { initFighterState } from "../src/stats.js";
import type { RoundPlan } from "../src/types.js";

const BASE = { fuerza: 60, agilidad: 55, vitalidad: 55 } as const;

/** Distance each style fights at once it has reached its preferred range. */
const PREFERRED_DISTANCE = {
  estilista: "long",
  fajador: "close",
  contragolpeador: "mid",
} as const;

function plan(
  slot1: string | null,
  slot2: string | null,
  slot3: string | null,
): RoundPlan {
  return {
    postura: "orthodox",
    guardia: "media",
    slot1,
    slot2,
    slot3,
  };
}

function ctx(
  fighterId: string,
  overrides: Partial<CombatContext> = {},
): CombatContext {
  const opponent = initFighterState(BASE, "", "orthodox", "media", "opp");
  return {
    opponent,
    tick: 10,
    ticksPerRound: 300,
    rivalInClinch: false,
    distance: "mid",
    ...overrides,
  };
}

describe("DecisionEngine slot percents", () => {
  it("favors the slot with 100% offense weight", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    const engine = new DecisionEngine(
      fighter,
      {
        ...plan("jab", "directo", "gancho"),
        pct1: 100,
        pct2: 0,
        pct3: 0,
        pct4: 0,
        pct5: 50,
        pct6: 50,
        tactica: "ofensiva",
      },
      createRng(1),
    );

    const action = engine.chooseAction(ctx("a"));
    expect(action.id).toBe("jab");
  });

  it("falls through to cheaper slot when heavy move is not affordable", () => {
    const fighter = initFighterState(BASE, "estilista", "orthodox", "media", "a");
    // calculateEnergyCost applies skill+vit multipliers, so raw
    // uppercut catalog cost 15 becomes ~9.75. Keep energy ≥ 30% of max (no
    // recovery adaptation) but below that effective uppercut cost.
    fighter.energyMax = 30;
    fighter.energy = 9;
    const engine = new DecisionEngine(
      fighter,
      {
        ...plan("uppercut", "jab", "gancho"),
        pct1: 100,
        pct2: 0,
        pct3: 0,
        pct4: 0,
        pct5: 50,
        pct6: 50,
        tactica: "ofensiva",
      },
      createRng(2),
    );
    expect(engine.chooseAction(ctx("a")).id).toBe("jab");
  });

  it("falls through when rival is in clinch (offensive slots skipped)", () => {
    const fighter = initFighterState(BASE, "fajador", "orthodox", "media", "a");
    const engine = new DecisionEngine(
      fighter,
      {
        ...plan("jab", "directo", "guardia"),
        pct1: 0,
        pct2: 0,
        pct3: 100,
        pct4: 0,
        pct5: 50,
        pct6: 50,
        tactica: "defensiva",
      },
      createRng(3),
    );
    expect(
      engine.chooseAction(ctx("a", { rivalInClinch: true })).id,
    ).toBe("guardia");
  });
});

describe("DecisionEngine energy adaptation", () => {
  it("ignores offensive slots when energy < 30%", () => {
    const fighter = initFighterState(BASE, "fajador", "orthodox", "media", "a");
    fighter.energy = fighter.energyMax * 0.2;
    const engine = new DecisionEngine(
      fighter,
      plan("gancho", "uppercut", "directo"),
      createRng(42),
    );

    const picks = new Set<string>();
    for (let i = 0; i < 40; i++) {
      picks.add(engine.chooseAction(ctx("a")).id);
    }
    for (const id of picks) {
      expect(["respiro", "clinch", "juegoPies"]).toContain(id);
    }
  });
});

describe("DecisionEngine style profiles", () => {
  it("1000 sims → distinguishable punch profile by style", () => {
    const adaptive = plan("adaptativo", "adaptativo", "adaptativo");
    const styles = ["estilista", "fajador", "contragolpeador"] as const;
    const profiles: Record<string, Record<string, number>> = {};

    for (const style of styles) {
      const counts: Record<string, number> = {};
      const fighter = initFighterState(BASE, style, "orthodox", "media", style);
      // Keep energy healthy so recovery rules don't dominate
      fighter.energy = fighter.energyMax;
      fighter.hp = fighter.hpMax;
      const engine = new DecisionEngine(fighter, adaptive, createRng(100 + styles.indexOf(style)));

      for (let i = 0; i < 1000; i++) {
        // Mid-round, opponent not recovering → contragolpeador leans defensive
        const action = engine.chooseAction(
          ctx(style, {
            tick: 100,
            distance: PREFERRED_DISTANCE[style],
            opponent: {
              ...initFighterState(BASE, "", "orthodox", "media", "opp"),
              inRecovery: style === "contragolpeador" ? false : false,
            },
          }),
        );
        counts[action.id] = (counts[action.id] ?? 0) + 1;
      }
      profiles[style] = counts;
    }

    const est = profiles.estilista!;
    const faj = profiles.fajador!;
    const con = profiles.contragolpeador!;

    const jabDirecto = (p: Record<string, number>) =>
      (p.jab ?? 0) + (p.directo ?? 0);
    const heavy = (p: Record<string, number>) =>
      (p.gancho ?? 0) + (p.uppercut ?? 0);
    const evadeGuard = (p: Record<string, number>) =>
      (p.esquiva ?? 0) + (p.guardia ?? 0);

    // Estilista leans jab/directo more than fajador heavies
    expect(jabDirecto(est)).toBeGreaterThan(heavy(est));
    // Fajador leans hooks/uppercuts/clinch/guard more than jab/directo
    expect(heavy(faj) + (faj.clinch ?? 0) + (faj.guardia ?? 0)).toBeGreaterThan(
      jabDirecto(faj),
    );
    // Contragolpeador (opponent not in recovery) leans esquiva/guardia
    expect(evadeGuard(con)).toBeGreaterThan(heavy(con));

    // Profiles are not identical
    expect(est).not.toEqual(faj);
    expect(faj).not.toEqual(con);
    expect(est).not.toEqual(con);
  });
});
