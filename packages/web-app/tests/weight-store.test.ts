import { beforeEach, describe, expect, it } from "vitest";
import {
  bodyConfig,
  classIdealKg,
  classLimitKg,
  heightRange,
  reachRange,
  weightClassOfWeight,
} from "@boxing-manager/sim-core/body";
import { fighterRating, rivalLevel } from "@boxing-manager/sim-core/career";
import { simulateBout } from "@boxing-manager/sim-core/bout";
import { rivalsConfig } from "@boxing-manager/sim-core/rivals";
import { weighInConfig } from "@boxing-manager/sim-core/weighIn";
import { boutFighter, boutInputFor, startEnergyOf } from "../src/data/fightSetup";
import { DEFAULT_RIVALS, seedRivals } from "../src/data/rivals";
import { useManagerStore } from "../src/stores/managerStore";
import type { ManagerEvent, ManagerSnapshot } from "../src/data/types";
import { mailOffer } from "./helpers/sponsors";

const store = () => useManagerStore.getState();
const START = "2026-03-02";

function seed(cash = 5000) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-weight");
  useManagerStore.setState({
    gameDate: START,
    gymState: { ...store().gymState, cash, weekBalanceStart: cash },
  });
}

function addBoxer(weightClass = "ligero", extra: Record<string, unknown> = {}) {
  return store().addBoxer({
    name: "Sofía Vega",
    nickname: "La Flecha",
    weightClass,
    fuerza: 45,
    agilidad: 70,
    vitalidad: 45,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
    ...extra,
  });
}

describe("cuerpo del boxeador", () => {
  beforeEach(() => seed());

  it("al crear usa altura, alcance y complexión dadas y calcula el peso cerca del ideal", () => {
    const range = heightRange("ligero", 22);
    const b = addBoxer("ligero", { heightCm: range.maxCm, reachCm: reachRange(range.maxCm).maxCm, complexion: "robusta" });
    expect(b.heightCm).toBe(range.maxCm);
    expect(b.reachCm).toBe(reachRange(range.maxCm).maxCm);
    expect(b.complexion).toBe("robusta");
    expect(weightClassOfWeight(b.weightKg)).toBe("ligero");
    expect(b.weightKg).toBeLessThanOrEqual(classLimitKg("ligero")!);
    expect(Math.abs(b.weightKg - classIdealKg("ligero"))).toBeLessThanOrEqual(
      bodyConfig.idealBandKg + 1e-9,
    );
  });

  it("acepta las categorías con la etiqueta antigua y las guarda como id", () => {
    expect(addBoxer("Ligero").weightClass).toBe("ligero");
    expect(addBoxer("Medio").weightClass).toBe("mediano");
  });

  it("sin cuerpo guardado crea uno coherente con la categoría y estable entre cargas", () => {
    const b = addBoxer("welter");
    expect(weightClassOfWeight(b.weightKg)).toBe("welter");
    const { minCm, maxCm } = heightRange("welter", 22);
    expect(b.heightCm).toBeGreaterThanOrEqual(minCm);
    expect(b.heightCm).toBeLessThanOrEqual(maxCm);
    store().loadForUid("uid-weight");
    expect(store().getBoxer(b.id)).toMatchObject({
      heightCm: b.heightCm,
      reachCm: b.reachCm,
      weightKg: b.weightKg,
    });
  });

  it("editar altura o complexión recalcula peso y deja el alcance en rango", () => {
    const b = addBoxer("ligero", { heightCm: 170, complexion: "ligera" });
    store().updateBoxer(b.id, { heightCm: 178, complexion: "robusta" });
    const after = store().getBoxer(b.id)!;
    expect(after.heightCm).toBe(178);
    expect(after.weightKg).toBeGreaterThan(b.weightKg);
    const r = reachRange(178);
    expect(after.reachCm).toBeGreaterThanOrEqual(r.minCm);
    expect(after.reachCm).toBeLessThanOrEqual(r.maxCm);
    expect(after.weightClass).toBe("ligero");
  });
});

