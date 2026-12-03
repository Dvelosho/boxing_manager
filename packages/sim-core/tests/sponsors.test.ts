import { describe, expect, it } from "vitest";
import {
  acceptOffer,
  daysToAnswer,
  declineOffer,
  dropOffers,
  emptySponsorship,
  foodSponsor,
  getBrand,
  isDropDay,
  isTierUnlocked,
  migrateSponsorship,
  offerExpiry,
  offerReason,
  openDropDays,
  renewalOpensOn,
  settleContracts,
  sponsorStaff,
  sponsorsConfig,
  trainingSponsor,
  updateContracts,
  type OfferDropInput,
  type SponsorCandidate,
  type SponsorContract,
  type SponsorOffer,
} from "../src/sponsors.js";
import { addDays } from "../src/training.js";

const GYM = "gym-1";

function boxer(over: Partial<SponsorCandidate> = {}): SponsorCandidate {
  return {
    id: "b1",
    name: "Sofía Vega",
    popularity: 5,
    stats: { fuerza: 45, agilidad: 45, vitalidad: 45 },
    style: "estilista",
    wins: 0,
    lastFightDate: "2026-03-01",
    ...over,
  };
}

function offerFor(brandId: string, over: Partial<SponsorOffer> = {}): SponsorOffer {
  const brand = getBrand(brandId)!;
  return {
    id: `oferta:${GYM}:${brandId}:2026-03-02`,
    kind: "nueva",
    gymId: GYM,
    boxerId: "b1",
    boxerName: "Sofía Vega",
    reason: { text: "por algo", body: "..." },
    brandId,
    brandName: brand.name,
    tier: brand.tier,
    payPerFight: 100,
    durationDays: brand.durationDays,
    conditions: brand.conditions,
    benefits: brand.benefits,
    arrivedOn: "2026-03-02",
    expiresOn: offerExpiry("2026-03-02"),
    ...over,
  };
}

function signed(brandId: string, date = "2026-03-02"): SponsorContract {
  const res = acceptOffer(emptySponsorship(), offerFor(brandId), date, ["b1"]);
  if (!res.ok || !res.contract) throw new Error("no firmó");
  return res.contract;
}

const drop = (over: Partial<OfferDropInput> = {}): OfferDropInput => ({
  seedKey: GYM,
  gymId: GYM,
  date: "2026-03-02",
  roster: [boxer({ stats: { fuerza: 60, agilidad: 70, vitalidad: 60 } })],
  gymPopularity: 0,
  contracts: [],
  pending: [],
  ...over,
});

function dropDaysFrom(date: string, n: number): string[] {
  const out: string[] = [];
  for (let d = date; out.length < n; d = addDays(d, 1)) if (isDropDay(d)) out.push(d);
  return out;
}

describe("motivo de la oferta", () => {
  it("Energética Real busca al boxeador ágil por ser energético", () => {
    const brand = getBrand("energetica_real")!;
    const reason = offerReason(brand, boxer({ stats: { fuerza: 40, agilidad: 70, vitalidad: 40 } }));
    expect(reason?.text).toBe("por ser energético");
    expect(reason?.body).toContain("Sofía Vega");
    expect(reason?.body).toContain("(70)");
  });

  it("sin el stat no hay motivo, y la marca prueba sus otros motivos en orden", () => {
    const brand = getBrand("energetica_real")!;
    expect(offerReason(brand, boxer())).toBeNull();
    const tough = offerReason(brand, boxer({ stats: { fuerza: 40, agilidad: 40, vitalidad: 65 } }));
    expect(tough?.text).toBe("por su aguante");
  });

  it("hay motivos por estilo, récord y popularidad", () => {
    expect(offerReason(getBrand("guantes_el_puno")!, boxer({ style: "fajador" }))?.text).toBe(
      "por su estilo fajador",
    );
    expect(offerReason(getBrand("clinica_movimiento")!, boxer({ wins: 3 }))?.body).toContain("3 victorias");
    expect(offerReason(getBrand("radio_ring")!, boxer({ popularity: 25 }))?.text).toBe(
      "porque suena en la radio",
    );
    expect(offerReason(getBrand("kiosco_don_lalo")!, boxer())).not.toBeNull();
  });

  it("toda marca del JSON tiene al menos un motivo y su nivel existe", () => {
    for (const b of sponsorsConfig.brands) {
      expect(b.reasons.length).toBeGreaterThan(0);
      expect(isTierUnlocked(b.tier, 100)).toBe(true);
    }
  });
});

