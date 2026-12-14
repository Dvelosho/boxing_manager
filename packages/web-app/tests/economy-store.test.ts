import { describe, expect, it } from "vitest";
import { economyConfig } from "@boxing-manager/sim-core/career";
import {
  completeConstruction,
  fightSalary,
  gymConfig,
  initialGymState,
} from "@boxing-manager/sim-core/gym";
import { sponsorsConfig } from "@boxing-manager/sim-core/sponsors";
import { discountAmount, sessionCost } from "@boxing-manager/sim-core/training";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";
import { mailOffer } from "./helpers/sponsors";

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

/** Keep cash negative without triggering a new mafia loan (debt-system tests). */
function holdMafiaDebt(date = START) {
  useManagerStore.setState({
    story: {
      mafiaStatus: "active",
      offeredIds: [],
      buffs: [],
      mafia: {
        base: 600,
        phase: "cobro1",
        amountDue: 1200,
        dueDate: "2026-03-05",
        startedOn: date,
        mailId: `mafia:test:${date}`,
      },
    },
  });
}

function cash() {
  return useManagerStore.getState().gymState.cash;
}

/** Everything the gym has paid for food so far. */
function foodSpent() {
  return useManagerStore
    .getState()
    .gymState.ledger.filter((l) => l.kind === "comida")
    .reduce((n, l) => n + Math.abs(l.amount), 0);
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

/** Warnings that reached the mailbox. */
function avisos() {
  return useManagerStore
    .getState()
    .mailbox.items.flatMap((m) => (m.kind === "aviso" ? [m.alert] : []));
}

describe("caja del manager", () => {
  it("una partida nueva parte con la caja inicial; el boxeador no tiene dinero propio", () => {
    const b = setup();
    expect(cash()).toBe(gymConfig.cash.initial);
    expect(b).not.toHaveProperty("money");
    expect(b.popularity).toBe(economyConfig.popularity.initial);
    expect(b.lastFightDate).toBe(START);
    expect(b).not.toHaveProperty("sponsorship");
    expect(useManagerStore.getState().sponsorship).toEqual({
      contracts: [],
      history: [],
      lastManualSearchOn: null,
    });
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
    // Legacy default rival remaps onto the circuit set.
    expect(boxerNow("rival-el-martillo")).toBeUndefined();
    expect(boxerNow("rival-relampago")).not.toHaveProperty("money");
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
    expect(cash()).toBe(
      before - sessionCost({ type: "sparring" }) - sessionCost({ type: "pesas" }),
    );
    const lines = useManagerStore.getState().gymState.ledger;
    expect(lines.find((l) => l.kind === "entrenamiento")).toMatchObject({ boxerId: b.id });
    passDays(1);
    expect(foodSpent()).toBeGreaterThan(0);
  });

  it("sin dinero rechaza lo de pago, pero lo gratis siempre se puede (aun con deuda)", () => {
    const b = setup();
    setCash(10);
    const bad = useManagerStore.getState().trainBoxer(b.id, [{ sessions: [{ type: "sparring" }] }]);
    expect(bad.ok).toBe(false);
    expect(useManagerStore.getState().gameDate).toBe(START);
    expect(cash()).toBe(10);

    setCash(-500);
    holdMafiaDebt();
    const free = useManagerStore.getState().trainBoxer(b.id, [
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }, { type: "cuerda" }] },
      { sessions: [{ type: "sombra", target: { kind: "stance", id: "orthodox" } }, { type: "descanso" }] },
    ]);
    expect(free.ok).toBe(true);
    expect(cash()).toBe(-500);
  });

  it("entrenar nunca deja la caja en negativo", () => {
    const b = setup();
    holdMafiaDebt();
    const day = [{ sessions: [{ type: "sparring" as const }, { type: "defensivo" as const }] }];
    setCash(sessionCost({ type: "sparring" }) + sessionCost({ type: "defensivo" }));
    expect(useManagerStore.getState().trainBoxer(b.id, day).ok).toBe(true);
    expect(cash()).toBe(0);
    const afterFirst = cash();
    expect(useManagerStore.getState().trainBoxer(b.id, day).ok).toBe(false);
    expect(cash()).toBe(afterFirst);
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
    expect(foodSpent()).toBeGreaterThan(0);
    expect(cash()).toBe(before + result.economy!.totalIncome - foodSpent());
    expect(result.gym).toMatchObject({
      cashBefore: before - foodSpent(),
      cashAfter: before + result.economy!.totalIncome - foodSpent(),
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
    passDays(3);
    const loss = fight(b.id, "2026-03-08");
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
    const fightFood = foodSpent();
    const salary = useManagerStore.getState().getEvent(ev.id)!.result!.gym!.salary;
    passDays(5);
    expect(useManagerStore.getState().gameDate).toBe("2026-03-09");
    expect(useManagerStore.getState().gymState.reports).toHaveLength(1);
    const report = useManagerStore.getState().gymState.reports[0]!;
    const weekFood = report.lines
      .filter((l) => l.kind === "comida")
      .reduce((n, l) => n + Math.abs(l.amount), 0);
    expect(report.expenses).toBe(
      gymConfig.levels[0]!.upkeep + salary + weekFood,
    );
    expect(cash()).toBe(report.balanceEnd);
    expect(useManagerStore.getState().gymState.reports[0]).toEqual(report);
    const mail = useManagerStore.getState().mailbox.items.find((m) => m.kind === "informe");
    expect(mail).toMatchObject({ report, read: false });
  });

  it("con caja negativa avisa, da una semana de gracia y luego penaliza", () => {
    const b = setup();
    // Active mafia loan: cash can stay negative without a new bailout.
    holdMafiaDebt();
    setCash(20);
    passDays(7);
    expect(cash()).toBeLessThan(0);
    expect(avisos().map((a) => a.kind)).toContain("deuda");
    passDays(7);
    expect(avisos().map((a) => a.kind)).toContain("penalizacion");
    const again = avisos().length;
    useManagerStore.getState().readMail(useManagerStore.getState().mailbox.items[0]!.id);
    expect(avisos()).toHaveLength(again);
    setCash(1e6);
    expect(useManagerStore.getState().upgradeGymLevel().ok).toBe(false);
    expect(useManagerStore.getState().buyGymSlot().ok).toBe(false);
  });

  it("el primer saldo negativo dispara el préstamo mafioso", () => {
    const b = setup();
    setCash(20);
    passDays(7);
    expect(useManagerStore.getState().story.mafiaStatus).toBe("active");
    expect(cash()).toBe(500);
    expect(
      useManagerStore.getState().mailbox.items.some((m) => m.kind === "mafia"),
    ).toBe(true);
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
    expect(avisos().some((a) => a.kind === "salida")).toBe(true);
    passDays(7);
    expect(useManagerStore.getState().gymState.reports[0]!.warnings).toHaveLength(1);
    expect(useManagerStore.getState().gymState.reports[0]!.departures).toEqual([]);
    passDays(7);
    expect(useManagerStore.getState().gymState.reports[0]!.departures).toEqual([]);
    expect(avisos().some((a) => a.kind === "salida" && a.weeksLeft === 1)).toBe(true);
    passDays(7);
    expect(useManagerStore.getState().gymState.reports[0]!.departures.map((d) => d.boxerName)).toEqual(["Leo Díaz"]);
    expect(useManagerStore.getState().getBoxer(b.id)).toBeUndefined();
    expect(useManagerStore.getState().getEvent(pending.id)).toBeUndefined();
    const baja = useManagerStore.getState().mailbox.items.find((m) => m.kind === "baja");
    expect(baja).toMatchObject({ kind: "baja", read: false });
    expect(baja?.kind === "baja" && baja.departure).toMatchObject({
      boxerId: b.id,
      reason: "salida",
    });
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
    useManagerStore.setState({
      gymState: {
        ...store().gymState,
        popularity: gymConfig.shop.extraSlot.fameUnlock,
        cash: Math.max(store().gymState.cash, 5000),
        weekBalanceStart: Math.max(store().gymState.cash, 5000),
      },
    });
    store().addBoxer({ ...extra, name: "Dos" });
    expect(store().rosterFull()).toBe(true);
    expect(() => store().addBoxer({ ...extra, name: "Tres" })).toThrow(/cupos/);
    const before = cash();
    const slotPrice = gymConfig.shop.extraSlot.priceStep * 1;
    const bought = store().buyGymSlot();
    expect(bought.ok).toBe(true);
    expect(cash()).toBe(before - slotPrice);
    expect(store().rosterFull()).toBe(false);
    store().addBoxer({ ...extra, name: "Tres" });
    expect(store().roster()).toHaveLength(3);
  });

  it("subir de nivel cuesta lo indicado en el JSON y suma 2 cupos", () => {
    setup();
    setCash(10000);
    const res = useManagerStore.getState().upgradeGymLevel();
    expect(res).toEqual({ ok: true });
    const g = useManagerStore.getState().gymState;
    expect(g.level).toBe(1);
    expect(g.construction).toHaveLength(1);
    expect(g.construction[0]).toMatchObject({ kind: "gym", targetLevel: 2 });
    expect(g.cash).toBe(10000 - gymConfig.levels[1]!.upgradePrice);
    const readyOn = g.construction[0]!.readyOn;
    useManagerStore.setState({
      gymState: completeConstruction(g, readyOn),
      gameDate: readyOn,
    });
    expect(useManagerStore.getState().gymState.level).toBe(2);
  });

  it("sin dinero la tienda explica qué falta", () => {
    setup();
    setCash(5);
    const res = useManagerStore.getState().upgradeGymLevel();
    expect(res.ok).toBe(false);
    expect(!res.ok && res.reason).toMatch(/insuficiente/);
  });
});

