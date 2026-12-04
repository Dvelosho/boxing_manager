import { describe, expect, it } from "vitest";
import {
  addMail,
  advanceOffice,
  alertMailId,
  answerOffer,
  emptyMailbox,
  fightMail,
  mailConfig,
  markRead,
  offerMail,
  releaseBoxer,
  openOffers,
  reportMail,
  seedOffers,
  syncAlerts,
  trainMail,
  unreadCount,
  type Office,
  type OfficeContext,
} from "../src/mail.js";
import {
  emptySponsorship,
  getBrand,
  isDropDay,
  offerExpiry,
  type SponsorCandidate,
  type SponsorOffer,
} from "../src/sponsors.js";
import type { GymAlert, WeeklyReport } from "../src/gym.js";
import { addDays } from "../src/training.js";

const GYM = "gym-1";

const star: SponsorCandidate = {
  id: "b1",
  name: "Sofía Vega",
  popularity: 5,
  stats: { fuerza: 60, agilidad: 72, vitalidad: 60 },
  style: "estilista",
  wins: 0,
  lastFightDate: "2026-03-01",
};

const ctx: OfficeContext = { gymId: GYM, seedKey: GYM, roster: [star], gymPopularity: 0 };

function office(): Office {
  return { sponsorship: emptySponsorship(), mailbox: emptyMailbox() };
}

function offer(brandId: string, arrivedOn = "2026-03-02"): SponsorOffer {
  const b = getBrand(brandId)!;
  return {
    id: `oferta:${GYM}:${brandId}:${arrivedOn}`,
    kind: "nueva",
    gymId: GYM,
    boxerId: "b1",
    boxerName: "Sofía Vega",
    reason: { text: "por ser energético", body: "..." },
    brandId,
    brandName: b.name,
    tier: b.tier,
    payPerFight: 80,
    durationDays: b.durationDays,
    conditions: b.conditions,
    benefits: b.benefits,
    arrivedOn,
    expiresOn: offerExpiry(arrivedOn),
  };
}

function withOffer(o = offer("energetica_real")): Office {
  return { ...office(), mailbox: addMail(emptyMailbox(), [offerMail(o)]) };
}

const report = (weekEnd: string): WeeklyReport => ({
  weekStart: addDays(weekEnd, -7),
  weekEnd,
  income: 0,
  expenses: 100,
  net: -100,
  balanceStart: 1000,
  balanceEnd: 900,
  lines: [],
  debtWeeks: 0,
  penaltiesActive: false,
  gymPopularityPenalty: 0,
  warnings: [],
  departures: [],
});

describe("buzón", () => {
  it("no duplica correos con el mismo id y ordena del más nuevo al más viejo", () => {
    let box = addMail(emptyMailbox(), [reportMail(report("2026-03-09"), GYM)]);
    box = addMail(box, [reportMail(report("2026-03-09"), GYM), reportMail(report("2026-03-16"), GYM)]);
    expect(box.items.map((m) => m.date)).toEqual(["2026-03-16", "2026-03-09"]);
  });

  it("cuenta y marca los no leídos por gym", () => {
    let box = addMail(emptyMailbox(), [reportMail(report("2026-03-09"), GYM), reportMail(report("2026-03-09"), "otro")]);
    expect(unreadCount(box, GYM)).toBe(1);
    box = markRead(box, box.items.find((m) => m.gymId === GYM)!.id);
    expect(unreadCount(box, GYM)).toBe(0);
  });

  it("al llenarse borra los correos más viejos pero nunca una oferta abierta", () => {
    let box = addMail(emptyMailbox(), [offerMail(offer("kiosco_don_lalo", "2020-01-01"))]);
    const reports = Array.from({ length: mailConfig.maxItems + 5 }, (_, i) =>
      reportMail(report(addDays("2026-01-01", i * 7)), GYM),
    );
    box = addMail(box, reports);
    expect(box.items).toHaveLength(mailConfig.maxItems);
    expect(openOffers(box, GYM)).toHaveLength(1);
  });

  it("cada aviso llega una vez por semana (no se duplica al recalcular)", () => {
    const alert: GymAlert = { kind: "deuda", debt: 120, graceClosesLeft: 0 };
    const c = { gymId: GYM, date: "2026-03-10", weekStart: "2026-03-09" };
    let box = syncAlerts(emptyMailbox(), [alert], c);
    box = syncAlerts(box, [alert], { ...c, date: "2026-03-12" });
    expect(box.items).toHaveLength(1);
    box = syncAlerts(box, [alert], { ...c, date: "2026-03-16", weekStart: "2026-03-16" });
    expect(box.items).toHaveLength(2);
    const leave: GymAlert = { kind: "salida", boxerId: "b1", boxerName: "Sofía", reasons: [], weeksLeft: 2 };
    expect(alertMailId(leave, c)).toContain("b1");
  });
});

