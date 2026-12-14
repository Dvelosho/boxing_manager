import { describe, expect, it } from "vitest";
import {
  advanceEconomy,
  clampPopularity,
  economyConfig,
  fightPrize,
  fighterRating,
  initialEconomy,
  popularityChange,
  popularityDecay,
  popularityPrizeMult,
  resolveFightEconomy,
  rivalLevel,
  specialEventBlock,
  type EconomyState,
} from "../src/career.js";
import {
  ensureTrainingFields,
  planCostBreakdown,
  runTrainingPlan,
  sessionCost,
  trainingConfig,
} from "../src/training.js";
import { createFighterProfile } from "../src/unlocks.js";

const FREE = ["saco", "cuerda", "sombra", "descanso"] as const;
const PAID = ["sparring", "pesas", "cardio", "defensivo"] as const;

describe("training costs", () => {
  it("free sessions cost nothing and paid ones are priced in training.json", () => {
    for (const t of FREE) expect(sessionCost({ type: t })).toBe(0);
    for (const t of PAID) {
      expect(sessionCost({ type: t })).toBe(trainingConfig.sessions[t]!.cost);
      expect(sessionCost({ type: t })).toBeGreaterThan(0);
    }
  });

  it("a plan costs the sum of its sessions", () => {
    const days = [
      { sessions: [{ type: "sparring" as const }, { type: "cuerda" as const }] },
      { sessions: [{ type: "pesas" as const }, { type: "cardio" as const }] },
    ];
    expect(planCostBreakdown(days).gross).toBe(
      sessionCost({ type: "sparring" }) +
        sessionCost({ type: "pesas" }) +
        sessionCost({ type: "cardio" }),
    );
  });

  const profile = ensureTrainingFields(
    createFighterProfile({
      age: 27,
      baseStats: { fuerza: 50, agilidad: 50, vitalidad: 50 },
      skills: { jab: 20, cross: 20 },
    }),
  );

  it("runTrainingPlan rejects a plan above the budget and reports the cost", () => {
    const days = [{ sessions: [{ type: "sparring" as const }] }];
    const price = sessionCost({ type: "sparring" });
    const poor = runTrainingPlan(profile, days, { budget: price - 1 });
    expect(poor.ok).toBe(false);
    const ok = runTrainingPlan(profile, days, { budget: price });
    expect(ok.ok && ok.report.cost).toBe(price);
  });

  it("a sponsor discount lowers what the plan costs and what the budget must cover", () => {
    const days = [{ sessions: [{ type: "sparring" as const }, { type: "sparring" as const }] }];
    const price = sessionCost({ type: "sparring" });
    const half = { pct: 0.5, label: "Energética Real" };
    expect(runTrainingPlan(profile, days, { budget: price - 1 }).ok).toBe(false);
    const res = runTrainingPlan(profile, days, { budget: price, discount: half });
    if (!res.ok) throw new Error(res.reason);
    expect(res.report.cost).toBe(price);
    expect(res.report.costBreakdown).toMatchObject({
      gross: price * 2,
      net: price,
      discount: { pct: 0.5, label: "Energética Real", amount: price },
    });
  });

  it("the cost breakdown groups paid sessions and says when it is free", () => {
    const days = [
      { sessions: [{ type: "pesas" as const }, { type: "sparring" as const }] },
      { sessions: [{ type: "sparring" as const }, { type: "saco" as const }] },
    ];
    const b = planCostBreakdown(days);
    expect(b.lines.map((l) => [l.type, l.count])).toEqual([
      ["sparring", 2],
      ["pesas", 1],
    ]);
    expect(b.gross).toBe(
      2 * sessionCost({ type: "sparring" }) + sessionCost({ type: "pesas" }),
    );
    expect(b.net).toBe(b.gross);
    expect(b.discount).toBeNull();
    const full = planCostBreakdown(days, { pct: 1, label: "Apex" });
    expect(full.net).toBe(0);
    expect(full.discount?.amount).toBe(b.gross);
    const free = planCostBreakdown([{ sessions: [{ type: "saco" as const }] }], { pct: 0.5, label: "x" });
    expect(free).toEqual({ lines: [], gross: 0, discount: null, net: 0 });
  });

  it("a boxer without money can always train for free", () => {
    const days = Array.from({ length: 7 }, () => ({
      sessions: [{ type: "cuerda" as const }, { type: "descanso" as const }],
    }));
    const res = runTrainingPlan(profile, days, { budget: 0 });
    expect(res.ok && res.report.cost).toBe(0);
  });
});

