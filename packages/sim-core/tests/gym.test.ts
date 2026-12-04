import { describe, expect, it } from "vitest";
import {
  advanceGym,
  boxerPopularityCap,
  boxerSlots,
  buyExtraSlot,
  chargeCash,
  chargeFine,
  canAddBoxer,
  extraSlotPrice,
  fightSalary,
  gymAlerts,
  gymConfig,
  gymPopularityDecay,
  initialGymState,
  migratedCash,
  migrateGymState,
  nextLevelPrice,
  penaltiesActive,
  projectWeek,
  resolveGymFight,
  spendCash,
  upgradeGym,
  weeklyUpkeep,
  type GymState,
  type RosterEntry,
  categoryTotals,
  dailyLedgerSheet,
  LEDGER_KINDS,
} from "../src/gym.js";
import { addDays, ensureTrainingFields, runTrainingPlan } from "../src/training.js";
import { createFighterProfile } from "../src/unlocks.js";

const D0 = "2026-03-02";
const legacy = gymConfig.migration.legacyBoxerInitialBalance;
const initial = gymConfig.cash.initial;
const roster: RosterEntry[] = [{ id: "b1", name: "Leo", popularity: 5 }];

function withCash(cash: number, base: GymState = initialGymState(D0)): GymState {
  return { ...base, cash, weekBalanceStart: cash };
}

function fight(state: GymState, date: string, opts: Partial<Parameters<typeof resolveGymFight>[1]> = {}) {
  return resolveGymFight(state, {
    date,
    boxerId: "b1",
    boxerName: "Leo",
    boxerPopularity: 5,
    outcome: "win",
    method: "decision",
    prize: 300,
    sponsorTotal: 100,
    ...opts,
  });
}

describe("gym level, slots and facilities", () => {
  it("starts at level 1 with 2 slots, the starting facilities and the initial cash", () => {
    const s = initialGymState(D0);
    expect(s.level).toBe(1);
    expect(boxerSlots(s)).toBe(2);
    expect(s.cash).toBe(initial);
    expect(s.facilities).toEqual({ sacos: 1, ring_pequeno: 1, cuerdas: 1 });
    expect(canAddBoxer(s, 1)).toBe(true);
    expect(canAddBoxer(s, 2)).toBe(false);
  });

  it("each level adds 2 slots and bought slots add on top, capped at totalCap", () => {
    expect(boxerSlots({ level: 2, extraSlots: 0 })).toBe(4);
    expect(boxerSlots({ level: 3, extraSlots: 0 })).toBe(6);
    expect(boxerSlots({ level: 3, extraSlots: 1 })).toBe(
      gymConfig.shop.extraSlot.totalCap,
    );
  });

  it("upkeep grows with the level and with bought slots", () => {
    const l1 = weeklyUpkeep({ level: 1, extraSlots: 0 });
    expect(weeklyUpkeep({ level: 2, extraSlots: 0 })).toBeGreaterThan(l1);
    expect(weeklyUpkeep({ level: 1, extraSlots: 2 })).toBe(
      l1 + 2 * gymConfig.upkeepPerExtraSlot,
    );
  });
});

describe("migration of per-boxer balances", () => {
  it("counts the per-boxer starting balance only once", () => {
    expect(migratedCash([{ money: legacy }])).toBe(initial);
    expect(migratedCash([{ money: legacy }, { money: legacy }, { money: legacy }])).toBe(initial);
  });

  it("keeps what boxers earned or spent and ignores rivals", () => {
    const cash = migratedCash([
      { money: legacy + 800 },
      { money: legacy - 300 },
      { money: 9999, isRival: true },
    ]);
    expect(cash).toBe(initial + 500);
  });

  it("boxers saved before money existed add nothing and cash never goes negative", () => {
    expect(migratedCash([{}, {}])).toBe(initial);
    expect(migratedCash(Array.from({ length: 10 }, () => ({ money: 0 })))).toBe(0);
  });

  it("grants slots for every boxer already on the roster and logs the transfer", () => {
    const s = migrateGymState(D0, [{ money: legacy + 100 }, { money: legacy }, { money: legacy }]);
    expect(boxerSlots(s)).toBe(3);
    expect(s.cash).toBe(initial + 100);
    const { reports } = advanceGym(s, addDays(D0, 7), []);
    const transfer = reports[0]!.lines.find((l) => l.kind === "transferencia");
    expect(transfer?.amount).toBe(initial + 100);
    expect(reports[0]!.balanceStart + reports[0]!.net).toBe(reports[0]!.balanceEnd);
  });
});