describe("patrocinadores del gym", () => {
  const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));
  const store = () => useManagerStore.getState();

  it("la oferta llega al correo y al aceptarla el contrato es del gym", () => {
    const b = setup();
    const mail = mailOffer("kiosco_don_lalo", b);
    expect(store().unreadMail()).toBe(1);
    const res = store().answerOffer(mail.id, true);
    const [contract] = store().sponsorship.contracts;
    expect(contract).toMatchObject({
      gymId: store().gymId(),
      brandId: "kiosco_don_lalo",
      boxerId: b.id,
      boxerName: "Leo Díaz",
      signedOn: START,
    });
    expect(store().mailbox.items.find((m) => m.id === mail.id)).toMatchObject({
      status: "aceptada",
      read: true,
    });
    expect(store().answerOffer(mail.id, true).ok).toBe(false);
  });

  it("rechazar archiva la oferta en el historial", () => {
    const b = setup();
    const mail = mailOffer("kiosco_don_lalo", b);
    expect(store().answerOffer(mail.id, false).ok).toBe(true);
    expect(store().sponsorship.contracts).toEqual([]);
    expect(store().sponsorship.history[0]).toMatchObject({
      brandId: "kiosco_don_lalo",
      outcome: "rechazada",
    });
  });

  it("respeta el máximo de contratos activos del gym", () => {
    const b = setup();
    useManagerStore.setState({
      boxers: store().boxers.map((x) =>
        x.id === b.id
          ? {
              ...x,
              fuerza: 70,
              agilidad: 70,
              vitalidad: 70,
              // Fame slots: ≥20 → 2 sponsors on one boxer (gym L1 cap still 2).
              popularity: 25,
            }
          : x,
      ),
    });
    const strong = boxerNow(b.id);
    const mails = ["kiosco_don_lalo", "energetica_real", "guantes_el_puno"].map((id) =>
      mailOffer(id, strong),
    );
    const results = mails.map((m) => store().answerOffer(m.id, true).ok);
    expect(results).toEqual([true, true, false]);
    expect(store().sponsorship.contracts).toHaveLength(sponsorsConfig.maxActiveContracts);
  });

  it("el pago va a la caja del manager y el contrato termina al cumplir su duración", () => {
    const b = setup();
    const mail = mailOffer("kiosco_don_lalo", b);
    store().answerOffer(mail.id, true);
    const before = cash();
    const ev = fight(b.id, "2026-03-05");
    store().finishEvent(ev.id, { outcome: "win", summary: "", finishedAt: "x" });
    const eco = store().getEvent(ev.id)!.result!.economy!;
    expect(eco.sponsorPayouts[0]).toMatchObject({ brandName: "Kiosco Don Lalo", paid: true });
    expect(eco.totalIncome).toBe(eco.prize.amount + mail.offer.payPerFight);
    expect(cash()).toBe(before + eco.totalIncome - foodSpent());

    setCash(1e6);
    passDays(7);
    expect(store().sponsorship.contracts).toHaveLength(0);
    expect(store().sponsorship.history[0]).toMatchObject({
      brandId: "kiosco_don_lalo",
      outcome: "finalizado",
      totalEarned: mail.offer.payPerFight,
    });
    expect(store().mailbox.items.some((m) => m.kind === "contrato")).toBe(true);
  });

  it("antes de terminar llega la renovación al correo y Renovar extiende el contrato", () => {
    const b = setup();
    store().answerOffer(mailOffer("kiosco_don_lalo", b).id, true);
    const contract = store().sponsorship.contracts[0]!;
    expect(store().renewContract(contract.id).ok).toBe(false);
    passDays(4);
    const renewal = store().mailbox.items.find(
      (m) => m.kind === "oferta" && m.offer.kind === "renovacion",
    );
    expect(renewal).toBeDefined();
    expect(store().renewContract(contract.id).ok).toBe(true);
    expect(store().sponsorship.contracts[0]).toMatchObject({
      id: contract.id,
      renewals: 1,
      expiresOn: "2026-03-15",
    });
  });

  it("un sponsor de entrenamiento paga su parte de las sesiones de pago", () => {
    const b = setup();
    useManagerStore.setState({
      boxers: store().boxers.map((x) => (x.id === b.id ? { ...x, agilidad: 70 } : x)),
    });
    store().answerOffer(mailOffer("energetica_real", boxerNow(b.id)).id, true);
    const price = sessionCost({ type: "sparring" });
    const before = cash();
    const res = store().trainBoxer(b.id, [{ sessions: [{ type: "sparring" }] }]);
    expect(res.report.costBreakdown.discount).toMatchObject({
      label: "Energética Real",
      pct: 0.5,
    });
    expect(cash()).toBe(before - (price - discountAmount(price, 0.5)) - foodSpent());
    expect(store().gymState.ledger.find((l) => l.kind === "entrenamiento")!.label).toMatch(
      /Energética Real cubre 50%/,
    );
  });

  it("una oferta sin responder se borra a los 3 días; si la leíste queda en el historial", () => {
    const b = setup();
    const unread = mailOffer("kiosco_don_lalo", b);
    const seen = mailOffer("taller_mecanico_sur", { ...b, vitalidad: 60 });
    store().readMail(seen.id);
    passDays(2);
    expect(store().mailbox.items.some((m) => m.id === unread.id)).toBe(true);
    passDays(1);
    expect(store().mailbox.items.some((m) => m.id === unread.id)).toBe(false);
    expect(store().mailbox.items.some((m) => m.id === seen.id)).toBe(false);
    expect(store().sponsorship.history.map((h) => [h.brandId, h.outcome])).toEqual([
      ["taller_mecanico_sur", "expirada"],
    ]);
  });

  it("las marcas escriben solas cada pocos días y nunca queda una oferta vencida", () => {
    const b = setup();
    setCash(1e6);
    let seen = 0;
    for (let i = 0; i < 6; i++) {
      passDays(3);
      const open = store().mailbox.items.filter(
        (m) => m.kind === "oferta" && m.status === "pendiente",
      );
      seen += open.length;
      for (const m of open) {
        if (m.kind === "oferta") expect(m.offer.expiresOn >= store().gameDate).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(0);
  });
});