describe("llegada de ofertas", () => {
  it("son deterministas y nombran al boxeador que atrajo a la marca", () => {
    const days = dropDaysFrom("2026-03-01", 12);
    const all = days.flatMap((date) => dropOffers(drop({ date })));
    expect(all.length).toBeGreaterThan(0);
    expect(days.flatMap((date) => dropOffers(drop({ date })))).toEqual(all);
    for (const o of all) {
      expect(o.boxerId).toBe("b1");
      expect(o.gymId).toBe(GYM);
      expect(o.reason.text.length).toBeGreaterThan(0);
      const brand = getBrand(o.brandId)!;
      expect(o.payPerFight).toBeGreaterThanOrEqual(brand.pay[0] - sponsorsConfig.payStep);
      expect(o.payPerFight).toBeLessThanOrEqual(brand.pay[1] + sponsorsConfig.payStep);
      expect(o.durationDays).toBe(brand.durationDays);
    }
  });

  it("solo marcas de niveles desbloqueados por el boxeador o el gym", () => {
    const days = dropDaysFrom("2026-03-01", 20);
    const low = days.flatMap((date) => dropOffers(drop({ date })));
    expect(low.every((o) => o.tier === "local")).toBe(true);
    const famous = days.flatMap((date) => dropOffers(drop({ date, gymPopularity: 100 })));
    expect(famous.some((o) => o.tier !== "local")).toBe(true);
  });

  it("no repite una marca con contrato o con oferta pendiente y respeta el máximo pendiente", () => {
    const days = dropDaysFrom("2026-03-01", 30);
    const contract = signed("energetica_real");
    for (const date of days) {
      expect(dropOffers(drop({ date, contracts: [contract] })).some((o) => o.brandId === "energetica_real")).toBe(false);
      expect(
        dropOffers(drop({ date, pending: [offerFor("energetica_real")] })).some(
          (o) => o.brandId === "energetica_real",
        ),
      ).toBe(false);
    }
    const full = Array.from({ length: sponsorsConfig.offers.maxPending }, (_, i) =>
      offerFor("kiosco_don_lalo", { id: `p${i}` }),
    );
    expect(days.flatMap((date) => dropOffers(drop({ date, pending: full })))).toEqual([]);
  });

  it("solo cuentan los días de llegada cuya oferta sigue abierta al final del avance", () => {
    const [d0, d1] = dropDaysFrom("2026-03-01", 2) as [string, string];
    expect(openDropDays(addDays(d0, -1), d0)).toEqual([d0]);
    expect(openDropDays(addDays(d0, -1), addDays(d1, 1))).toEqual([d1]);
    expect(openDropDays(d0, d0)).toEqual([]);
  });
});

describe("expiración de ofertas", () => {
  it("hay 3 días de juego para responder; al cuarto se borra", () => {
    expect(sponsorsConfig.offers.expiryDays).toBe(3);
    const o = offerFor("kiosco_don_lalo");
    expect(o.expiresOn).toBe("2026-03-04");
    expect(daysToAnswer(o.expiresOn, "2026-03-02")).toBe(3);
    expect(daysToAnswer(o.expiresOn, "2026-03-04")).toBe(1);
    expect(daysToAnswer(o.expiresOn, "2026-03-05")).toBe(0);
    expect(acceptOffer(emptySponsorship(), o, "2026-03-04", ["b1"]).ok).toBe(true);
  });

  it("no se puede aceptar una oferta vencida (el correo la borra, ver mail.test)", () => {
    const res = acceptOffer(emptySponsorship(), offerFor("kiosco_don_lalo"), "2026-03-05", ["b1"]);
    expect(res.ok).toBe(false);
  });
});

