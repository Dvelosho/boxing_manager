import { describe, expect, it } from "vitest";
import { bonusesConfig, resolveSessionBonus } from "../src/bonuses.js";
import {
  advanceGym,
  boxerPopularityCap,
  gymConfig,
  initialGymState,
  maxGymLevel,
  normalizeGymState,
  projectWeek,
  type GymState,
  type LegacyGymState,
  type RosterEntry,
} from "../src/gym.js";
import {
  facilityBlock,
  facilityLevel,
  fireTrainer,
  hireBlock,
  hireTrainer,
  replaceableTrainer,
  replaceTrainer,
  trainerEntries,
  trainingBonusSources,
  upgradeFacility,
} from "../src/gymStaff.js";
import {
  accruedWage,
  facilitiesConfig,
  facilitiesUpkeep,
  getFacility,
  getTrainer,
  listFacilities,
  listTrainers,
  pressEffect,
  startingFacilityLevels,
  trainerSlots,
  trainersConfig,
} from "../src/staff.js";
import { SESSION_TYPE_IDS, addDays } from "../src/training.js";

const D0 = "2026-03-02";
const closeDay = addDays(D0, gymConfig.week.days);

function gym(over: Partial<GymState> = {}): GymState {
  return { ...initialGymState(D0, 100_000), popularity: 100, ...over };
}

function level(n: number, over: Partial<GymState> = {}): GymState {
  return gym({ level: n, ...over });
}

function hire(state: GymState, id: string, date = D0): GymState {
  const res = hireTrainer(state, id, date);
  if (!res.ok) throw new Error(res.reason);
  return res.state;
}

function upgrade(state: GymState, id: string, date = D0): GymState {
  const res = upgradeFacility(state, id, date);
  if (!res.ok) throw new Error(res.reason);
  return res.state;
}

const SPECIALTIES = Object.keys(trainersConfig.specialties);
const general = (tier: number) => `general_${tier}`;
const specific = (specialty: string, tier = 1) => `${specialty}_${tier}`;

describe("catalog data", () => {
  it("has unique ids, valid sessions and tiers that grow in price, bonus and requirement", () => {
    expect(new Set(listTrainers().map((t) => t.id)).size).toBe(listTrainers().length);
    const groups = new Map<string, typeof trainersConfig.trainers>();
    for (const t of listTrainers()) {
      const key = t.kind === "general" ? "general" : t.specialty!;
      groups.set(key, [...(groups.get(key) ?? []), t]);
      for (const rule of t.rules) {
        for (const s of rule.sessions ?? []) expect(SESSION_TYPE_IDS).toContain(s);
      }
    }
    for (const list of groups.values()) {
      const sorted = [...list].sort((a, b) => a.tier - b.tier);
      for (let i = 1; i < sorted.length; i++) {
        expect(sorted[i]!.weeklyWage).toBeGreaterThan(sorted[i - 1]!.weeklyWage);
        expect(sorted[i]!.minGymPopularity).toBeGreaterThan(sorted[i - 1]!.minGymPopularity);
        expect(sorted[i]!.rules[0]!.gain).toBeGreaterThan(sorted[i - 1]!.rules[0]!.gain);
      }
    }
    for (const f of listFacilities()) {
      for (const l of f.levels) {
        for (const rule of l.rules) {
          for (const s of rule.sessions ?? []) expect(SESSION_TYPE_IDS).toContain(s);
        }
      }
    }
  });

  it("keeps the general bonus small and below any specific one at the same tier", () => {
    for (const g of listTrainers().filter((t) => t.kind === "general")) {
      const spec = getTrainer(specific(SPECIALTIES[0]!, g.tier))!;
      expect(g.rules[0]!.gain).toBeLessThan(spec.rules[0]!.gain);
      expect(g.rules[0]!.gain).toBeLessThan(bonusesConfig.caps.gain / 2);
    }
  });

  it("trata kinesiología como área comprable con mantención y obras", () => {
    const kine = getFacility("kinesiologia")!;
    expect(kine.category).toBe("area");
    expect(kine.unlocksHiring).toBe("kinesiologo");
    expect(kine.buildWeeksPerLevel).toBe(1);
    expect(kine.levels[0]!.upkeep).toBeGreaterThan(0);
    const bought = upgrade(level(maxGymLevel()), "kinesiologia");
    expect(bought.facilities.kinesiologia).toBeUndefined();
    expect(bought.construction.some((j) => j.kind === "facility" && j.facilityId === "kinesiologia")).toBe(
      true,
    );
    expect(trainingBonusSources(bought)).toEqual([]);
  });

  it("starts with sacos, ring and cuerdas at level 1 and no bonus", () => {
    const s = initialGymState(D0);
    expect(s.facilities).toEqual(startingFacilityLevels());
    expect(Object.keys(s.facilities).sort()).toEqual(["cuerdas", "ring_pequeno", "sacos"]);
    expect(s.trainers).toEqual([]);
    expect(trainingBonusSources(s)).toEqual([]);
    expect(facilitiesUpkeep(s.facilities)).toBe(0);
  });
});

