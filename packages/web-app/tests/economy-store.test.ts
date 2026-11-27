import { describe, expect, it } from "vitest";
import { economyConfig } from "@boxing-manager/sim-core/career";
import { fightSalary, gymConfig } from "@boxing-manager/sim-core/gym";
import { sessionCost } from "@boxing-manager/sim-core/training";
import { useManagerStore } from "../src/stores/managerStore";

const START = "2026-03-02";

function setup(uid = "uid-eco") {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid(uid);
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...useManagerStore.getState().gymState,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
    },
  });
  return useManagerStore.getState().addBoxer({
    name: "Leo Díaz",
    nickname: "El Rayo",
    weightClass: "Ligero",
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

function setCash(cash: number) {
  const g = useManagerStore.getState().gymState;
  useManagerStore.setState({ gymState: { ...g, cash, weekBalanceStart: cash } });
}

function cash() {
  return useManagerStore.getState().gymState.cash;
}

function fight(
  boxerId: string,
  date: string,
  opts: { specialEventId?: string; eventType?: "friendly" | "ranking" } = {},
) {
  const rival = useManagerStore.getState().rivals()[0]!;
  return useManagerStore.getState().createEvent({
    date,
    eventType: opts.eventType ?? "ranking",
    boxerId,
    rivalId: rival.id,
    ...(opts.specialEventId ? { specialEventId: opts.specialEventId } : {}),
  });
}

function boxerNow(id: string) {
  return useManagerStore.getState().getBoxer(id)!;
}

describe("caja del manager", () => {
  it("una partida nueva parte con la caja inicial; el boxeador no tiene dinero propio", () => {
    const b = setup();
    expect(cash()).toBe(gymConfig.cash.initial);
    expect(b).not.toHaveProperty("money");
    expect(b.popularity).toBe(economyConfig.popularity.initial);
    expect(b.lastFightDate).toBe(START);
    expect(b.sponsorship.contracts).toEqual([]);
  });

  it("la caja se persiste por uid", () => {
    const b = setup();
    useManagerStore.getState().trainBoxer(b.id, [{ sessions: [{ type: "pesas" }] }]);
    const before = cash();
    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-eco");
    expect(cash()).toBe(before);
  });
});

describe("migración de saldos por boxeador", () => {
  const legacy = gymConfig.migration.legacyBoxerInitialBalance;

  function savedBoxer(id: string, extra: Record<string, unknown> = {}) {
    return {
      id,
      name: `Boxeador ${id}`,
      nickname: "",
      weightClass: "Medio",
      fuerza: 40,
      agilidad: 40,
      vitalidad: 40,
      style: "estilista",
      wins: 3,
      losses: 0,
      draws: 0,
      isRival: false,
      createdAt: "2026-01-01T00:00:00.000Z",
      ...extra,
    };
  }

  function loadSaved(uid: string, boxers: unknown[]) {
    localStorage.clear();
    useManagerStore.getState().clear();
    localStorage.setItem(
      `bm-manager-v1:${uid}`,
      JSON.stringify({
        version: 1,
        uid,
        gym: null,
        gameDate: "2026-06-01",
        boxers,
        events: [],
        updatedAt: "2026-06-01T00:00:00.000Z",
      }),
    );
    useManagerStore.getState().loadForUid(uid);
  }

  it("pasa el saldo de cada boxeador a la caja sin duplicar el saldo inicial", () => {
    loadSaved("uid-mig", [
      savedBoxer("a", { money: legacy + 300, popularity: 18 }),
      savedBoxer("b", { money: legacy }),
      { ...savedBoxer("rival-el-martillo", { money: 5000 }), isRival: true },
    ]);
    expect(cash()).toBe(gymConfig.cash.initial + 300);
    const a = boxerNow("a");
    expect(a).not.toHaveProperty("money");
    expect(a.popularity).toBe(18);
    expect(a.wins).toBe(3);
    expect(boxerNow("rival-el-martillo")).not.toHaveProperty("money");
  });

  it("recargar no vuelve a migrar ni duplica la caja", () => {
    loadSaved("uid-mig2", [savedBoxer("a", { money: legacy + 300 })]);
    const first = cash();
    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-mig2");
    expect(cash()).toBe(first);
    const raw = JSON.parse(localStorage.getItem("bm-manager-v1:uid-mig2")!);
    expect(raw.gymState.cash).toBe(first);
    expect(raw.boxers.every((b: { money?: number }) => b.money === undefined)).toBe(true);
  });

  it("boxeadores guardados antes del dinero reciben la caja inicial y popularidad base", () => {
    loadSaved("uid-mig3", [savedBoxer("viejo")]);
    expect(cash()).toBe(gymConfig.cash.initial);
    expect(boxerNow("viejo").popularity).toBe(economyConfig.popularity.initial);
    expect(boxerNow("viejo").lastFightDate).toBe("2026-06-01");
  });

  it("no se pierde ningún boxeador aunque haya más que cupos", () => {
    loadSaved("uid-mig4", [savedBoxer("a"), savedBoxer("b"), savedBoxer("c")]);
    expect(useManagerStore.getState().roster()).toHaveLength(3);
    expect(useManagerStore.getState().rosterFull()).toBe(true);
  });
});

describe("costo de entrenamiento", () => {
  it("las sesiones de pago se cobran de la caja del manager", () => {
    setup();
    const b = useManagerStore.getState().roster()[0]!;
    const before = cash();
    const res = useManagerStore.getState().trainBoxer(b.id, [
      { sessions: [{ type: "sparring" }, { type: "pesas" }] },
    ]);
    expect(res.ok).toBe(true);
    expect(cash()).toBe(before - sessionCost({ type: "sparring" }) - sessionCost({ type: "pesas" }));
    const line = useManagerStore.getState().gymState.ledger.at(-1)!;
    expect(line).toMatchObject({ kind: "entrenamiento", boxerId: b.id });
  });

  it("sin dinero rechaza lo de pago, pero lo gratis siempre se puede (aun con deuda)", () => {
    const b = setup();
    setCash(10);
    const bad = useManagerStore.getState().trainBoxer(b.id, [{ sessions: [{ type: "sparring" }] }]);
    expect(bad.ok).toBe(false);
    expect(useManagerStore.getState().gameDate).toBe(START);
    expect(cash()).toBe(10);

    setCash(-500);
    const free = useManagerStore.getState().trainBoxer(b.id, [
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }, { type: "cuerda" }] },
      { sessions: [{ type: "sombra", target: { kind: "stance", id: "orthodox" } }, { type: "descanso" }] },
    ]);
    expect(free.ok).toBe(true);
    expect(cash()).toBe(-500);
  });

  it("entrenar nunca deja la caja en negativo", () => {
    const b = setup();
    const day = [{ sessions: [{ type: "sparring" as const }, { type: "defensivo" as const }] }];
    setCash(sessionCost({ type: "sparring" }) + sessionCost({ type: "defensivo" }));
    expect(useManagerStore.getState().trainBoxer(b.id, day).ok).toBe(true);
    expect(cash()).toBe(0);
    expect(useManagerStore.getState().trainBoxer(b.id, day).ok).toBe(false);
    expect(cash()).toBe(0);
  });
});