describe("contratos del gym", () => {
  it("aceptar crea un contrato del gym ligado al boxeador, con la duración de la marca", () => {
    const c = signed("energetica_real");
    expect(c).toMatchObject({ gymId: GYM, boxerId: "b1", signedOn: "2026-03-02", renewals: 0 });
    expect(getBrand("energetica_real")!.durationDays).toBe(7);
    expect(c.expiresOn).toBe("2026-03-08");
  });

  it("limita los contratos activos del gym y no firma dos veces la misma marca", () => {
    let state = emptySponsorship();
    const caps = { gymLevel: 1, boxerPopularity: 25 };
    for (const id of ["kiosco_don_lalo", "energetica_real"]) {
      const r = acceptOffer(state, offerFor(id), "2026-03-02", ["b1"], caps);
      if (!r.ok) throw new Error(r.reason);
      state = r.state;
    }
    expect(
      acceptOffer(state, offerFor("guantes_el_puno"), "2026-03-02", ["b1"], caps)
        .ok,
    ).toBe(false);
    const other = { ...state, contracts: state.contracts.slice(1) };
    expect(
      acceptOffer(other, offerFor("energetica_real"), "2026-03-02", ["b1"], caps)
        .ok,
    ).toBe(false);
  });

  it("no se firma si el boxeador ya no está en el gym", () => {
    expect(acceptOffer(emptySponsorship(), offerFor("kiosco_don_lalo"), "2026-03-02", []).ok).toBe(false);
  });

  it("rechazar archiva la oferta en el historial", () => {
    const s = declineOffer(emptySponsorship(), offerFor("kiosco_don_lalo"), "2026-03-03");
    expect(s.history[0]).toMatchObject({ outcome: "rechazada", brandName: "Kiosco Don Lalo", boxerName: "Sofía Vega" });
  });

  it("al terminar su duración se da por finalizado", () => {
    const c = signed("energetica_real");
    const state = { contracts: [c], history: [] };
    expect(updateContracts(state, GYM, c.expiresOn, [boxer()]).state.contracts).toHaveLength(1);
    const after = updateContracts(state, GYM, addDays(c.expiresOn, 1), [boxer()]);
    expect(after.state.contracts).toHaveLength(0);
    expect(after.ended[0]).toMatchObject({ outcome: "finalizado", date: c.expiresOn });
    expect(after.state.history[0]?.outcome).toBe("finalizado");
  });

  it("termina por inactividad del boxeador o si deja el gym", () => {
    const c = signed("guantes_el_puno");
    const state = { contracts: [c], history: [] };
    const idle = updateContracts(state, GYM, "2026-03-13", [boxer({ lastFightDate: "2026-02-01" })]);
    expect(idle.ended[0]?.outcome).toBe("inactividad");
    const fought = updateContracts(state, GYM, "2026-03-13", [boxer({ lastFightDate: "2026-03-10" })]);
    expect(fought.ended).toHaveLength(0);
    expect(updateContracts(state, GYM, "2026-03-03", []).ended[0]?.outcome).toBe("sin-boxeador");
  });

  it("ignora los contratos de otro gym", () => {
    const c = { ...signed("energetica_real"), gymId: "otro" };
    const res = updateContracts({ contracts: [c], history: [] }, GYM, "2027-01-01", []);
    expect(res.state.contracts).toEqual([c]);
  });
});