describe("migración de patrocinios y avisos", () => {
  it("los contratos por boxeador pasan al gym y se siembran ofertas y avisos en el correo", () => {
    localStorage.clear();
    useManagerStore.getState().clear();
    const contract = {
      id: "kiosco_don_lalo:2026-05-28",
      brandId: "kiosco_don_lalo",
      brandName: "Kiosco Don Lalo",
      tier: "local",
      payPerFight: 120,
      conditions: [{ type: "win" }],
      signedOn: "2026-05-28",
      expiresOn: "2026-06-10",
      fightsPaid: 1,
      fightsUnpaid: 0,
      totalEarned: 120,
    };
    localStorage.setItem(
      "bm-manager-v1:uid-spons",
      JSON.stringify({
        version: 1,
        uid: "uid-spons",
        gym: { id: "gym-1", name: "Club Sur", city: "Valparaíso", country: "Chile" },
        gameDate: "2026-06-01",
        boxers: [
          {
            id: "a",
            name: "Ana Paz",
            nickname: "",
            weightClass: "Ligero",
            fuerza: 40,
            agilidad: 70,
            vitalidad: 40,
            style: "estilista",
            wins: 1,
            losses: 0,
            draws: 0,
            isRival: false,
            createdAt: "2026-01-01T00:00:00.000Z",
            popularity: 12,
            lastFightDate: "2026-05-30",
            sponsorship: {
              contracts: [contract],
              ended: [
                {
                  brandId: "taller_mecanico_sur",
                  brandName: "Taller Mecánico Sur",
                  tier: "local",
                  reason: "vencido",
                  date: "2026-05-20",
                  totalEarned: 90,
                },
              ],
            },
          },
        ],
        events: [],
        gymState: {
          ...initialGymState("2026-05-25"),
          cash: -50,
          debtWeeks: 1,
        },
        updatedAt: "2026-06-01T00:00:00.000Z",
      }),
    );
    useManagerStore.getState().loadForUid("uid-spons");
    const s = useManagerStore.getState();
    expect(s.getBoxer("a")).not.toHaveProperty("sponsorship");
    expect(s.sponsorship.contracts).toEqual([
      expect.objectContaining({
        gymId: "gym-1",
        boxerId: "a",
        brandId: "kiosco_don_lalo",
        expiresOn: "2026-06-10",
        totalEarned: 120,
      }),
    ]);
    expect(s.sponsorship.history[0]).toMatchObject({
      brandId: "taller_mecanico_sur",
      outcome: "finalizado",
    });
    const kinds = s.mailbox.items.map((m) => m.kind);
    expect(kinds).toContain("oferta");
    expect(kinds).toContain("aviso");
    expect(s.mailbox.items.every((m) => m.gymId === "gym-1")).toBe(true);

    const before = s.mailbox.items.length;
    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-spons");
    expect(useManagerStore.getState().mailbox.items).toHaveLength(before);
    expect(useManagerStore.getState().sponsorship.contracts).toHaveLength(1);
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
    passDays(30);
    const p = boxerNow(b.id).popularity;
    expect(p).toBeLessThan(30);
    expect(p).toBeGreaterThan(20);
  });

  it("no decae dentro del periodo de gracia", () => {
    const b = setup();
    passDays(2);
    expect(boxerNow(b.id).popularity).toBe(b.popularity);
  });
});