describe("prize", () => {
  it("scales with rival level, event type and popularity; loser gets a fraction", () => {
    const base = {
      method: "decision" as const,
      eventType: "ranking" as const,
      popularity: 0,
      rivalRating: 50,
    };
    const win = fightPrize({ ...base, outcome: "win" });
    expect(win.levelId).toBe("amateur");
    expect(win.amount).toBe(
      rivalLevel(50).basePrize * economyConfig.prize.eventTypeMult.ranking!,
    );
    const loss = fightPrize({ ...base, outcome: "loss" });
    expect(loss.amount).toBe(Math.round(win.amount * economyConfig.prize.loserFraction));
    const friendly = fightPrize({ ...base, eventType: "friendly", outcome: "win" });
    expect(friendly.amount).toBeLessThan(win.amount);
    const famous = fightPrize({ ...base, popularity: 60, outcome: "win" });
    expect(famous.amount).toBeGreaterThan(win.amount);
    const ko = fightPrize({ ...base, method: "ko", outcome: "win" });
    expect(ko.amount).toBeGreaterThan(win.amount);
    const stronger = fightPrize({ ...base, rivalRating: 80, outcome: "win" });
    expect(stronger.levelId).toBe("elite");
    expect(stronger.amount).toBeGreaterThan(win.amount);
  });

  it("caps the popularity multiplier", () => {
    expect(popularityPrizeMult(0)).toBe(1);
    expect(popularityPrizeMult(100000)).toBe(economyConfig.prize.popularityMult.max);
  });

  it("special events pay a fixed prize regardless of popularity", () => {
    const common = {
      method: "decision" as const,
      eventType: "friendly" as const,
      specialEventId: "torneo_novatos",
      rivalRating: 90,
    };
    const a = fightPrize({ ...common, outcome: "win", popularity: 0 });
    const b = fightPrize({ ...common, outcome: "win", popularity: 20 });
    expect(a.fixed).toBe(true);
    expect(a.amount).toBe(500);
    expect(b.amount).toBe(500);
    expect(fightPrize({ ...common, outcome: "loss", popularity: 0 }).amount).toBe(150);
  });

  it("special events can be limited by popularity", () => {
    expect(specialEventBlock("torneo_novatos", 5)).toBeNull();
    expect(specialEventBlock("torneo_novatos", 60)).not.toBeNull();
    expect(specialEventBlock("gala_regional", 5)).not.toBeNull();
    expect(specialEventBlock("gala_regional", 40)).toBeNull();
  });

  it("rates fighters from stats, skills and guards (Valor)", () => {
    // Sin guardias: (60*0.45 + 40*0.4) / 0.85 ≈ 50.59
    const r = fighterRating({
      baseStats: { fuerza: 60, agilidad: 60, vitalidad: 60 },
      skills: { jab: 40, cross: 40 },
    });
    expect(r).toBeCloseTo(50.59, 2);

    // Con guardias sube el Valor: (60*0.45 + 40*0.4 + 80*0.15) / 1 = 55
    const withGuards = fighterRating({
      baseStats: { fuerza: 60, agilidad: 60, vitalidad: 60 },
      skills: { jab: 40, cross: 40 },
      learnedGuards: ["alta", "baja"],
      aptitudes: { guard_alta: 80, guard_baja: 80 },
    });
    expect(withGuards).toBe(55);
    expect(withGuards).toBeGreaterThan(r);
  });
});

describe("popularity", () => {
  const base = { method: "decision" as const, popularity: 20, rivalPopularity: 20 };

  it("rises on a win, more with KO and with popular rivals", () => {
    const win = popularityChange({ ...base, outcome: "win" });
    expect(win).toBeGreaterThan(0);
    expect(popularityChange({ ...base, outcome: "win", method: "ko" })).toBeGreaterThan(win);
    expect(popularityChange({ ...base, outcome: "win", rivalPopularity: 60 })).toBeGreaterThan(win);
    expect(popularityChange({ ...base, outcome: "win", rivalPopularity: 0 })).toBeLessThan(win);
  });

  it("falls on a loss, more against unknown rivals, never below minLoss", () => {
    const loss = popularityChange({ ...base, outcome: "loss" });
    expect(loss).toBeLessThan(0);
    expect(popularityChange({ ...base, outcome: "loss", rivalPopularity: 0 })).toBeLessThan(loss);
    expect(
      popularityChange({ ...base, outcome: "loss", rivalPopularity: 100 }),
    ).toBeLessThanOrEqual(-economyConfig.popularity.loss.minLoss);
  });

  it("special events add their bonus", () => {
    const plain = popularityChange({ ...base, outcome: "loss" });
    expect(popularityChange({ ...base, outcome: "loss", eventBonus: 4 })).toBe(plain + 4);
  });

  it("clamps to the configured range", () => {
    expect(clampPopularity(-5)).toBe(economyConfig.popularity.min);
    expect(clampPopularity(5000)).toBe(economyConfig.popularity.max);
  });

  it("decays slowly only after the grace period", () => {
    const { graceDays, perDay } = economyConfig.popularity.decay;
    expect(popularityDecay(0, graceDays)).toBe(0);
    expect(popularityDecay(0, graceDays + 5)).toBe(5 * perDay);
    expect(popularityDecay(graceDays + 3, 4)).toBe(4 * perDay);
  });
});