describe("renovación", () => {
  it("el correo de renovación llega con 3 días para aceptar, una sola vez", () => {
    const c = signed("energetica_real");
    const opens = renewalOpensOn(c);
    expect(opens).toBe("2026-03-06");
    const state = { contracts: [c], history: [] };
    expect(updateContracts(state, GYM, "2026-03-05", [boxer()]).renewals).toHaveLength(0);
    const res = updateContracts(state, GYM, opens, [boxer()]);
    expect(res.renewals).toHaveLength(1);
    const offer = res.renewals[0]!;
    expect(offer).toMatchObject({ kind: "renovacion", contractId: c.id, arrivedOn: opens, expiresOn: c.expiresOn });
    expect(daysToAnswer(offer.expiresOn, opens)).toBe(3);
    expect(updateContracts(res.state, GYM, "2026-03-07", [boxer()]).renewals).toHaveLength(0);
  });

  it("aceptar la renovación extiende la duración y vuelve a avisar al final del nuevo plazo", () => {
    const c = signed("energetica_real");
    const sent = updateContracts({ contracts: [c], history: [] }, GYM, "2026-03-06", [boxer()]);
    const renewed = acceptOffer(sent.state, sent.renewals[0]!, "2026-03-07", ["b1"]);
    if (!renewed.ok) throw new Error(renewed.reason);
    expect(renewed.contract).toMatchObject({ expiresOn: "2026-03-15", renewals: 1 });
    expect(renewed.contract?.renewalStatus).toBeUndefined();
    expect(updateContracts(renewed.state, GYM, "2026-03-09", [boxer()]).ended).toHaveLength(0);
    expect(updateContracts(renewed.state, GYM, "2026-03-13", [boxer()]).renewals).toHaveLength(1);
  });

  it("si se rechaza o no se responde, el contrato termina en su fecha", () => {
    const c = signed("energetica_real");
    const sent = updateContracts({ contracts: [c], history: [] }, GYM, "2026-03-06", [boxer()]);
    const declined = declineOffer(sent.state, sent.renewals[0]!, "2026-03-06");
    expect(declined.contracts[0]?.renewalStatus).toBe("rechazada");
    expect(updateContracts(declined, GYM, "2026-03-09", [boxer()]).ended[0]?.outcome).toBe("finalizado");
    expect(updateContracts(sent.state, GYM, "2026-03-09", [boxer()]).ended[0]?.outcome).toBe("finalizado");
  });
});

describe("beneficios", () => {
  it("el descuento de entrenamiento rige solo mientras dura el contrato y no se suma", () => {
    const half = signed("energetica_real");
    const full = signed("calzado_veloz");
    const state = { contracts: [half] };
    expect(trainingSponsor(state, GYM, "2026-03-02")).toMatchObject({ pct: 0.5, brandName: "Energética Real" });
    expect(trainingSponsor(state, GYM, addDays(half.expiresOn, 1))).toBeNull();
    expect(trainingSponsor(state, "otro", "2026-03-02")).toBeNull();
    expect(trainingSponsor({ contracts: [half, full] }, GYM, "2026-03-03")?.pct).toBe(1);
    expect(trainingSponsor({ contracts: [signed("kiosco_don_lalo")] }, GYM, "2026-03-02")).toBeNull();
  });

  it("los descuentos de las marcas van del 50% al 100%", () => {
    const discounts = sponsorsConfig.brands
      .map((b) => b.benefits.trainingDiscount)
      .filter((d): d is number => d !== undefined);
    expect(discounts.length).toBeGreaterThan(0);
    for (const d of discounts) {
      expect(d).toBeGreaterThanOrEqual(0.5);
      expect(d).toBeLessThanOrEqual(1);
    }
  });

  it("Carnicería Wilo Wilo da 50% de descuento en comida mientras dure el contrato", () => {
    const brand = getBrand("carniceria_wilo_wilo")!;
    expect(brand.benefits.foodDiscount).toBe(0.5);
    const reason = offerReason(brand, boxer())!;
    expect(reason.body).toContain("Carnicería Wilo Wilo te vende carne a 50% de descuento mientras dure el contrato");
    const c = signed("carniceria_wilo_wilo");
    expect(foodSponsor({ contracts: [c] }, GYM, "2026-03-02")).toMatchObject({ pct: 0.5, brandName: "Carnicería Wilo Wilo" });
    expect(foodSponsor({ contracts: [c] }, GYM, addDays(c.expiresOn, 1))).toBeNull();
    expect(foodSponsor({ contracts: [c] }, "otro", "2026-03-02")).toBeNull();
    expect(trainingSponsor({ contracts: [c] }, GYM, "2026-03-02")).toBeNull();
  });

  it("los descuentos de comida no se suman: gana el mejor", () => {
    const wilo = signed("carniceria_wilo_wilo");
    const mesa = signed("mesa_campeona");
    expect(foodSponsor({ contracts: [wilo, mesa] }, GYM, "2026-03-03")?.pct).toBe(1);
    for (const b of sponsorsConfig.brands) {
      const d = b.benefits.foodDiscount;
      if (d !== undefined) {
        expect(d).toBeGreaterThan(0);
        expect(d).toBeLessThanOrEqual(1);
      }
    }
  });

  it("una clínica presta un kinesiólogo sin sueldo mientras dure el contrato (próximamente)", () => {
    const c = signed("clinica_movimiento");
    const staff = sponsorStaff({ contracts: [c] }, GYM, "2026-03-03");
    expect(staff).toEqual([
      expect.objectContaining({ role: "kinesiologo", label: "Kinesiólogo", brandName: "Clínica Movimiento", until: c.expiresOn }),
    ]);
    expect(staff[0]?.comingSoon).toBeTruthy();
    expect(sponsorStaff({ contracts: [c] }, GYM, addDays(c.expiresOn, 1))).toEqual([]);
  });
});