describe("fights pay the manager", () => {
  it("prize and sponsors go to the cash box; the salary is owed for the weekly close", () => {
    const s0 = initialGymState(D0);
    const { state, report } = fight(s0, "2026-03-04");
    expect(state.cash).toBe(s0.cash + 400);
    expect(report.income).toBe(400);
    expect(state.owedWages).toEqual([
      { boxerId: "b1", boxerName: "Leo", amount: fightSalary(5), date: "2026-03-04" },
    ]);
    expect(state.lastActivityDate).toBe("2026-03-04");
  });

  it("the salary grows with the boxer's popularity in steps", () => {
    expect(fightSalary(60)).toBeGreaterThan(fightSalary(10));
    for (const p of [0, 7, 33, 100]) {
      expect(fightSalary(p) % gymConfig.salary.step).toBe(0);
    }
  });

  it("gym popularity rises with wins (more with KO) and drops with losses", () => {
    const s0 = initialGymState(D0);
    const win = fight(s0, D0).report;
    const ko = fight(s0, D0, { method: "ko" }).report;
    const loss = fight(s0, D0, { outcome: "loss" }).report;
    expect(win.gymPopularityAfter).toBeGreaterThan(win.gymPopularityBefore);
    expect(ko.gymPopularityAfter).toBeGreaterThan(win.gymPopularityAfter);
    expect(loss.gymPopularityAfter).toBeLessThan(loss.gymPopularityBefore);
  });
});

describe("weekly close", () => {
  it("nothing is charged before 7 game days", () => {
    const s = initialGymState(D0);
    const res = advanceGym(s, addDays(D0, 6), roster);
    expect(res.reports).toHaveLength(0);
    expect(res.state.cash).toBe(s.cash);
  });

  it("charges upkeep and owed salaries and reports income, expenses and balance", () => {
    const s0 = initialGymState(D0);
    const fought = fight(s0, addDays(D0, 2)).state;
    const res = advanceGym(fought, addDays(D0, 7), roster);
    expect(res.reports).toHaveLength(1);
    const r = res.reports[0]!;
    expect(r.weekEnd).toBe(addDays(D0, 7));
    expect(r.income).toBe(400);
    expect(r.expenses).toBe(weeklyUpkeep(s0) + fightSalary(5));
    expect(r.balanceStart).toBe(s0.cash);
    expect(r.balanceEnd).toBe(s0.cash + 400 - r.expenses);
    expect(res.state.cash).toBe(r.balanceEnd);
    expect(res.state.owedWages).toEqual([]);
    expect(res.state.ledger).toEqual([]);
    expect(res.state.weekStart).toBe(addDays(D0, 7));
  });

  it("is split-invariant and deterministic", () => {
    const s0 = fight(initialGymState(D0), D0).state;
    const once = advanceGym(s0, addDays(D0, 30), roster);
    let split = s0;
    for (const d of [3, 9, 17, 30]) split = advanceGym(split, addDays(D0, d), roster).state;
    expect(split).toEqual(once.state);
    expect(advanceGym(s0, addDays(D0, 30), roster)).toEqual(once);
  });

  it("projects the next close", () => {
    const s = fight(initialGymState(D0), D0).state;
    const p = projectWeek(s);
    expect(p.total).toBe(weeklyUpkeep(s) + fightSalary(5));
    expect(p.cashAfter).toBe(s.cash - p.total);
    expect(p.closesOn).toBe(addDays(D0, 7));
  });
});