describe("premio, patrocinio y sueldo de la pelea", () => {
  it("el premio va a la caja, el sueldo queda para el cierre y sube la popularidad del gym", () => {
    const b = setup();
    const before = cash();
    const gymPop = useManagerStore.getState().gymState.popularity;
    const ev = fight(b.id, "2026-03-05");
    useManagerStore.getState().finishEvent(ev.id, { outcome: "win", summary: "ok", finishedAt: "x" });
    const result = useManagerStore.getState().getEvent(ev.id)!.result!;
    expect(result.economy!.prize.amount).toBeGreaterThan(0);
    expect(cash()).toBe(before + result.economy!.totalIncome);
    expect(result.gym).toMatchObject({
      cashBefore: before,
      cashAfter: before + result.economy!.totalIncome,
      salary: fightSalary(b.popularity),
    });
    expect(useManagerStore.getState().gymState.owedWages).toHaveLength(1);
    expect(useManagerStore.getState().gymState.popularity).toBeGreaterThan(gymPop);
    expect(boxerNow(b.id).wins).toBe(1);
    expect(boxerNow(b.id).popularity).toBeGreaterThan(b.popularity);
  });

  it("el perdedor cobra una fracción y la popularidad baja sin pasar de cero", () => {
    const b = setup();
    const win = fight(b.id, "2026-03-04");
    useManagerStore.getState().finishEvent(win.id, { outcome: "win", summary: "", finishedAt: "x" });
    const winPrize = useManagerStore.getState().getEvent(win.id)!.result!.economy!.prize.amount;
    const loss = fight(b.id, "2026-03-06");
    useManagerStore.getState().finishEvent(loss.id, { outcome: "loss", summary: "", finishedAt: "x" });
    const eco = useManagerStore.getState().getEvent(loss.id)!.result!.economy!;
    expect(eco.prize.amount).toBeGreaterThan(0);
    expect(eco.prize.amount).toBeLessThan(winPrize);
    expect(eco.popularityDelta).toBeLessThan(0);
    expect(boxerNow(b.id).popularity).toBeGreaterThanOrEqual(0);
  });

  it("el KO da más popularidad y premio que la decisión", () => {
    const b = setup();
    const a = fight(b.id, "2026-03-05");
    useManagerStore.getState().finishEvent(a.id, { outcome: "win", method: "ko", summary: "", finishedAt: "x" });
    const ko = useManagerStore.getState().getEvent(a.id)!.result!.economy!;
    const b2 = setup();
    const c = fight(b2.id, "2026-03-05");
    useManagerStore.getState().finishEvent(c.id, { outcome: "win", summary: "", finishedAt: "x" });
    const dec = useManagerStore.getState().getEvent(c.id)!.result!.economy!;
    expect(ko.popularityDelta).toBeGreaterThan(dec.popularityDelta);
    expect(ko.prize.amount).toBeGreaterThan(dec.prize.amount);
  });

  it("el torneo de novatos paga premio fijo y suma popularidad extra", () => {
    const b = setup();
    const ev = fight(b.id, "2026-03-05", { specialEventId: "torneo_novatos" });
    expect(ev.rounds).toBe(3);
    useManagerStore.getState().finishEvent(ev.id, { outcome: "win", summary: "", finishedAt: "x" });
    const eco = useManagerStore.getState().getEvent(ev.id)!.result!.economy!;
    expect(eco.prize.fixed).toBe(true);
    expect(eco.prize.amount).toBe(500);
    expect(eco.popularityDelta).toBeGreaterThan(4);
  });

  it("terminar dos veces el mismo evento no paga dos veces", () => {
    const b = setup();
    const ev = fight(b.id, "2026-03-05");
    const result = { outcome: "win" as const, summary: "", finishedAt: "x" };
    useManagerStore.getState().finishEvent(ev.id, result);
    const after = cash();
    useManagerStore.getState().finishEvent(ev.id, result);
    expect(cash()).toBe(after);
    expect(boxerNow(b.id).wins).toBe(1);
  });
});