describe("pago por pelea", () => {
  const fight = { boxerId: "b1", outcome: "win" as const, method: "decision" as const, popularity: 30 };

  it("solo cuentan las peleas del boxeador del contrato", () => {
    const c = { ...signed("kiosco_don_lalo"), payPerFight: 120 };
    const other = { ...c, id: "c2", boxerId: "b2" };
    const r = settleContracts([c, other], fight);
    expect(r.total).toBe(120);
    expect(r.payouts).toHaveLength(1);
    expect(r.contracts[1]).toBe(other);
    expect(r.contracts[0]).toMatchObject({ fightsPaid: 1, totalEarned: 120 });
  });

  it("no paga si no se cumplen las condiciones", () => {
    const c = signed("kiosco_don_lalo");
    const r = settleContracts([c], { ...fight, outcome: "loss" });
    expect(r.total).toBe(0);
    expect(r.payouts[0]).toMatchObject({ paid: false, unmet: ["Ganar la pelea"] });
    const ko = { ...c, conditions: [{ type: "ko" as const }] };
    expect(settleContracts([ko], fight).total).toBe(0);
    expect(settleContracts([ko], { ...fight, method: "ko" }).total).toBe(c.payPerFight);
    const pop = { ...c, conditions: [{ type: "minPopularity" as const, value: 40 }] };
    expect(settleContracts([pop], fight).total).toBe(0);
  });
});

describe("migración de contratos por boxeador", () => {
  it("los contratos pasan al gym con el mismo boxeador, términos y ganancias", () => {
    const s = migrateSponsorship(
      [
        {
          id: "a",
          name: "Ana",
          sponsorship: {
            contracts: [
              {
                id: "kiosco_don_lalo:1@2026-01-01",
                brandId: "kiosco_don_lalo",
                brandName: "Kiosco Don Lalo",
                tier: "local",
                payPerFight: 130,
                conditions: [{ type: "win" }],
                signedOn: "2026-01-01",
                expiresOn: "2026-02-15",
                fightsPaid: 2,
                fightsUnpaid: 1,
                totalEarned: 260,
              },
            ],
            ended: [
              { brandId: "radio_ring", brandName: "Radio Ring FM", tier: "regional", reason: "inactividad", date: "2025-12-01", totalEarned: 0 },
            ],
          },
        },
        { id: "r", name: "Rival", isRival: true, sponsorship: { contracts: [], ended: [] } },
        { id: "b", name: "Sin datos" },
      ],
      GYM,
    );
    expect(s.contracts).toHaveLength(1);
    expect(s.contracts[0]).toMatchObject({
      gymId: GYM,
      boxerId: "a",
      boxerName: "Ana",
      payPerFight: 130,
      expiresOn: "2026-02-15",
      durationDays: 46,
      fightsPaid: 2,
      totalEarned: 260,
      benefits: {},
    });
    expect(s.history[0]).toMatchObject({ outcome: "inactividad", boxerName: "Ana", gymId: GYM });
  });
});