describe("ofertas por correo", () => {
  it("llegan como correo de la marca y expiran a los 3 días si no se leen", () => {
    let o = office();
    let day = "2026-03-01";
    while (openOffers(o.mailbox, GYM).length === 0) {
      const next = addDays(day, 1);
      o = advanceOffice(o, day, next, ctx);
      day = next;
    }
    const mail = openOffers(o.mailbox, GYM)[0]!;
    expect(isDropDay(mail.date)).toBe(true);
    expect(mail.offer.boxerName).toBe("Sofía Vega");
    const last = mail.offer.expiresOn;
    expect(last).toBe(addDays(mail.date, 2));
    const stillOpen = advanceOffice(o, day, last, ctx);
    expect(openOffers(stillOpen.mailbox, GYM).some((m) => m.id === mail.id)).toBe(true);
    const gone = advanceOffice(o, day, addDays(last, 1), ctx);
    expect(gone.mailbox.items.some((m) => m.id === mail.id)).toBe(false);
    expect(gone.sponsorship.history).toHaveLength(0);
  });

  it("una oferta leída que expira queda archivada como expirada", () => {
    let o = withOffer();
    o = { ...o, mailbox: markRead(o.mailbox, o.mailbox.items[0]!.id) };
    const after = advanceOffice(o, "2026-03-02", "2026-03-05", { ...ctx, roster: [] });
    expect(after.sponsorship.history[0]).toMatchObject({ brandName: "Energética Real", outcome: "sin-boxeador" });
    const expired = advanceOffice(o, "2026-03-02", "2026-03-05", ctx);
    expect(expired.sponsorship.history[0]?.outcome).toBe("expirada");
  });

  it("es determinista y no depende de avanzar de a un día o de golpe", () => {
    const whole = advanceOffice(office(), "2026-03-01", "2026-03-20", ctx);
    let split = office();
    for (let d = "2026-03-01"; d < "2026-03-20"; d = addDays(d, 1)) {
      split = advanceOffice(split, d, addDays(d, 1), ctx);
    }
    expect(openOffers(split.mailbox, GYM).map((m) => m.id)).toEqual(
      openOffers(whole.mailbox, GYM).map((m) => m.id),
    );
    expect(advanceOffice(office(), "2026-03-01", "2026-03-20", ctx)).toEqual(whole);
  });

  it("aceptar firma el contrato del gym y deja la respuesta en el correo", () => {
    const o = withOffer();
    const res = answerOffer(o, o.mailbox.items[0]!.id, true, "2026-03-03", ["b1"]);
    if (!res.ok) throw new Error(res.reason);
    expect(res.contract).toMatchObject({ gymId: GYM, brandName: "Energética Real", boxerId: "b1" });
    expect(res.office.mailbox.items[0]).toMatchObject({ status: "aceptada", read: true });
    expect(openOffers(res.office.mailbox, GYM)).toHaveLength(0);
    expect(answerOffer(res.office, o.mailbox.items[0]!.id, true, "2026-03-03", ["b1"]).ok).toBe(false);
  });

  it("rechazar la archiva en el historial de patrocinadores", () => {
    const o = withOffer();
    const res = answerOffer(o, o.mailbox.items[0]!.id, false, "2026-03-03", ["b1"]);
    if (!res.ok) throw new Error(res.reason);
    expect(res.office.sponsorship.history[0]?.outcome).toBe("rechazada");
    expect(res.office.mailbox.items[0]).toMatchObject({ status: "rechazada" });
  });

  it("una partida migrada recibe una oferta el mismo día, sea o no día de llegada", () => {
    for (const d of ["2026-03-01", "2026-03-02", "2026-03-03", "2026-03-04"]) {
      const seeded = seedOffers(office(), d, ctx);
      expect(openOffers(seeded.mailbox, GYM)).toHaveLength(1);
      expect(openOffers(seeded.mailbox, GYM)[0]?.offer.arrivedOn).toBe(d);
    }
  });
});

