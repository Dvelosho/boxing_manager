import { beforeEach, describe, expect, it } from "vitest";
import { economyConfig } from "@boxing-manager/sim-core/career";
import { sessionCost } from "@boxing-manager/sim-core/training";
import { useManagerStore } from "../src/stores/managerStore";

const START = "2026-03-02";

function setup(uid = "uid-eco") {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid(uid);
  useManagerStore.setState({ gameDate: START });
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

describe("saldo y migración", () => {
  it("un boxeador nuevo empieza con saldo y popularidad iniciales", () => {
    const b = setup();
    expect(b.money).toBe(economyConfig.money.initialBalance);
    expect(b.popularity).toBe(economyConfig.popularity.initial);
    expect(b.lastFightDate).toBe(START);
    expect(b.sponsorship.contracts).toEqual([]);
  });

  it("migra boxeadores guardados sin dinero ni popularidad", () => {
    localStorage.clear();
    useManagerStore.getState().clear();
    localStorage.setItem(
      "bm-manager-v1:uid-old-eco",
      JSON.stringify({
        version: 1,
        uid: "uid-old-eco",
        gym: null,
        gameDate: "2026-06-01",
        boxers: [
          {
            id: "b-old",
            name: "Viejo",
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
            createdAt: new Date().toISOString(),
          },
          {
            id: "rival-el-martillo",
            name: "Tomás Ríos",
            nickname: "El Martillo",
            weightClass: "Medio",
            fuerza: 72,
            agilidad: 52,
            vitalidad: 60,
            style: "fajador",
            wins: 8,
            losses: 2,
            draws: 0,
            isRival: true,
            createdAt: new Date().toISOString(),
          },
        ],
        events: [],
        updatedAt: new Date().toISOString(),
      }),
    );
    useManagerStore.getState().loadForUid("uid-old-eco");
    const b = boxerNow("b-old");
    expect(b.money).toBe(economyConfig.money.initialBalance);
    expect(b.popularity).toBe(economyConfig.popularity.initial);
    expect(b.lastFightDate).toBe("2026-06-01");
    const rival = boxerNow("rival-el-martillo");
    expect(rival.popularity).toBeGreaterThan(economyConfig.popularity.initial);
    expect(rival.money).toBe(0);
  });

  it("el saldo se persiste por uid", () => {
    const b = setup();
    useManagerStore.getState().trainBoxer(b.id, [
      { sessions: [{ type: "pesas" }] },
    ]);
    const money = boxerNow(b.id).money;
    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-eco");
    expect(boxerNow(b.id).money).toBe(money);
  });
});

describe("costo de entrenamiento", () => {
  it("las sesiones de pago descuentan el saldo", () => {
    const b = setup();
    const res = useManagerStore.getState().trainBoxer(b.id, [
      { sessions: [{ type: "sparring" }, { type: "pesas" }] },
    ]);
    expect(res.ok).toBe(true);
    expect(boxerNow(b.id).money).toBe(
      b.money - sessionCost({ type: "sparring" }) - sessionCost({ type: "pesas" }),
    );
  });

  it("sin dinero rechaza lo de pago y no cambia nada, pero lo gratis siempre se puede", () => {
    const b = setup();
    useManagerStore.setState({
      boxers: useManagerStore
        .getState()
        .boxers.map((x) => (x.id === b.id ? { ...x, money: 10 } : x)),
    });
    const bad = useManagerStore.getState().trainBoxer(b.id, [
      { sessions: [{ type: "sparring" }] },
    ]);
    expect(bad.ok).toBe(false);
    expect(useManagerStore.getState().gameDate).toBe(START);
    expect(boxerNow(b.id).money).toBe(10);

    const free = useManagerStore.getState().trainBoxer(b.id, [
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }, { type: "cuerda" }] },
      { sessions: [{ type: "sombra", target: { kind: "stance", id: "orthodox" } }, { type: "descanso" }] },
    ]);
    expect(free.ok).toBe(true);
    expect(boxerNow(b.id).money).toBe(10);
  });
});

