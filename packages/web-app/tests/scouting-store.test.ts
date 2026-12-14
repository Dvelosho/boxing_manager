import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  generateReport,
  getScout,
  qualityCapFor,
  qualityIds,
  scoutingConfig,
  type ScoutingState,
} from "@boxing-manager/sim-core/scouting";
import type { ScoutMail } from "@boxing-manager/sim-core/mail";
import { addDays } from "@boxing-manager/sim-core/training";
import { useManagerStore } from "../src/stores/managerStore";
import type { ManagerSnapshot } from "../src/data/types";
import { foodSpent } from "./helpers/food";
import { passDays } from "./helpers/time";

const store = () => useManagerStore.getState();
const START = "2026-03-02";
const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));

function seed(cash = 5000, popularity = 5) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-scout");
  store().setGym({ name: "Gym", city: "Santiago", country: "Chile" });
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...store().gymState,
      cash,
      popularity,
      weekBalanceStart: cash,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
    },
  });
}

function addBoxer(name = "Sofía Vega") {
  return store().addBoxer({
    name,
    nickname: "La Flecha",
    weightClass: "ligero",
    fuerza: 45,
    agilidad: 70,
    vitalidad: 45,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

const scoutMails = () =>
  store().mailbox.items.filter((m): m is ScoutMail => m.kind === "ojeador");

/** Hires the simple scout and lets the days pass until his report arrives. */
function reportArrives(weightClass: string | null = "ligero"): ScoutMail {
  const res = store().hireScout({ scoutId: "barrio", weightClass });
  if (!res.ok) throw new Error(res.reason);
  const days = getScout("barrio")!.days;
  addBoxerIfNone();
  passDays(days);
  return scoutMails()[0]!;
}

function addBoxerIfNone() {
  return store().roster()[0] ?? addBoxer();
}

describe("contratar al ojeador", () => {
  beforeEach(() => seed());

  it("cobra la tarifa con un movimiento en la caja y deja la búsqueda en marcha", () => {
    const fee = getScout("barrio")!.fee;
    const res = store().hireScout({ scoutId: "barrio", weightClass: null });
    expect(res).toEqual({ ok: true, returnsOn: addDays(START, getScout("barrio")!.days) });
    expect(store().gymState.cash).toBe(5000 - fee);
    expect(store().gymState.ledger.at(-1)).toMatchObject({ kind: "ojeador", amount: -fee });
    expect(store().scouting.missions).toHaveLength(1);
  });

  it("no deja contratar sin fama, sin dinero ni con todos los ojeadores fuera", () => {
    const locked = store().hireScout({ scoutId: "internacional", weightClass: null });
    expect(locked.ok).toBe(false);
    expect(store().gymState.cash).toBe(5000);

    seed(50);
    const poor = store().hireScout({ scoutId: "barrio", weightClass: null });
    expect(poor.ok).toBe(false);
    expect(store().gymState.cash).toBe(50);

    seed();
    for (let i = 0; i < scoutingConfig.maxActive; i++) {
      expect(store().hireScout({ scoutId: "barrio", weightClass: null }).ok).toBe(true);
    }
    expect(store().hireScout({ scoutId: "barrio", weightClass: null }).ok).toBe(false);
  });

  it("la fama del gym desbloquea a un ojeador mejor", () => {
    expect(store().hireScout({ scoutId: "regional", weightClass: null }).ok).toBe(false);
    seed(5000, 25);
    expect(store().hireScout({ scoutId: "regional", weightClass: null }).ok).toBe(true);
  });
});

describe("el informe llega al Correo", () => {
  beforeEach(() => seed());

  it("no llega antes de tiempo y llega al pasar los días entrenando", () => {
    const b = addBoxer();
    store().hireScout({ scoutId: "barrio", weightClass: "pesado" });
    const days = getScout("barrio")!.days;
    passDays(days - 1);
    expect(scoutMails()).toHaveLength(0);
    passDays(1);
    const [mail] = scoutMails();
    expect(mail).toBeDefined();
    expect(mail!.status).toBe("abierto");
    expect(mail!.read).toBe(false);
    expect(mail!.report.prospect.weightClass).toBe("welter");
    expect(store().scouting.missions).toHaveLength(0);
    expect(store().unreadMail()).toBeGreaterThan(0);
  });

  it("también llega al terminar una pelea que hace pasar los días", () => {
    const b = addBoxer();
    store().hireScout({ scoutId: "barrio", weightClass: null });
    const event = store().createEvent({
      date: addDays(START, 6),
      eventType: "friendly",
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
    });
    store().finishEvent(event.id, {
      outcome: "win",
      method: "decision",
      summary: "ok",
      finishedAt: "2026-03-08T00:00:00.000Z",
    });
    expect(scoutMails()).toHaveLength(1);
  });

  it("es determinista: la misma partida da el mismo prospecto", () => {
    const saved = localStorage.getItem("bm-manager-v1:uid-scout")!;
    const first = reportArrives();
    store().clear();
    localStorage.setItem("bm-manager-v1:uid-scout", saved);
    store().loadForUid("uid-scout");
    const second = reportArrives();
    expect(second.report.prospect).toEqual(first.report.prospect);
    expect(second.report.description).toBe(first.report.description);
    expect(second.report.ranges).toEqual(first.report.ranges);
    expect(second.id).toBe(first.id);
  });

  it("el informe sobrevive a recargar la partida", () => {
    const mail = reportArrives();
    store().loadForUid("uid-scout");
    expect(scoutMails()[0]).toEqual(mail);
  });
});

describe("fichar al prospecto", () => {
  beforeEach(() => seed());

  it("revela la ficha completa y crea al boxeador con lo que el ojeador escondía", () => {
    const mail = reportArrives();
    const p = mail.report.prospect;
    const res = store().signProspect(mail.id);
    if (!res.ok) throw new Error(res.reason);
    const boxer = store().getBoxer(res.boxer.id)!;
    expect(boxer).toMatchObject({
      id: p.id,
      name: p.name,
      isRival: false,
      fuerza: p.fuerza,
      agilidad: p.agilidad,
      vitalidad: p.vitalidad,
      style: p.style,
      age: p.age,
      weightClass: p.weightClass,
      heightCm: p.heightCm,
    });
    expect(boxer.skills).toEqual(p.skills);
    expect(boxer.learnedGuards).toEqual(p.learnedGuards);
    expect(boxer.nutrition.plan).toBe("mantener");
    expect(store().roster().map((b) => b.id)).toContain(p.id);
    const closed = scoutMails()[0]!;
    expect(closed.status).toBe("fichado");
    expect(closed.boxerId).toBe(p.id);
  });

  it("no ficha dos veces al mismo prospecto", () => {
    const mail = reportArrives();
    expect(store().signProspect(mail.id).ok).toBe(true);
    const again = store().signProspect(mail.id);
    expect(again.ok).toBe(false);
    expect(store().roster().filter((b) => b.id === mail.report.prospect.id)).toHaveLength(1);
  });

  it("No contratar descarta el prospecto sin fichar ni devolver dinero", () => {
    const mail = reportArrives();
    const cashAfterReport = store().gymState.cash;
    const rosterBefore = store().roster().length;
    const res = store().dismissProspect(mail.id);
    expect(res.ok).toBe(true);
    expect(store().roster()).toHaveLength(rosterBefore);
    expect(store().gymState.cash).toBe(cashAfterReport);
    expect(scoutMails()[0]!.status).toBe("descartado");
    expect(store().signProspect(mail.id).ok).toBe(false);
  });

  it("exige cupo en el gym", () => {
    const mail = reportArrives();
    while (!store().rosterFull()) addBoxer(`Boxeador ${store().roster().length}`);
    const before = store().roster().length;
    const res = store().signProspect(mail.id);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/cupos/i);
    expect(store().roster()).toHaveLength(before);
    expect(scoutMails()[0]!.status).toBe("abierto");
    useManagerStore.setState({
      gymState: {
        ...store().gymState,
        popularity: Math.max(
          store().gymState.popularity,
          // fame unlock for buying an extra roster slot
          80,
        ),
        cash: Math.max(store().gymState.cash, 5000),
      },
    });
    expect(store().buyGymSlot().ok).toBe(true);
    expect(store().signProspect(mail.id).ok).toBe(true);
  });

  it("si pasa el plazo el prospecto firma con otro gym y ya no se puede fichar", () => {
    const mail = reportArrives();
    const wait = scoutingConfig.validDays + 1;
    const b = store().roster()[0]!;
    passDays(wait);
    expect(scoutMails()[0]!.status).toBe("perdido");
    const res = store().signProspect(mail.id);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/tarde/);
  });

  it("el boxeador fichado come, se despide y deja el correo como cualquier otro", () => {
    const mail = reportArrives();
    const res = store().signProspect(mail.id);
    if (!res.ok) throw new Error(res.reason);
    passDays(2);
    expect(foodSpent()).toBeGreaterThan(0);
    store().deleteBoxer(res.boxer.id);
    expect(store().roster().map((b) => b.id)).not.toContain(res.boxer.id);
  });
});

describe("techo de calidad", () => {
  beforeEach(() => seed());
  afterEach(() => vi.restoreAllMocks());

  it("la búsqueda guarda la fama del gym al contratar y el informe respeta su techo", () => {
    // The gym id seeds the prospect: fixed ids make the same gyms every run. The
    // first one draws a prospect that generateRival alone puts at 144 (cap 140).
    let n = 612;
    vi.spyOn(globalThis.crypto, "randomUUID").mockImplementation(
      () => `00000000-0000-4000-8000-${(n++).toString(16).padStart(12, "0")}` as const,
    );
    seed();
    const cap = qualityCapFor(5);
    const rank = (id: string) => qualityIds().indexOf(id);
    for (let i = 0; i < 6; i++) {
      const mail = reportArrives(null);
      const p = mail.report.prospect;
      expect(rank(p.quality)).toBeLessThanOrEqual(rank(cap.quality));
      expect(p.fuerza + p.agilidad + p.vitalidad).toBeLessThanOrEqual(cap.maxStatTotal);
      seed();
    }
  });

  it("ganar fama después de contratar no cambia el techo de esa búsqueda", () => {
    const b = addBoxer();
    store().hireScout({ scoutId: "barrio", weightClass: null });
    const mission = store().scouting.missions[0]!;
    expect(mission.gymPopularity).toBe(5);
    useManagerStore.setState({ gymState: { ...store().gymState, popularity: 100 } });
    passDays(getScout("barrio")!.days);
    const expected = (gymPopularity: number) =>
      generateReport({
        seedKey: `uid-scout:${store().gymId()}`,
        missionId: mission.id,
        scoutId: "barrio",
        weightClass: null,
        date: mission.returnsOn,
        gymPopularity,
      });
    expect(scoutMails()[0]!.report).toEqual(expected(5));
  });

  it("una búsqueda guardada antes del techo toma la fama de la partida al cargar", () => {
    store().hireScout({ scoutId: "barrio", weightClass: null });
    const snap = JSON.parse(localStorage.getItem("bm-manager-v1:uid-scout")!) as ManagerSnapshot;
    const { gymPopularity: _p, ...legacy } = snap.scouting!.missions[0]!;
    snap.scouting = { ...snap.scouting!, missions: [legacy as ScoutingState["missions"][number]] };
    snap.gymState = { ...snap.gymState!, popularity: 30 };
    localStorage.setItem("bm-manager-v1:uid-scout", JSON.stringify(snap));
    store().clear();
    store().loadForUid("uid-scout");
    expect(store().scouting.missions[0]!.gymPopularity).toBe(30);
  });
});

describe("partidas guardadas", () => {
  it("una partida de antes del ojeador carga sin búsquedas y con el correo intacto", () => {
    seed();
    const snap = JSON.parse(localStorage.getItem("bm-manager-v1:uid-scout")!) as ManagerSnapshot;
    const { scouting: _scouting, ...legacy } = snap;
    localStorage.setItem("bm-manager-v1:uid-scout", JSON.stringify(legacy));
    store().clear();
    store().loadForUid("uid-scout");
    const empty: ScoutingState = {
      missions: [],
      sent: 0,
      lastFreeSearchOn: null,
      freeSearchesUsed: 0,
      freeSearchWeekStart: null,
      lastGymSearchOn: null,
    };
    expect(store().scouting).toEqual(empty);
    expect(store().hireScout({ scoutId: "barrio", weightClass: null }).ok).toBe(true);
  });
});