describe("renovación por correo", () => {
  function signedOffice(): Office {
    const o = withOffer();
    const res = answerOffer(o, o.mailbox.items[0]!.id, true, "2026-03-02", ["b1"]);
    if (!res.ok) throw new Error(res.reason);
    return res.office;
  }

  it("llega un correo de renovación antes del final; aceptarlo extiende el contrato", () => {
    const o = advanceOffice(signedOffice(), "2026-03-02", "2026-03-06", { ...ctx, roster: [star] });
    const renewal = openOffers(o.mailbox, GYM).find((m) => m.offer.kind === "renovacion")!;
    expect(renewal.offer).toMatchObject({ brandName: "Energética Real", expiresOn: "2026-03-08" });
    const res = answerOffer(o, renewal.id, true, "2026-03-07", ["b1"]);
    if (!res.ok) throw new Error(res.reason);
    expect(res.office.sponsorship.contracts[0]).toMatchObject({ expiresOn: "2026-03-15", renewals: 1 });
    const later = advanceOffice(res.office, "2026-03-07", "2026-03-10", ctx);
    expect(later.sponsorship.contracts).toHaveLength(1);
  });

  it("sin respuesta el contrato termina, se archiva y llega un correo de fin", () => {
    const o = advanceOffice(signedOffice(), "2026-03-02", "2026-03-09", ctx);
    expect(o.sponsorship.contracts).toHaveLength(0);
    expect(o.sponsorship.history[0]).toMatchObject({ outcome: "finalizado", brandName: "Energética Real" });
    expect(o.mailbox.items.some((m) => m.kind === "contrato" && m.entry.outcome === "finalizado")).toBe(true);
    expect(o.mailbox.items.some((m) => m.kind === "oferta" && m.offer.kind === "renovacion")).toBe(false);
  });
});