describe("debt and penalties", () => {
  const upkeep = weeklyUpkeep({ level: 1, extraSlots: 0 });

  it("warns before a close that would leave the cash negative", () => {
    const alerts = gymAlerts(withCash(upkeep - 1), roster);
    expect(alerts.map((a) => a.kind)).toContain("aviso-deuda");
  });

  it("one negative week is a grace period; the next one starts the penalties", () => {
    const s0 = withCash(10);
    const w1 = advanceGym(s0, addDays(D0, 7), roster).state;
    expect(w1.cash).toBeLessThan(0);
    expect(w1.debtWeeks).toBe(1);
    expect(penaltiesActive(w1)).toBe(false);
    expect(gymAlerts(w1, roster)[0]).toMatchObject({ kind: "deuda", graceClosesLeft: 0 });
    expect(w1.popularity).toBe(s0.popularity);

    const w2 = advanceGym(w1, addDays(D0, 14), roster);
    expect(penaltiesActive(w2.state)).toBe(true);
    expect(w2.reports[0]!.penaltiesActive).toBe(true);
    expect(w2.state.popularity).toBeLessThan(w1.popularity);
    expect(gymAlerts(w2.state, roster)[0]!.kind).toBe("penalizacion");
  });

  it("penalties block purchases and upgrades even after a prize, until a positive close", () => {
    let s = advanceGym(withCash(10), addDays(D0, 14), roster).state;
    s = fight(s, addDays(D0, 15), { prize: 20000 }).state;
    expect(s.cash).toBeGreaterThan(nextLevelPrice(s)!);
    expect(upgradeGym(s, addDays(D0, 15)).ok).toBe(false);
    expect(buyExtraSlot(s, addDays(D0, 15)).ok).toBe(false);
    s = advanceGym(s, addDays(D0, 21), roster).state;
    expect(s.debtWeeks).toBe(0);
    expect(upgradeGym(s, addDays(D0, 21)).ok).toBe(true);
  });

  it("free training is never blocked by debt", () => {
    const s = advanceGym(withCash(0), addDays(D0, 14), roster).state;
    expect(s.cash).toBeLessThan(0);
    const profile = ensureTrainingFields(
      createFighterProfile({ baseStats: { fuerza: 50, agilidad: 50, vitalidad: 50 }, skills: { jab: 20 } }),
    );
    const days = [{ sessions: [{ type: "saco" as const, target: { kind: "move" as const, id: "jab" } }, { type: "cuerda" as const }] }];
    expect(runTrainingPlan(profile, days, { budget: Math.max(0, s.cash) }).ok).toBe(true);
    expect(spendCash(s, { kind: "entrenamiento", label: "x", amount: 25, date: D0 }).ok).toBe(false);
  });
});

describe("boxers leaving the gym", () => {
  const cap = boxerPopularityCap(1);
  const star: RosterEntry[] = [{ id: "star", name: "Estrella", popularity: cap + 5 }];
  const rich = withCash(100000);

  it("a boxer above the gym's popularity cap is warned before every close and leaves after the warnings", () => {
    const { warningWeeks } = gymConfig.departure;
    expect(gymAlerts(rich, star)[0]).toMatchObject({ kind: "salida", weeksLeft: null });
    let s = rich;
    for (let w = 1; w <= warningWeeks; w++) {
      const res = advanceGym(s, addDays(D0, 7 * w), star);
      expect(res.departures).toEqual([]);
      expect(res.reports[0]!.warnings[0]).toMatchObject({ boxerId: "star", weeksLeft: warningWeeks + 1 - w });
      s = res.state;
    }
    expect(gymAlerts(s, star)[0]).toMatchObject({ kind: "salida", weeksLeft: 1 });
    const gone = advanceGym(s, addDays(D0, 7 * (warningWeeks + 1)), star);
    expect(gone.departures).toEqual(["star"]);
    expect(gone.reports[0]!.departures[0]!.boxerName).toBe("Estrella");
    expect(gone.state.departureRisk).toEqual({});
  });

  it("never leaves within one long advance without the last warning being visible first", () => {
    const long = advanceGym(rich, addDays(D0, 70), star);
    expect(long.departures).toEqual([]);
    expect(long.state.departureRisk.star).toBe(gymConfig.departure.warningWeeks);
    const next = advanceGym(long.state, addDays(D0, 77), star);
    expect(next.departures).toEqual(["star"]);
  });

  it("the risk resets when the reason goes away (e.g. the gym levels up)", () => {
    const warned = advanceGym(rich, addDays(D0, 7), star).state;
    expect(warned.departureRisk.star).toBe(1);
    const up = upgradeGym(warned, addDays(D0, 8));
    if (!up.ok) throw new Error(up.reason);
    expect(boxerPopularityCap(2)).toBeGreaterThan(cap + 5);
    const readyOn = up.state.construction.find((j) => j.kind === "gym")!.readyOn;
    const after = advanceGym(up.state, readyOn, star).state;
    expect(after.level).toBe(2);
    expect(after.departureRisk).toEqual({});
    expect(gymAlerts(after, star)).toEqual([]);
  });

  it("an unpaid boxer (gym under penalties) also wants to leave", () => {
    const s = advanceGym(withCash(0), addDays(D0, 14), roster).state;
    expect(penaltiesActive(s)).toBe(true);
    expect(s.departureRisk.b1).toBe(1);
  });
});