describe("migración de partidas guardadas", () => {
  beforeEach(() => seed());

  function legacySave(): ManagerSnapshot {
    const now = "2026-03-01T00:00:00.000Z";
    const old = {
      id: "boxer-old",
      name: "Viejo Guerrero",
      nickname: "",
      weightClass: "Medio",
      fuerza: 50,
      agilidad: 50,
      vitalidad: 50,
      style: "fajador",
      learnedGuards: ["alta", "baja"],
      skills: { jab: 30, cross: 30 },
      wins: 1,
      losses: 0,
      draws: 0,
      isRival: false,
      createdAt: now,
    };
    const rivals = DEFAULT_RIVALS.map((r) => ({
      ...r,
      weightClass: r.weightClass === "mediano" ? "Medio" : "Ligero",
      createdAt: now,
    }));
    const { heightCm: _h, reachCm: _r, weightKg: _w, complexion: _c, ...rest } = seedRivals(START)[0]!;
    void rest;
    return {
      version: 1,
      uid: "uid-weight",
      gym: null,
      boxers: [old, ...rivals] as unknown as ManagerSnapshot["boxers"],
      events: [],
      gameDate: START,
      updatedAt: now,
    };
  }

  it("da altura, alcance, peso y categoría coherentes a los boxeadores y rivales ya guardados", () => {
    localStorage.setItem("bm-manager-v1:uid-weight", JSON.stringify(legacySave()));
    store().loadForUid("uid-weight");
    const old = store().getBoxer("boxer-old")!;
    expect(old.weightClass).toBe("mediano");
    expect(weightClassOfWeight(old.weightKg)).toBe("mediano");
    const { minCm, maxCm } = heightRange("mediano", old.age);
    expect(old.heightCm).toBeGreaterThanOrEqual(minCm);
    expect(old.heightCm).toBeLessThanOrEqual(maxCm);
    expect(old.reachCm).toBeGreaterThanOrEqual(reachRange(old.heightCm).minCm);
    expect(bodyConfig.complexions.map((c) => c.id)).toContain(old.complexion);
    for (const r of store().rivals()) {
      expect(["mediano", "ligero"]).toContain(r.weightClass);
      expect(weightClassOfWeight(r.weightKg)).toBe(r.weightClass);
    }
  });

  it("migrar dos veces da el mismo cuerpo", () => {
    localStorage.setItem("bm-manager-v1:uid-weight", JSON.stringify(legacySave()));
    store().loadForUid("uid-weight");
    const first = store().getBoxer("boxer-old")!;
    store().loadForUid("uid-weight");
    expect(store().getBoxer("boxer-old")).toMatchObject({
      heightCm: first.heightCm,
      reachCm: first.reachCm,
      weightKg: first.weightKg,
      complexion: first.complexion,
    });
  });

  it("una categoría desconocida cae en ligero", () => {
    const snap = legacySave();
    (snap.boxers[0] as unknown as { weightClass: string }).weightClass = "Crucero";
    localStorage.setItem("bm-manager-v1:uid-weight", JSON.stringify(snap));
    store().loadForUid("uid-weight");
    expect(store().getBoxer("boxer-old")!.weightClass).toBe("ligero");
  });
});

function schedule(boxerId: string, rivalId: string, extra: Record<string, unknown> = {}): ManagerEvent {
  return store().createEvent({
    date: "2026-03-10",
    eventType: "friendly",
    boxerId,
    rivalId,
    ...extra,
  });
}