describe("premio y popularidad de la pelea", () => {
  it("una victoria paga premio, sube la popularidad y guarda el resumen", () => {
    const b = setup();
    const ev = fight(b.id, "2026-03-10");
    useManagerStore.getState().finishEvent(ev.id, {
      outcome: "win",
      summary: "ok",
      finishedAt: "x",
    });
    const after = boxerNow(b.id);
    const eco = useManagerStore.getState().getEvent(ev.id)!.result!.economy!;
    expect(eco.prize.amount).toBeGreaterThan(0);
    expect(after.money).toBe(b.money + eco.totalIncome);
    expect(after.popularity).toBeGreaterThan(b.popularity);
    expect(after.lastFightDate).toBe("2026-03-10");
    expect(after.wins).toBe(1);
  });

  it("el perdedor cobra una fracción y la popularidad baja sin pasar de cero", () => {
    const b = setup();
    const win = fight(b.id, "2026-03-10");
    useManagerStore.getState().finishEvent(win.id, { outcome: "win", summary: "", finishedAt: "x" });
    const winPrize = useManagerStore.getState().getEvent(win.id)!.result!.economy!.prize.amount;
    const loss = fight(b.id, "2026-03-20");
    useManagerStore.getState().finishEvent(loss.id, { outcome: "loss", summary: "", finishedAt: "x" });
    const eco = useManagerStore.getState().getEvent(loss.id)!.result!.economy!;
    expect(eco.prize.amount).toBeGreaterThan(0);
    expect(eco.prize.amount).toBeLessThan(winPrize);
    expect(eco.popularityDelta).toBeLessThan(0);
    expect(boxerNow(b.id).popularity).toBeGreaterThanOrEqual(0);
  });

  it("el KO da más popularidad que la decisión", () => {
    const b = setup();
    const a = fight(b.id, "2026-03-10");
    useManagerStore.getState().finishEvent(a.id, { outcome: "win", method: "ko", summary: "", finishedAt: "x" });
    const ko = useManagerStore.getState().getEvent(a.id)!.result!.economy!;
    setup();
    const c = fight(boxerNow(useManagerStore.getState().roster()[0]!.id).id, "2026-03-10");
    useManagerStore.getState().finishEvent(c.id, { outcome: "win", summary: "", finishedAt: "x" });
    const dec = useManagerStore.getState().getEvent(c.id)!.result!.economy!;
    expect(ko.popularityDelta).toBeGreaterThan(dec.popularityDelta);
    expect(ko.prize.amount).toBeGreaterThan(dec.prize.amount);
  });

  it("el torneo de novatos paga premio fijo y suma popularidad extra", () => {
    const b = setup();
    const ev = fight(b.id, "2026-03-10", { specialEventId: "torneo_novatos" });
    expect(ev.specialEventId).toBe("torneo_novatos");
    expect(ev.rounds).toBe(3);
    useManagerStore.getState().finishEvent(ev.id, { outcome: "win", summary: "", finishedAt: "x" });
    const eco = useManagerStore.getState().getEvent(ev.id)!.result!.economy!;
    expect(eco.prize.fixed).toBe(true);
    expect(eco.prize.amount).toBe(500);
    expect(eco.popularityDelta).toBeGreaterThan(4);
  });

  it("terminar dos veces el mismo evento no paga dos veces", () => {
    const b = setup();
    const ev = fight(b.id, "2026-03-10");
    const result = { outcome: "win" as const, summary: "", finishedAt: "x" };
    useManagerStore.getState().finishEvent(ev.id, result);
    const money = boxerNow(b.id).money;
    useManagerStore.getState().finishEvent(ev.id, result);
    expect(boxerNow(b.id).money).toBe(money);
    expect(boxerNow(b.id).wins).toBe(1);
  });
});

describe("decaimiento por inactividad", () => {
  it("la popularidad baja poco a poco con los días sin pelear", () => {
    const b = setup();
    useManagerStore.setState({
      boxers: useManagerStore
        .getState()
        .boxers.map((x) => (x.id === b.id ? { ...x, popularity: 40 } : x)),
    });
    const days = Array.from({ length: 30 }, () => ({ sessions: [] }));
    useManagerStore.getState().trainBoxer(b.id, days);
    const p = boxerNow(b.id).popularity;
    expect(p).toBeLessThan(40);
    expect(p).toBeGreaterThan(30);
  });

  it("no decae dentro del periodo de gracia", () => {
    const b = setup();
    useManagerStore.getState().trainBoxer(b.id, [{ sessions: [] }, { sessions: [] }]);
    expect(boxerNow(b.id).popularity).toBe(b.popularity);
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
    const extra = store().sponsorOffersFor(b.id)[0];
    if (extra) expect(store().acceptSponsorOffer(b.id, extra.id).ok).toBe(false);
  });

  it("un contrato firmado cobra en la pelea y vence con los días", () => {
    const b = setup();
    const store = () => useManagerStore.getState();
    const offer = store().sponsorOffersFor(b.id)[0]!;
    const res = store().acceptSponsorOffer(b.id, offer.id);
    expect(res.ok).toBe(true);
    const ev = fight(b.id, "2026-03-05");
    store().finishEvent(ev.id, { outcome: "win", method: "ko", summary: "", finishedAt: "x" });
    const eco = store().getEvent(ev.id)!.result!.economy!;
    expect(eco.sponsorPayouts).toHaveLength(1);
    expect(eco.sponsorPayouts[0]!.paid).toBe(true);
    expect(eco.totalIncome).toBe(eco.prize.amount + offer.payPerFight);
    expect(boxerNow(b.id).sponsorship.contracts[0]!.fightsPaid).toBe(1);

    const long = Array.from({ length: 30 }, () => ({ sessions: [] }));
    for (let i = 0; i < 6; i++) store().trainBoxer(b.id, long);
    expect(boxerNow(b.id).sponsorship.contracts).toHaveLength(0);
    expect(boxerNow(b.id).sponsorship.ended).toHaveLength(1);
  });

  it("el dinero nunca queda negativo", () => {
    const b = setup();
    for (let i = 0; i < 10; i++) {
      useManagerStore.getState().trainBoxer(b.id, [
        { sessions: [{ type: "sparring" }, { type: "defensivo" }] },
      ]);
    }
    expect(boxerNow(b.id).money).toBeGreaterThanOrEqual(0);
  });
});