describe("releaseBoxer", () => {
  function withContract(): Office {
    const res = answerOffer(withOffer(), `oferta:${GYM}:energetica_real:2026-03-02`, true, "2026-03-03", ["b1"]);
    if (!res.ok) throw new Error(res.reason);
    return res.office;
  }

  it("ends his contracts without penalty and records them in the history", () => {
    const o = withContract();
    expect(o.sponsorship.contracts).toHaveLength(1);
    const out = releaseBoxer(o, { id: "b1", name: "Sofía Vega" }, "despedido", "2026-03-10", GYM);
    expect(out.sponsorship.contracts).toHaveLength(0);
    expect(out.sponsorship.history.at(-1)).toMatchObject({ boxerId: "b1", outcome: "sin-boxeador" });
    const mail = out.mailbox.items.find((m) => m.kind === "baja");
    expect(mail).toMatchObject({ kind: "baja", read: false, gymId: GYM });
    if (mail?.kind !== "baja") throw new Error("missing baja mail");
    expect(mail.departure.endedContracts.map((c) => c.brandName)).toEqual([
      getBrand("energetica_real")!.name,
    ]);
    expect(mail.departure.reason).toBe("despedido");
  });

  it("deletes his pending offers but keeps answered ones and other boxers' offers", () => {
    const answered = withContract();
    const other: SponsorOffer = { ...offer("energetica_real", "2026-03-04"), boxerId: "b2", boxerName: "Otra" };
    const mine = offer("energetica_real", "2026-03-05");
    const o: Office = {
      ...answered,
      mailbox: addMail(answered.mailbox, [offerMail(mine), offerMail(other)]),
    };
    const out = releaseBoxer(o, { id: "b1", name: "Sofía Vega" }, "despedido", "2026-03-10", GYM);
    const offers = out.mailbox.items.filter((m) => m.kind === "oferta");
    expect(offers.map((m) => (m.kind === "oferta" ? m.offer.id : ""))).toContain(other.id);
    expect(offers.some((m) => m.kind === "oferta" && m.status === "pendiente" && m.offer.boxerId === "b1")).toBe(false);
    expect(offers.some((m) => m.kind === "oferta" && m.status === "aceptada")).toBe(true);
    const baja = out.mailbox.items.find((m) => m.kind === "baja");
    expect(baja?.kind === "baja" && baja.departure.deletedOffers).toBe(1);
  });

  it("only touches the gym's own records and notifies even with nothing to cancel", () => {
    const o = withContract();
    const elsewhere = releaseBoxer(o, { id: "b1", name: "Sofía Vega" }, "despedido", "2026-03-10", "otro-gym");
    expect(elsewhere.sponsorship.contracts).toHaveLength(1);
    const empty = releaseBoxer(office(), { id: "zz", name: "Nadie" }, "salida", "2026-03-10", GYM);
    const baja = empty.mailbox.items.find((m) => m.kind === "baja");
    expect(baja?.kind === "baja" && baja.departure).toMatchObject({ endedContracts: [], deletedOffers: 0 });
  });

  it("is idempotent for the same boxer and date", () => {
    const once = releaseBoxer(withContract(), { id: "b1", name: "Sofía Vega" }, "despedido", "2026-03-10", GYM);
    const twice = releaseBoxer(once, { id: "b1", name: "Sofía Vega" }, "despedido", "2026-03-10", GYM);
    expect(twice.mailbox.items.filter((m) => m.kind === "baja")).toHaveLength(1);
  });
});

describe("fight and training report mails", () => {
  it("builds a pelea mail with dealt/taken blocks", () => {
    const mail = fightMail(
      {
        eventId: "ev1",
        boxerId: "b1",
        boxerName: "Sofía",
        rivalName: "Rival",
        summary: "Victoria por decisión",
        dealt: [{ moveId: "jab", damage: 12.5 }],
        taken: [{ moveId: "cross", damage: 8 }],
      },
      GYM,
      "2026-06-01",
    );
    expect(mail.kind).toBe("pelea");
    expect(mail.id).toBe(`pelea:${GYM}:ev1`);
    expect(mail.report.dealt[0]?.damage).toBe(12.5);
  });

  it("builds an entreno mail with numeric deltas", () => {
    const mail = trainMail(
      {
        body: "Sofía: saco · jab 20→22 (+2)",
        localDate: "2026-06-02",
        gameDate: "2026-06-10",
        boxers: [
          {
            boxerId: "b1",
            boxerName: "Sofía",
            sessions: ["Saco · Jab"],
            skillDeltas: [{ id: "jab", from: 20, to: 22 }],
            statDeltas: [],
            aptitudeDeltas: [],
          },
        ],
      },
      GYM,
      "2026-06-10",
    );
    expect(mail.kind).toBe("entreno");
    expect(mail.id).toBe(`entreno:${GYM}:2026-06-02`);
    expect(mail.payload.boxers[0]?.skillDeltas[0]?.to).toBe(22);
  });
});