describe("trainer slots by gym level", () => {
  it("level 1: one general; level 2: general + 1 specific; then +1 specific per level", () => {
    expect(trainerSlots(1)).toEqual({ general: 1, specific: 0 });
    expect(trainerSlots(2)).toEqual({ general: 1, specific: 1 });
    for (let l = 2; l <= maxGymLevel(); l++) {
      expect(trainerSlots(l)).toEqual({ general: 1, specific: l - 1 });
    }
  });

  it("level 1 admits a general but no specific trainer", () => {
    let s = level(1);
    expect(hireBlock(s, specific("golpeo"))).toEqual({
      kind: "cupo-entrenador",
      trainer: "specific",
    });
    s = hire(s, general(1));
    expect(hireBlock(s, general(2))).toEqual({ kind: "cupo-entrenador", trainer: "general" });
  });

  it("every level fills exactly its specific slots, then blocks", () => {
    for (let l = 2; l <= maxGymLevel(); l++) {
      let s = level(l);
      s = hire(s, general(1));
      const slots = trainerSlots(l).specific;
      SPECIALTIES.slice(0, slots).forEach((sp) => {
        s = hire(s, specific(sp));
      });
      expect(s.trainers).toHaveLength(1 + slots);
      const next = SPECIALTIES[slots];
      if (next) {
        expect(hireBlock(s, specific(next))).toEqual({
          kind: "cupo-entrenador",
          trainer: "specific",
        });
      }
    }
  });

  it("allows one specific trainer per specialty", () => {
    const s = hire(level(3), specific("golpeo", 1));
    expect(hireBlock(s, specific("golpeo", 2))).toEqual({ kind: "especialidad" });
    expect(hireBlock(s, specific("defensa", 1))).toBeNull();
  });
});

describe("hiring by gym popularity", () => {
  it("locks better trainers until the gym is popular enough", () => {
    const top = getTrainer(general(3))!;
    const low = level(1, { popularity: top.minGymPopularity - 1 });
    expect(hireBlock(low, top.id)).toMatchObject({
      kind: "popularidad",
      needed: top.minGymPopularity,
    });
    expect(hireBlock({ ...low, popularity: top.minGymPopularity }, top.id)).toBeNull();
  });

  it("unlocks more trainers as popularity grows", () => {
    const available = (pop: number) =>
      trainerEntries(level(5, { popularity: pop })).filter((e) => e.status !== "locked").length;
    const counts = [0, 15, 35, 100].map(available);
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]!).toBeGreaterThanOrEqual(counts[i - 1]!);
    }
    expect(counts[0]!).toBeLessThan(counts[counts.length - 1]!);
  });

  it("lists hired, available and locked trainers", () => {
    const s = hire(level(2, { popularity: 20 }), general(1));
    const byId = Object.fromEntries(trainerEntries(s).map((e) => [e.def.id, e.status]));
    expect(byId[general(1)]).toBe("hired");
    expect(byId[general(2)]).toBe("available");
    expect(byId[general(3)]).toBe("locked");
  });

  it("is blocked while debt penalties are active", () => {
    const debt = level(2, { debtWeeks: gymConfig.debt.graceWeeks + 1 });
    expect(hireBlock(debt, general(1))).toEqual({ kind: "deuda" });
  });

  it("does not drop a hired trainer when the popularity later falls", () => {
    const s = hire(level(1, { popularity: 50 }), general(3));
    expect(trainerEntries({ ...s, popularity: 0 }).find((e) => e.def.id === general(3))!.status)
      .toBe("hired");
  });
});