describe("advanceEconomy", () => {
  const start: EconomyState = {
    ...initialEconomy("2026-01-01"),
    popularity: 50,
  };

  it("is split-invariant", () => {
    const whole = advanceEconomy(start, "2026-01-01", "2026-02-01");
    const half = advanceEconomy(start, "2026-01-01", "2026-01-15");
    const split = advanceEconomy(half, "2026-01-15", "2026-02-01");
    expect(split.popularity).toBeCloseTo(whole.popularity, 6);
    expect(whole.popularity).toBeLessThan(50);
  });

  it("does not decay within the grace period", () => {
    const s = advanceEconomy(start, "2026-01-01", "2026-01-08");
    expect(s.popularity).toBe(50);
  });

  it("is a no-op without days", () => {
    expect(advanceEconomy(start, "2026-01-01", "2026-01-01")).toBe(start);
  });

});

describe("resolveFightEconomy", () => {
  const fight = {
    date: "2026-03-01",
    method: "decision" as const,
    eventType: "ranking" as const,
    rivalPopularity: 22,
    rivalRating: 50,
  };

  it("adds the sponsor pay the fight earned to the income", () => {
    const s0 = initialEconomy("2026-02-01");
    const payouts = [
      { contractId: "c1", brandName: "A", paid: true, amount: 120, unmet: [] },
      { contractId: "c2", brandName: "B", paid: false, amount: 0, unmet: ["Ganar por KO"] },
    ];
    const { report } = resolveFightEconomy(s0, {
      ...fight,
      outcome: "win",
      sponsorPayouts: payouts,
    });
    expect(report.sponsorTotal).toBe(120);
    expect(report.sponsorPayouts).toEqual(payouts);
    expect(report.totalIncome).toBe(report.prize.amount + 120);
  });

  it("reports the income, updates popularity and last fight date", () => {
    const s0 = initialEconomy("2026-02-01");
    const { state, report } = resolveFightEconomy(s0, { ...fight, outcome: "win" });
    expect(report.prize.amount).toBeGreaterThan(0);
    expect(report.totalIncome).toBe(report.prize.amount + report.sponsorTotal);
    expect(state).not.toHaveProperty("money");
    expect(state.popularity).toBeGreaterThan(s0.popularity);
    expect(state.lastFightDate).toBe("2026-03-01");
  });

  it("the loser still earns a fraction and popularity cannot go below zero", () => {
    const s0 = { ...initialEconomy("2026-02-01"), popularity: 0 };
    const { state, report } = resolveFightEconomy(s0, { ...fight, outcome: "loss" });
    expect(report.prize.amount).toBeGreaterThan(0);
    expect(state.popularity).toBe(0);
  });

  it("is deterministic", () => {
    const s0 = initialEconomy("2026-02-01");
    const a = resolveFightEconomy(s0, { ...fight, outcome: "win", method: "ko" });
    const b = resolveFightEconomy(s0, { ...fight, outcome: "win", method: "ko" });
    expect(a).toEqual(b);
  });

  it("special events add their popularity bonus", () => {
    const s0 = initialEconomy("2026-02-01");
    const plain = resolveFightEconomy(s0, { ...fight, outcome: "win" });
    const special = resolveFightEconomy(s0, {
      ...fight,
      outcome: "win",
      eventType: "friendly",
      specialEventId: "torneo_novatos",
    });
    expect(special.report.prize.amount).toBe(500);
    expect(special.report.popularityDelta).toBeGreaterThan(plain.report.popularityDelta);
  });
});