describe("cierre semanal", () => {
  const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));

  it("a los 7 días cobra mantención y sueldos y entrega el informe", () => {
    const b = setup();
    const ev = fight(b.id, "2026-03-04");
    useManagerStore.getState().finishEvent(ev.id, { outcome: "win", summary: "", finishedAt: "x" });
    const afterFight = cash();
    const salary = useManagerStore.getState().getEvent(ev.id)!.result!.gym!.salary;
    const res = useManagerStore.getState().trainBoxer(b.id, rest(5));
    if (!res.ok) throw new Error(res.reason);
    expect(res.toDate).toBe("2026-03-09");
    expect(res.weeklyReports).toHaveLength(1);
    const report = res.weeklyReports[0]!;
    expect(report.expenses).toBe(gymConfig.levels[0]!.upkeep + salary);
    expect(cash()).toBe(afterFight - report.expenses);
    expect(useManagerStore.getState().gymState.reports[0]).toEqual(report);
  });

  it("con caja negativa avisa, da una semana de gracia y luego penaliza", () => {
    const b = setup();
    setCash(20);
    useManagerStore.getState().trainBoxer(b.id, rest(7));
    expect(cash()).toBeLessThan(0);
    expect(useManagerStore.getState().alerts()[0]!.kind).toBe("deuda");
    useManagerStore.getState().trainBoxer(b.id, rest(7));
    expect(useManagerStore.getState().alerts()[0]!.kind).toBe("penalizacion");
    setCash(1e6);
    expect(useManagerStore.getState().upgradeGymLevel().ok).toBe(false);
    expect(useManagerStore.getState().buyGymSlot().ok).toBe(false);
  });

  it("un boxeador demasiado popular avisa antes de irse y se va con sus peleas pendientes", () => {
    const b = setup();
    setCash(1e6);
    const cap = gymConfig.levels[0]!.boxerPopularityCap;
    useManagerStore.setState({
      boxers: useManagerStore
        .getState()
        .boxers.map((x) => (x.id === b.id ? { ...x, popularity: cap + 20 } : x)),
    });
    const pending = fight(b.id, "2026-06-01");
    expect(useManagerStore.getState().alerts().some((a) => a.kind === "salida")).toBe(true);
    const week = () => useManagerStore.getState().trainBoxer(b.id, rest(7));
    const w1 = week();
    expect(w1.ok && w1.departed).toEqual([]);
    expect(w1.ok && w1.weeklyReports[0]!.warnings).toHaveLength(1);
    const w2 = week();
    expect(w2.ok && w2.departed).toEqual([]);
    const last = useManagerStore.getState().alerts().find((a) => a.kind === "salida");
    expect(last).toMatchObject({ weeksLeft: 1 });
    const w3 = week();
    expect(w3.ok && w3.departed).toEqual(["Leo Díaz"]);
    expect(useManagerStore.getState().getBoxer(b.id)).toBeUndefined();
    expect(useManagerStore.getState().getEvent(pending.id)).toBeUndefined();
  });
});