describe("pesaje del evento", () => {
  beforeEach(() => seed());

  it("una pelea normal sin categoría no tiene límite ni pesaje", () => {
    const b = addBoxer();
    const e = schedule(b.id, store().rivals()[0]!.id);
    expect(e.weightLimit).toBeUndefined();
    expect(store().weighInEvent(e.id).ok).toBe(false);
  });

  it("pelea normal: peso dentro del límite pasa sin multa", () => {
    const b = addBoxer("ligero");
    const e = schedule(b.id, store().rivals()[0]!.id, { weightClass: "welter" });
    expect(e.weightLimit).toEqual({ classId: "welter", rule: "fine" });
    const res = store().weighInEvent(e.id);
    expect(res.ok && res.result.outcome).toBe("ok");
    expect(store().gymState.cash).toBe(5000);
  });

  it("pelea normal: un exceso dentro de la tolerancia también pasa", () => {
    const limit = classLimitKg("ligero")!;
    const near = limit + weighInConfig.toleranceKg;
    const b = addBoxer("ligero", { weightKg: near, complexion: "media" });
    expect(b.weightKg).toBe(near);
    const e = schedule(b.id, store().rivals()[0]!.id, { weightClass: "ligero" });
    const res = store().weighInEvent(e.id);
    expect(res.ok && res.result.outcome).toBe("ok");
    expect(store().gymState.cash).toBe(5000);
  });

  it("pelea normal con sobrepeso: pelea con multa y menos energía", () => {
    const b = addBoxer("welter", { heightCm: 185, complexion: "robusta" });
    const e = schedule(b.id, store().rivals()[0]!.id, {
      weightClass: "ligero",
      allowWeightMiss: true,
    });
    const res = store().weighInEvent(e.id);
    if (!res.ok) throw new Error(res.reason);
    expect(res.result.outcome).toBe("fined");
    expect(res.result.fine).toBeGreaterThan(0);
    expect(store().gymState.cash).toBe(5000 - res.result.fine);
    expect(store().gymState.ledger.at(-1)).toMatchObject({ kind: "multa", boxerId: b.id });
    const after = store().getEvent(e.id)!;
    expect(after.status).not.toBe("withdrawn");
    expect(after.weighIn?.energyPenalty).toBeGreaterThan(0);
    const energy = startEnergyOf(after);
    expect(energy).toBeLessThan(1);
    const input = boutInputFor(after, store().getBoxer(b.id)!, store().rivals()[0]!);
    expect(input.fighter1.startEnergy).toBe(energy);
    expect(input.fighter2.startEnergy).toBeUndefined();
  });

  it("el pesaje se hace una sola vez: repetirlo no cobra otra multa", () => {
    const b = addBoxer("welter", { heightCm: 185, complexion: "robusta" });
    const e = schedule(b.id, store().rivals()[0]!.id, {
      weightClass: "ligero",
      allowWeightMiss: true,
    });
    store().weighInEvent(e.id);
    const cash = store().gymState.cash;
    const again = store().weighInEvent(e.id);
    expect(again.ok).toBe(true);
    expect(store().gymState.cash).toBe(cash);
  });

  it("torneo: lleva su categoría, es estricto y el que se pasa no pelea", () => {
    const b = addBoxer("welter", { heightCm: 185, complexion: "robusta" });
    useManagerStore.setState({
      boxers: store().boxers.map((x) => (x.id === b.id ? { ...x, popularity: 100 } : x)),
    });
    expect(() =>
      store().createEvent({
        date: "2026-03-10",
        eventType: "friendly",
        boxerId: b.id,
        rivalId: store().rivals()[0]!.id,
        specialEventId: "torneo_novatos",
        weightClass: "pesado",
      }),
    ).toThrow(/peso/i);

    const e = store().createEvent({
      date: "2026-03-10",
      eventType: "friendly",
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
      specialEventId: "torneo_novatos",
      weightClass: "pesado",
      allowWeightMiss: true,
    });
    expect(e.weightLimit).toEqual({ classId: "ligero", rule: "strict" });
    const cash = store().gymState.cash;
    const res = store().weighInEvent(e.id);
    if (!res.ok) throw new Error(res.reason);
    expect(res.result.outcome).toBe("withdrawn");
    expect(store().getEvent(e.id)!.status).toBe("withdrawn");
    expect(store().gymState.cash).toBe(cash);
    expect(store().upcomingFightDates(b.id)).toEqual([]);
    expect(store().nextEvent(b.id)).toBeUndefined();
    store().finishEvent(e.id, {
      outcome: "win",
      summary: "no debería contar",
      finishedAt: "2026-03-10",
    });
    expect(store().getBoxer(b.id)!.wins).toBe(0);
  });

  it("inscripción de torneo aplica plan sensible y bloquea si el plazo no alcanza", async () => {
    const welter = addBoxer("welter", { heightCm: 175, complexion: "media" });
    useManagerStore.setState({
      boxers: store().boxers.map((x) =>
        x.id === welter.id ? { ...x, popularity: 10 } : x,
      ),
    });
    const listing = {
      id: "torneo_novatos",
      kind: "novatos" as const,
      label: "Torneo de novatos",
      description: "",
      eventType: "friendly" as const,
      rounds: 3,
      eligible: true,
      locked: false,
      lockReason: null,
      specialEventId: "torneo_novatos",
    };
    const ok = await store().enrollInListing({
      listing,
      boxerId: welter.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(ok.ok).toBe(true);
    if (!ok.ok) throw new Error(ok.reason);
    expect(ok.planApplied).toBe(true);
    expect(store().getBoxer(welter.id)!.nutrition.plan).toBe("bajar");
    // Inscription tournament: no fight card until registration closes.
    expect(ok.tournamentId).toBeTruthy();
    expect(ok.event).toBeUndefined();
    const t = store().tournaments.find((x) => x.id === ok.tournamentId);
    expect(t?.status).toBe("open");
    expect(t?.registrationDeadline).toBe("2026-03-16");
    expect(
      t?.entrants.some((e) => e.boxerId === welter.id && e.status === "registered"),
    ).toBe(true);

    const mediano = addBoxer("mediano", {
      name: "Pesado Medio",
      heightCm: 180,
      complexion: "robusta",
    });
    useManagerStore.setState({
      boxers: store().boxers.map((x) =>
        x.id === mediano.id ? { ...x, popularity: 10 } : x,
      ),
    });
    const blocked = await store().enrollInListing({
      listing,
      boxerId: mediano.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(blocked.ok).toBe(false);
    if (blocked.ok) throw new Error("expected block");
    expect(blocked.reason).toMatch(/peso/i);
  });
});

describe("rivales aleatorios", () => {
  beforeEach(() => seed());

  it("genera la tanda de la categoría y dificultad, como rivales usables", () => {
    for (const difficulty of rivalsConfig.difficulties.map((d) => d.id)) {
      const batch = store().generateRivals({ weightClass: "pluma", difficulty });
      expect(batch).toHaveLength(rivalsConfig.batchSize);
      for (const r of batch) {
        expect(r).toMatchObject({ isRival: true, weightClass: "pluma", difficulty });
        expect(weightClassOfWeight(r.weightKg)).toBe("pluma");
        expect(store().rivals().some((x) => x.id === r.id)).toBe(true);
        expect(store().roster().some((x) => x.id === r.id)).toBe(false);
      }
    }
  });

  it("cada dificultad cae en su nivel de rival", () => {
    for (const d of rivalsConfig.difficulties) {
      const [r] = store().generateRivals({ weightClass: "ligero", difficulty: d.id });
      const rating = fighterRating({
        baseStats: { fuerza: r!.fuerza, agilidad: r!.agilidad, vitalidad: r!.vitalidad },
        skills: r!.skills,
      });
      expect(rivalLevel(rating).id).toBe(d.level);
    }
  });

  it("pedir de nuevo da otros rivales y la misma partida repite la misma secuencia", () => {
    const first = store().generateRivals({ weightClass: "ligero", difficulty: "media" });
    const second = store().generateRivals({ weightClass: "ligero", difficulty: "media" });
    expect(second.some((r) => first.some((f) => f.id === r.id))).toBe(false);
    seed();
    expect(store().generateRivals({ weightClass: "ligero", difficulty: "media" }).map((r) => r.id)).toEqual(
      first.map((r) => r.id),
    );
  });

  it("persisten, no pasan del máximo y conservan los que tienen pelea pendiente", () => {
    const b = addBoxer();
    const [keep] = store().generateRivals({ weightClass: "ligero", difficulty: "facil" });
    schedule(b.id, keep!.id);
    for (let i = 0; i < 8; i++) {
      store().generateRivals({ weightClass: "ligero", difficulty: "elite" });
    }
    const generated = store().rivals().filter((r) => r.difficulty);
    expect(generated.length).toBeLessThanOrEqual(rivalsConfig.maxStored);
    expect(generated.some((r) => r.id === keep!.id)).toBe(true);
    store().loadForUid("uid-weight");
    expect(store().rivals().filter((r) => r.difficulty)).toHaveLength(generated.length);
  });

  it("un rival generado pelea de verdad con el simulador, con su alcance", () => {
    const b = addBoxer();
    const [rival] = store().generateRivals({ weightClass: "ligero", difficulty: "dificil" });
    const e = schedule(b.id, rival!.id);
    const input = boutInputFor(e, store().getBoxer(b.id)!, rival!);
    expect(input.fighter2.reachCm).toBe(rival!.reachCm);
    expect(boutFighter(rival!, []).reachCm).toBe(rival!.reachCm);
    const a = simulateBout(input);
    expect(simulateBout(input).eventLog).toEqual(a.eventLog);
    expect(a.eventLog.length).toBeGreaterThan(10);
  });
});

describe("despedir a un boxer", () => {
  beforeEach(() => seed());

  function withContract() {
    const b = addBoxer();
    const mail = mailOffer("energetica_real", b);
    const res = store().answerOffer(mail.id, true);
    expect(res.ok).toBe(true);
    const second = addBoxer("welter");
    return { b, second, mail };
  }

  it("termina sus contratos sin multa, borra sus ofertas pendientes y avisa en el correo", () => {
    const { b } = withContract();
    expect(store().sponsorship.contracts).toHaveLength(1);
    useManagerStore.setState({ gameDate: "2026-03-03" });
    const pending = mailOffer("energetica_real", b);
    const isPending = (m: { kind: string; id: string }) =>
      m.kind === "oferta" && m.id === pending.id;
    expect(store().mailbox.items.some(isPending)).toBe(true);
    const cash = store().gymState.cash;
    store().deleteBoxer(b.id);
    expect(store().getBoxer(b.id)).toBeUndefined();
    expect(store().sponsorship.contracts).toHaveLength(0);
    expect(store().sponsorship.history.at(-1)).toMatchObject({ boxerId: b.id, outcome: "sin-boxeador" });
    expect(store().gymState.cash).toBe(cash);
    const items = store().mailbox.items;
    expect(items.some(isPending)).toBe(false);
    const baja = items.find((m) => m.kind === "baja");
    expect(baja).toMatchObject({ kind: "baja", read: false });
    if (baja?.kind !== "baja") throw new Error("falta el aviso");
    expect(baja.departure).toMatchObject({ boxerId: b.id, reason: "despedido" });
    expect(baja.departure.endedContracts).toHaveLength(1);
    expect(baja.departure.deletedOffers).toBeGreaterThanOrEqual(1);
    expect(store().unreadMail()).toBeGreaterThan(0);
  });

  it("no toca los contratos de otro boxer y cancela sus peleas pendientes", () => {
    const { b, second } = withContract();
    const rival = store().rivals()[0]!.id;
    const mine = schedule(b.id, rival);
    const other = schedule(second.id, rival);
    store().deleteBoxer(second.id);
    expect(store().sponsorship.contracts).toHaveLength(1);
    expect(store().getEvent(other.id)).toBeUndefined();
    expect(store().getEvent(mine.id)).toBeDefined();
  });

  it("no se pueden despedir los rivales", () => {
    const rival = store().rivals()[0]!;
    store().deleteBoxer(rival.id);
    expect(store().getBoxer(rival.id)).toBeDefined();
    expect(store().mailbox.items.some((m) => m.kind === "baja")).toBe(false);
  });
});