describe("wages, firing and replacing", () => {
  it("charges the weekly wage at the close, integrated with upkeep and salaries", () => {
    const s = hire(level(2, { popularity: 50 }), general(2));
    const wage = getTrainer(general(2))!.weeklyWage;
    const proj = projectWeek(s);
    expect(proj.trainerWages).toBe(wage);
    expect(proj.total).toBe(proj.upkeep + proj.facilityUpkeep + proj.wages + wage);
    const res = advanceGym(s, closeDay, []);
    const line = res.reports[0]!.lines.find((l) => l.label.includes(getTrainer(general(2))!.name));
    expect(line).toMatchObject({ kind: "sueldo", amount: -wage });
    expect(res.state.cash).toBe(s.cash - proj.total);
    expect(res.state.trainers[0]!.paidUntil).toBe(closeDay);
  });

  it("pays only the days worked when hired mid-week", () => {
    const hiredOn = addDays(D0, 4);
    const s = hire(level(1, { popularity: 50 }), general(1), hiredOn);
    const wage = getTrainer(general(1))!.weeklyWage;
    const days = gymConfig.week.days - 4;
    expect(projectWeek(s).trainerWages).toBe(Math.round((wage * days) / gymConfig.week.days));
    expect(advanceGym(s, closeDay, []).reports[0]!.expenses).toBe(
      projectWeek(s).total,
    );
  });

  it("charges the days worked when firing, so nobody works for free", () => {
    const s = hire(level(1), general(1));
    const date = addDays(D0, 3);
    const res = fireTrainer(s, general(1), date);
    if (!res.ok) throw new Error(res.reason);
    const owed = accruedWage({ id: general(1), paidUntil: D0 }, date, gymConfig.week.days);
    expect(owed).toBeGreaterThan(0);
    expect(res.state.trainers).toEqual([]);
    expect(res.state.owedWages).toEqual([
      { trainerId: general(1), boxerName: getTrainer(general(1))!.name, amount: owed, date },
    ]);
    const closed = advanceGym(res.state, closeDay, []);
    expect(closed.reports[0]!.lines.some((l) => l.kind === "sueldo" && l.amount === -owed)).toBe(
      true,
    );
    expect(fireTrainer(res.state, general(1), date).ok).toBe(false);
  });

  it("replaces a trainer in one step and leaves everything intact on failure", () => {
    const s = hire(level(1, { popularity: 50 }), general(1));
    expect(replaceableTrainer(s, general(2))).toBe(general(1));
    const res = replaceTrainer(s, general(1), general(2), addDays(D0, 1));
    if (!res.ok) throw new Error(res.reason);
    expect(res.state.trainers.map((t) => t.id)).toEqual([general(2)]);

    const locked = replaceTrainer(level(1, { popularity: 0, trainers: s.trainers }), general(1), general(3), D0);
    expect(locked.ok).toBe(false);
    const missing = replaceTrainer(level(1), general(1), general(2), D0);
    expect(missing.ok).toBe(false);
  });

  it("replaces a specific trainer by the same specialty when the slots are full", () => {
    const s = hire(hire(level(2, { popularity: 50 }), general(1)), specific("golpeo", 1));
    expect(hireBlock(s, specific("golpeo", 2))).toEqual({
      kind: "cupo-entrenador",
      trainer: "specific",
    });
    expect(replaceableTrainer(s, specific("golpeo", 2))).toBe(specific("golpeo", 1));
    const res = replaceTrainer(s, specific("golpeo", 1), specific("golpeo", 2), D0);
    expect(res.ok).toBe(true);
  });
});