describe("shop", () => {
  it("buys boxer slots with a growing price when fame unlocks them", () => {
    const s0 = { ...withCash(20000), popularity: gymConfig.shop.extraSlot.fameUnlock };
    const p1 = extraSlotPrice(s0);
    expect(p1).toBe(gymConfig.shop.extraSlot.priceStep * 1);
    const r1 = buyExtraSlot(s0, D0);
    if (!r1.ok) throw new Error(r1.reason);
    expect(boxerSlots(r1.state)).toBe(3);
    expect(r1.state.cash).toBe(20000 - p1);
    expect(extraSlotPrice(r1.state)).toBe(gymConfig.shop.extraSlot.priceStep * 2);
    expect(r1.state.ledger.at(-1)).toMatchObject({ kind: "compra", amount: -p1 });
  });

  it("blocks extra slots without enough gym fame", () => {
    const s0 = { ...withCash(20000), popularity: gymConfig.shop.extraSlot.fameUnlock - 1 };
    const r = buyExtraSlot(s0, D0);
    expect(r.ok).toBe(false);
  });

  it("levels up the gym: +2 slots for its price (tras obras)", () => {
    const s0 = withCash(10000);
    const price = nextLevelPrice(s0)!;
    const r = upgradeGym(s0, D0);
    if (!r.ok) throw new Error(r.reason);
    expect(r.state.level).toBe(1);
    expect(r.state.construction).toHaveLength(1);
    expect(r.state.construction[0]).toMatchObject({ kind: "gym", targetLevel: 2 });
    expect(r.state.cash).toBe(10000 - price);
    const readyOn = r.state.construction[0]!.readyOn;
    const done = advanceGym(r.state, readyOn, []).state;
    expect(done.level).toBe(2);
    expect(boxerSlots(done)).toBe(4);
    expect(done.construction).toEqual([]);
  });

  it("rejects purchases without enough cash, beyond the slot limit or above the top level", () => {
    expect(upgradeGym(withCash(10), D0).ok).toBe(false);
    expect(
      buyExtraSlot(
        { ...withCash(10), popularity: gymConfig.shop.extraSlot.fameUnlock },
        D0,
      ).ok,
    ).toBe(false);
    const maxed = {
      ...withCash(1e9),
      popularity: gymConfig.shop.extraSlot.fameUnlock,
      extraSlots: gymConfig.shop.extraSlot.max,
    };
    expect(buyExtraSlot(maxed, D0).ok).toBe(false);
    const top = { ...withCash(1e9), level: gymConfig.levels.length };
    expect(nextLevelPrice(top)).toBeNull();
    expect(upgradeGym(top, D0).ok).toBe(false);
  });
});

describe("gym popularity decay", () => {
  it("only decays after the grace period without fights", () => {
    const { graceDays, perDay } = gymConfig.popularity.decay;
    expect(gymPopularityDecay(0, graceDays)).toBe(0);
    expect(gymPopularityDecay(0, graceDays + 10)).toBeCloseTo(10 * perDay);
    const s = { ...initialGymState(D0), popularity: 30 };
    const later = advanceGym(s, addDays(D0, graceDays + 20), []).state;
    expect(later.popularity).toBeLessThan(30);
    expect(later.popularity).toBeGreaterThan(25);
  });
});