describe("cupos y tienda", () => {
  const extra = {
    nickname: "",
    weightClass: "Ligero",
    fuerza: 45,
    agilidad: 45,
    vitalidad: 45,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 20 },
  };

  it("el gym nivel 1 admite 2 boxeadores; un cupo comprado permite un tercero", () => {
    setup();
    const store = () => useManagerStore.getState();
    store().addBoxer({ ...extra, name: "Dos" });
    expect(store().rosterFull()).toBe(true);
    expect(() => store().addBoxer({ ...extra, name: "Tres" })).toThrow(/cupos/);
    const before = cash();
    const bought = store().buyGymSlot();
    expect(bought.ok).toBe(true);
    expect(cash()).toBe(before - gymConfig.shop.extraSlot.price);
    expect(store().rosterFull()).toBe(false);
    store().addBoxer({ ...extra, name: "Tres" });
    expect(store().roster()).toHaveLength(3);
  });

  it("subir de nivel cuesta lo indicado en el JSON y suma 2 cupos", () => {
    setup();
    setCash(10000);
    const res = useManagerStore.getState().upgradeGymLevel();
    expect(res.ok).toBe(true);
    const g = useManagerStore.getState().gymState;
    expect(g.level).toBe(2);
    expect(g.cash).toBe(10000 - gymConfig.levels[1]!.upgradePrice);
  });

  it("sin dinero la tienda explica qué falta", () => {
    setup();
    setCash(5);
    const res = useManagerStore.getState().upgradeGymLevel();
    expect(res.ok).toBe(false);
    expect(!res.ok && res.reason).toMatch(/insuficiente/);
  });
});