describe("facilities", () => {
  it("buys a new facility paying the price and recording the level", () => {
    const pesas = getFacility("pesas")!;
    const s = gym({ cash: 5000 });
    const res = upgradeFacility(s, "pesas", D0);
    if (!res.ok) throw new Error(res.reason);
    expect(res.state.facilities.pesas).toBe(1);
    expect(res.state.cash).toBe(5000 - pesas.levels[0]!.price);
    expect(res.state.ledger.at(-1)).toMatchObject({ kind: "compra", amount: -pesas.levels[0]!.price });
  });

  it("requires the gym level, money and respects the maximum", () => {
    const pesas = getFacility("pesas")!;
    const s = upgrade(level(1), "pesas");
    expect(facilityBlock(s, "pesas")).toEqual({
      kind: "nivel-gym",
      needed: pesas.levels[1]!.minGymLevel,
    });
    const poor = level(pesas.levels[1]!.minGymLevel, { facilities: s.facilities, cash: 1 });
    expect(facilityBlock(poor, "pesas")).toMatchObject({ kind: "dinero" });
    let full = level(maxGymLevel());
    for (let i = 0; i < pesas.levels.length; i++) full = upgrade(full, "pesas");
    expect(facilityLevel(full, "pesas")).toBe(pesas.levels.length);
    expect(facilityBlock(full, "pesas")).toEqual({ kind: "maximo", item: "instalacion" });
    expect(upgradeFacility(full, "pesas", D0).ok).toBe(false);
    expect(upgradeFacility(full, "nope", D0).ok).toBe(false);
  });

  it("is blocked by debt penalties like every other purchase", () => {
    const debt = level(3, { debtWeeks: gymConfig.debt.graceWeeks + 1 });
    expect(facilityBlock(debt, "pesas")).toEqual({ kind: "deuda" });
  });

  it("charges the upkeep of the current level at the weekly close", () => {
    let s = level(maxGymLevel());
    s = upgrade(upgrade(s, "pesas"), "pesas");
    s = upgrade(s, "sacos");
    const upkeep =
      getFacility("pesas")!.levels[1]!.upkeep + getFacility("sacos")!.levels[1]!.upkeep;
    expect(facilitiesUpkeep(s.facilities)).toBe(upkeep);
    expect(projectWeek(s).facilityUpkeep).toBe(upkeep);
    const res = advanceGym(s, closeDay, []);
    const lines = res.reports[0]!.lines.filter(
      (l) => l.kind === "mantencion" && l.label.startsWith("Mantención por ampliación"),
    );
    expect(lines.reduce((sum, l) => sum + l.amount, 0)).toBe(-upkeep);
    expect(res.state.cash).toBe(s.cash - projectWeek(s).total);
  });

  it("gives training bonuses by level, only to the sessions it targets", () => {
    const base = level(3);
    const lvl2 = upgrade(base, "sacos");
    const lvl3 = upgrade(lvl2, "sacos");
    const gainAt = (s: GymState, session: string) =>
      resolveSessionBonus(trainingBonusSources(s), session).gain.move ?? 0;
    expect(gainAt(base, "saco")).toBe(0);
    expect(gainAt(lvl2, "saco")).toBeGreaterThan(0);
    expect(gainAt(lvl3, "saco")).toBeGreaterThan(gainAt(lvl2, "saco"));
    expect(gainAt(lvl3, "pesas")).toBe(0);
    const pesas = upgrade(base, "pesas");
    expect(resolveSessionBonus(trainingBonusSources(pesas), "pesas").gain.stat).toBeGreaterThan(0);
    expect(resolveSessionBonus(trainingBonusSources(pesas), "saco").gain.stat ?? 0).toBe(0);
  });

  it("stacks trainers and facilities up to the cap", () => {
    let s = level(maxGymLevel(), { popularity: 100 });
    s = hire(s, general(3));
    for (const sp of SPECIALTIES) s = hire(s, specific(sp, 3));
    s = upgrade(upgrade(upgrade(s, "sacos"), "sacos"), "ring_pequeno");
    const bonus = resolveSessionBonus(trainingBonusSources(s), "saco");
    expect(bonus.gain.move).toBeLessThanOrEqual(bonusesConfig.caps.gain);
    expect(bonus.sources.length).toBeGreaterThan(1);
  });
});