describe("chargeFine", () => {
  it("charges the fine to the cash box and the ledger, even into debt", () => {
    const s = withCash(30);
    const out = chargeFine(s, { kind: "entrenamiento", label: "Multa", amount: 50, date: D0, boxerId: "b1" });
    expect(out.cash).toBe(-20);
    expect(out.ledger.at(-1)).toMatchObject({ kind: "multa", amount: -50, boxerId: "b1" });
    expect(chargeFine(s, { kind: "multa", label: "x", amount: 0, date: D0 })).toBe(s);
  });
});

describe("chargeCash", () => {
  it("cobra aunque deje la caja en deuda y deja el tipo del cargo", () => {
    const state = { ...initialGymState(D0), cash: 5 };
    const next = chargeCash(state, { kind: "comida", label: "Comida", amount: 40, date: D0 });
    expect(next.cash).toBe(-35);
    expect(next.ledger.at(-1)).toMatchObject({ kind: "comida", amount: -40 });
    expect(chargeCash(state, { kind: "comida", label: "Nada", amount: 0, date: D0 })).toBe(state);
  });

  it("una multa sigue registrándose como multa", () => {
    const next = chargeFine(initialGymState(D0), { kind: "comida", label: "Multa", amount: 50, date: D0 });
    expect(next.ledger.at(-1)?.kind).toBe("multa");
  });
});

describe("categoryTotals", () => {
  it("agrupa ingresos y gastos por tipo e incluye tipos vacíos", () => {
    const totals = categoryTotals([
      { kind: "premio", label: "Bolsa", amount: 100, date: D0 },
      { kind: "comida", label: "Comida", amount: -20, date: D0 },
      { kind: "comida", label: "Comida", amount: -10, date: D0 },
      { kind: "patrocinio", label: "Marca", amount: 50, date: D0 },
    ]);
    expect(totals).toHaveLength(LEDGER_KINDS.length);
    const premio = totals.find((t) => t.kind === "premio")!;
    const comida = totals.find((t) => t.kind === "comida")!;
    const sueldo = totals.find((t) => t.kind === "sueldo")!;
    expect(premio).toMatchObject({ income: 100, expenses: 0, net: 100 });
    expect(comida).toMatchObject({ income: 0, expenses: 30, net: -30 });
    expect(sueldo).toMatchObject({ income: 0, expenses: 0, net: 0 });
  });
});

describe("dailyLedgerSheet", () => {
  it("agrupa por día, calcula caja y total acumulado, e incluye hoy vacío", () => {
    const d1 = addDays(D0, 1);
    const sheet = dailyLedgerSheet(
      [
        { kind: "premio", label: "Bolsa", amount: 100, date: D0 },
        { kind: "comida", label: "Comida", amount: -20, date: D0 },
        { kind: "comida", label: "Comida", amount: -10, date: d1 },
        { kind: "patrocinio", label: "Marca", amount: 50, date: d1 },
      ],
      { balanceStart: 1000, today: d1 },
    );
    expect(sheet.today).toMatchObject({
      date: d1,
      gastos: 10,
      ganancias: 50,
      caja: 40,
      total: 1120,
    });
    expect(sheet.history).toHaveLength(1);
    expect(sheet.history[0]).toMatchObject({
      date: D0,
      gastos: 20,
      ganancias: 100,
      caja: 80,
      total: 1080,
    });
  });

  it("siempre tiene fila de hoy aunque no haya líneas", () => {
    const sheet = dailyLedgerSheet([], { balanceStart: 500, today: D0 });
    expect(sheet.today).toEqual({
      date: D0,
      gastos: 0,
      ganancias: 0,
      caja: 0,
      total: 500,
    });
    expect(sheet.history).toEqual([]);
  });

  it("ignora líneas posteriores a hoy", () => {
    const future = addDays(D0, 2);
    const sheet = dailyLedgerSheet(
      [{ kind: "premio", label: "Futuro", amount: 99, date: future }],
      { balanceStart: 100, today: D0 },
    );
    expect(sheet.today.total).toBe(100);
    expect(sheet.history).toEqual([]);
  });
});