describe("patrocinadores", () => {
  it("ofrece contratos, permite aceptar y rechazar, y respeta el límite", () => {
    const b = setup();
    const store = () => useManagerStore.getState();
    const offers = store().sponsorOffersFor(b.id);
    expect(offers.length).toBeGreaterThan(0);

    store().declineSponsorOffer(b.id, offers[0]!.id);
    expect(store().sponsorOffersFor(b.id).some((o) => o.id === offers[0]!.id)).toBe(false);

    const accepted: string[] = [];
    for (let i = 0; i < 4; i++) {
      const next = store().sponsorOffersFor(b.id)[0];
      if (!next) break;
      const res = store().acceptSponsorOffer(b.id, next.id);
      if (res.ok) accepted.push(next.brandId);
    }
    expect(accepted.length).toBeLessThanOrEqual(2);
    expect(boxerNow(b.id).sponsorship.contracts).toHaveLength(accepted.length);
  });

  it("el pago del contrato va a la caja del manager y el contrato vence con los días", () => {
    const b = setup();
    const store = () => useManagerStore.getState();
    const offer = store().sponsorOffersFor(b.id)[0]!;
    expect(store().acceptSponsorOffer(b.id, offer.id).ok).toBe(true);
    const before = cash();
    const ev = fight(b.id, "2026-03-05");
    store().finishEvent(ev.id, { outcome: "win", method: "ko", summary: "", finishedAt: "x" });
    const eco = store().getEvent(ev.id)!.result!.economy!;
    expect(eco.sponsorPayouts[0]!.paid).toBe(true);
    expect(eco.totalIncome).toBe(eco.prize.amount + offer.payPerFight);
    expect(cash()).toBe(before + eco.totalIncome);

    setCash(1e6);
    const long = Array.from({ length: 30 }, () => ({ sessions: [] }));
    for (let i = 0; i < 6; i++) store().trainBoxer(b.id, long);
    expect(boxerNow(b.id).sponsorship.contracts).toHaveLength(0);
    expect(boxerNow(b.id).sponsorship.ended).toHaveLength(1);
  });

  it("la popularidad del gym también desbloquea marcas mayores", () => {
    const b = setup();
    const tiers = () =>
      new Set(useManagerStore.getState().sponsorOffersFor(b.id).map((o) => o.tier));
    expect(tiers().has("nacional")).toBe(false);
    const g = useManagerStore.getState().gymState;
    useManagerStore.setState({ gymState: { ...g, popularity: 90 } });
    const all = new Set<string>();
    for (const d of ["2026-03-02", "2026-03-09", "2026-03-16", "2026-03-23"]) {
      useManagerStore.setState({ gameDate: d });
      for (const t of tiers()) all.add(t);
    }
    expect([...all].some((t) => t === "nacional" || t === "global")).toBe(true);
  });
});

describe("decaimiento por inactividad", () => {
  it("la popularidad del boxeador baja poco a poco con los días sin pelear", () => {
    const b = setup();
    setCash(1e6);
    useManagerStore.setState({
      boxers: useManagerStore
        .getState()
        .boxers.map((x) => (x.id === b.id ? { ...x, popularity: 30 } : x)),
    });
    const days = Array.from({ length: 30 }, () => ({ sessions: [] }));
    useManagerStore.getState().trainBoxer(b.id, days);
    const p = boxerNow(b.id).popularity;
    expect(p).toBeLessThan(30);
    expect(p).toBeGreaterThan(20);
  });

  it("no decae dentro del periodo de gracia", () => {
    const b = setup();
    useManagerStore.getState().trainBoxer(b.id, [{ sessions: [] }, { sessions: [] }]);
    expect(boxerNow(b.id).popularity).toBe(b.popularity);
  });
});