describe("press department", () => {
  const roster = (pop: number): RosterEntry[] => [{ id: "b1", name: "Leo", popularity: pop }];

  it("adds gym and boxer popularity each weekly close, up to its ceilings", () => {
    const s = upgrade(level(2, { popularity: 10, cash: 50_000 }), "prensa");
    const press = pressEffect(s.facilities)!;
    const res = advanceGym(s, closeDay, roster(10));
    const report = res.reports[0]!;
    expect(report.press?.gym).toBeCloseTo(press.gymPerWeek, 6);
    expect(report.press?.boxers).toEqual([
      { boxerId: "b1", boxerName: "Leo", amount: press.boxerPerWeek },
    ]);
    expect(res.boxerPopularity).toEqual({ b1: press.boxerPerWeek });
    expect(res.state.popularity).toBeGreaterThan(s.popularity - 0.01);
  });

  it("stops at the ceiling and never pushes a boxer past the gym's popularity cap", () => {
    const s = upgrade(level(2, { popularity: 10, cash: 50_000 }), "prensa");
    const press = pressEffect(s.facilities)!;
    const cap = Math.min(press.boxerCeiling, boxerPopularityCap(2));
    const near = cap - 0.1;
    const res = advanceGym(s, addDays(D0, gymConfig.week.days * 3), roster(near));
    const total = Object.values(res.boxerPopularity)[0] ?? 0;
    expect(near + total).toBeLessThanOrEqual(cap + 1e-9);
    const over = advanceGym(s, closeDay, roster(cap));
    expect(over.boxerPopularity).toEqual({});
    expect(over.reports[0]!.press?.boxers ?? []).toEqual([]);

    const high = advanceGym({ ...s, popularity: press.gymCeiling }, closeDay, []);
    expect(high.reports[0]!.press).toBeUndefined();
  });

  it("does nothing without the facility", () => {
    const res = advanceGym(level(2), closeDay, roster(5));
    expect(res.reports[0]!.press).toBeUndefined();
    expect(res.boxerPopularity).toEqual({});
  });

  it("gives more with a higher level", () => {
    const l1 = upgrade(level(4, { cash: 100_000 }), "prensa");
    const l3 = upgrade(upgrade(l1, "prensa"), "prensa");
    expect(pressEffect(l3.facilities)!.gymPerWeek).toBeGreaterThan(
      pressEffect(l1.facilities)!.gymPerWeek,
    );
    expect(facilitiesConfig.facilities.find((f) => f.id === "prensa")!.levels).toHaveLength(3);
  });
});

describe("saved gyms", () => {
  const legacy = (over: Partial<LegacyGymState> = {}): LegacyGymState => {
    const { facilities: _f, trainers: _t, ...rest } = initialGymState(D0);
    return { ...rest, ...over };
  };

  it("turns the old list of facility ids into level 1 and adds no trainers", () => {
    const s = normalizeGymState(legacy({ facilities: ["sacos", "ring_pequeno", "cuerdas", "fantasma"] }));
    expect(s.facilities).toEqual({ sacos: 1, ring_pequeno: 1, cuerdas: 1 });
    expect(s.trainers).toEqual([]);
  });

  it("is idempotent and keeps valid levels, dropping unknown trainers", () => {
    const s = normalizeGymState(
      legacy({
        facilities: { sacos: 9, pesas: 2, fantasma: 3 },
        trainers: [
          { id: general(1), hiredOn: D0, paidUntil: D0 },
          { id: "borrado", hiredOn: D0, paidUntil: D0 },
        ],
      }),
    );
    expect(s.facilities).toEqual({ sacos: getFacility("sacos")!.levels.length, pesas: 2 });
    expect(s.trainers.map((t) => t.id)).toEqual([general(1)]);
    expect(normalizeGymState(s)).toEqual(s);
  });

  it("falls back to the starting facilities when none were saved", () => {
    expect(normalizeGymState(legacy()).facilities).toEqual(startingFacilityLevels());
  });
});
