/**
 * `weightKg` is the weight on `weightDate`: every flow that touches a boxer
 * must leave both in step (and dated on the game date), or the projected
 * weight of weigh-ins and previews drifts.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  adjacentClasses,
  baseWeight,
  canChangeClass,
  weightClassOfWeight,
  weightOnDay,
} from "@boxing-manager/sim-core/body";
import { getScout } from "@boxing-manager/sim-core/scouting";
import type { ScoutMail } from "@boxing-manager/sim-core/mail";
import { addDays } from "@boxing-manager/sim-core/training";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";
import type { ManagerBoxer, ManagerSnapshot } from "../src/data/types";

const UID = "uid-weight-date";
const KEY = `bm-manager-v1:${UID}`;
const store = () => useManagerStore.getState();
const START = "2026-03-02";
const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));
const round1 = (n: number) => Math.round(n * 10) / 10;

function seed(cash = 20000) {
  localStorage.clear();
  store().clear();
  store().loadForUid(UID);
  store().setGym({ name: "Gym", city: "Santiago", country: "Chile" });
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...store().gymState,
      cash,
      weekBalanceStart: cash,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
    },
  });
}

function addBoxer(extra: Record<string, unknown> = {}) {
  const boxer = store().addBoxer({
    name: "Sofía Vega",
    nickname: "La Flecha",
    weightClass: "ligero",
    fuerza: 45,
    agilidad: 70,
    vitalidad: 45,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
    ...extra,
  });
  if (
    store().tutorial.status === "offered" ||
    store().tutorial.status === "active"
  ) {
    store().skipTutorial();
  }
  return boxer;
}

const boxerNow = (id: string) => store().getBoxer(id)!;

function train(_id: string, days: number) {
  passDays(days);
  return {
    ok: true as const,
    toDate: store().gameDate,
    food: store().gymState.ledger
      .filter((l) => l.kind === "comida")
      .map((l) => ({
        cost: Math.abs(l.amount),
        fromKg: 0,
        boxerId: l.boxerId,
      })),
  };
}

/** Every boxer in memory and in the save weighs what he weighs on the game date. */
function expectDated() {
  const { gameDate, boxers } = store();
  for (const b of boxers) {
    expect(b.weightDate, b.id).toBe(gameDate);
    expect(Number.isFinite(b.weightKg), b.id).toBe(true);
    expect(weightOnDay(b, gameDate)).toBe(b.weightKg);
  }
  const saved = JSON.parse(localStorage.getItem(KEY)!) as ManagerSnapshot;
  for (const b of saved.boxers) expect(b.weightDate, b.id).toBe(saved.gameDate);
}

/** A boxer as an older version could leave him: weight saved for another day. */
function stale(id: string, weightDate: string, extra: Partial<ManagerBoxer> = {}) {
  useManagerStore.setState({
    boxers: store().boxers.map((b) => (b.id === id ? { ...b, weightDate, ...extra } : b)),
  });
  return boxerNow(id);
}

describe("peso y fecha del peso van siempre juntos", () => {
  beforeEach(() => seed());

  it("creación: el peso nuevo es el de hoy, venga dado o calculado", () => {
    const given = addBoxer({ weightKg: 60.4 });
    const made = addBoxer({ heightCm: 172, complexion: "media" });
    expect(given).toMatchObject({ weightKg: 60.4, weightDate: START });
    expect(made.weightDate).toBe(START);
    expectDated();
  });

  it("editar el cuerpo después de jugar unos días recalcula el peso con la fecha del día", () => {
    const b = addBoxer({ heightCm: 170, complexion: "ligera" });
    train(b.id, 4);
    store().updateBoxer(b.id, { heightCm: 176 });
    const after = boxerNow(b.id);
    expect(after.weightKg).toBe(baseWeight(176, "ligera", "ligero"));
    expect(after.weightDate).toBe(addDays(START, 4));
    expectDated();
  });

  it("entrenamiento: el peso llega a la fecha nueva para el que entrena y para el resto", () => {
    const a = addBoxer();
    const other = addBoxer({ name: "Otro" });
    store().setNutrition(a.id, { plan: "bajar" });
    store().setNutrition(other.id, { plan: "subir" });
    const [beforeA, beforeOther] = [boxerNow(a.id), boxerNow(other.id)];
    const res = train(a.id, 5);
    expect(res.toDate).toBe(store().gameDate);
    expect(boxerNow(a.id).weightKg).toBe(weightOnDay(beforeA, res.toDate));
    expect(boxerNow(other.id).weightKg).toBe(weightOnDay(beforeOther, res.toDate));
    expect(boxerNow(a.id).weightKg).toBeLessThan(beforeA.weightKg);
    expectDated();
  });

  it("entrenamiento sobre un peso desfasado cuenta también los días que faltaban", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "bajar" });
    const old = stale(b.id, addDays(START, -4));
    const res = train(b.id, 3);
    expect(boxerNow(b.id).weightKg).toBe(weightOnDay(old, res.toDate));
    expect(boxerNow(b.id).weightKg).toBeLessThan(old.weightKg);
    expectDated();
  });

  it("pelea: los días hasta la pelea mueven el peso y lo fechan el día de la pelea", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "bajar" });
    const before = boxerNow(b.id);
    const date = addDays(START, 6);
    const event = store().createEvent({ date, eventType: "friendly", boxerId: b.id, rivalId: store().rivals()[0]!.id });
    store().finishEvent(event.id, { outcome: "win", method: "decision", summary: "ok", finishedAt: `${date}T00:00:00.000Z` });
    expect(store().gameDate).toBe(date);
    expect(boxerNow(b.id).weightKg).toBe(weightOnDay(before, date));
    expectDated();
  });

  it("multa de pesaje: pesa lo proyectado para el día del evento y no toca el peso guardado", () => {
    const b = addBoxer({ weightClass: "welter", heightCm: 185, complexion: "robusta" });
    const date = addDays(START, 5);
    const event = store().createEvent({
      date,
      eventType: "friendly",
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
      weightClass: "ligero",
      allowWeightMiss: true,
    });
    const before = boxerNow(b.id);
    const res = store().weighInEvent(event.id);
    if (!res.ok) throw new Error(res.reason);
    expect(res.result.outcome).toBe("fined");
    expect(res.result.weightKg).toBe(round1(weightOnDay(before, date)));
    expect(boxerNow(b.id)).toMatchObject({ weightKg: before.weightKg, weightDate: before.weightDate });
    expectDated();
  });

  it("cambio de categoría: el plan, la espera y el cambio dejan el peso fechado hoy", () => {
    const b = addBoxer({ weightClass: "welter" });
    const target = adjacentClasses("welter").down!;
    const start = store().startClassChange(b.id, target);
    if (!start.ok) throw new Error("reason" in start ? start.reason : start.message);
    expectDated();
    for (let i = 0; i < 20 && !canChangeClass(boxerNow(b.id).weightKg, target); i++) train(b.id, 7);
    const ready = boxerNow(b.id);
    const res = store().changeWeightClass(b.id, target);
    if (!res.ok) throw new Error(res.reason);
    expect(boxerNow(b.id)).toMatchObject({ weightClass: target, weightKg: ready.weightKg, weightDate: store().gameDate });
    expect(weightClassOfWeight(boxerNow(b.id).weightKg)).toBe(target);
    store().setNutrition(b.id, { quality: "premium" });
    store().cancelClassChange(b.id);
    expectDated();
  });

  it("ojeador: el prospecto fichado días después pesa lo del informe, fechado el día que firma", () => {
    const b = addBoxer();
    const hired = store().hireScout({ scoutId: "barrio", weightClass: "ligero" });
    if (!hired.ok) throw new Error(hired.reason);
    train(b.id, getScout("barrio")!.days + 2);
    const mail = store().mailbox.items.find((m): m is ScoutMail => m.kind === "ojeador")!;
    const res = store().signProspect(mail.id);
    if (!res.ok) throw new Error(res.reason);
    expect(boxerNow(res.boxer.id)).toMatchObject({ weightKg: mail.report.prospect.weightKg, weightDate: store().gameDate });
    expectDated();
  });

  it("rivales: los generados y los de siempre quedan fechados y siguen fechados al pasar los días", () => {
    const b = addBoxer();
    const batch = store().generateRivals({ weightClass: "pluma", difficulty: "media" });
    for (const r of batch) expect(r.weightDate).toBe(START);
    expectDated();
    const weights = new Map(store().rivals().map((r) => [r.id, r.weightKg]));
    train(b.id, 3);
    for (const r of store().rivals()) expect(r.weightKg).toBe(weights.get(r.id));
    expectDated();
  });

  it("guardar nunca deja un peso desfasado: cualquier acción lo pone al día", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "subir" });
    const old = stale(b.id, addDays(START, -3));
    store().createEvent({ date: addDays(START, 3), eventType: "friendly", boxerId: b.id, rivalId: store().rivals()[0]!.id });
    expect(boxerNow(b.id)).toMatchObject({ weightKg: weightOnDay(old, START), weightDate: START });
    expect(boxerNow(b.id).weightKg).toBeGreaterThan(old.weightKg);
    expectDated();
  });
});

describe("migración: partidas guardadas con el peso desfasado", () => {
  beforeEach(() => seed());

  function savedWith(edit: (boxers: ManagerBoxer[]) => ManagerBoxer[]): ManagerSnapshot {
    const snap = JSON.parse(localStorage.getItem(KEY)!) as ManagerSnapshot;
    const repaired = { ...snap, boxers: edit(snap.boxers) };
    localStorage.setItem(KEY, JSON.stringify(repaired));
    store().clear();
    store().loadForUid(UID);
    return repaired;
  }

  it("lleva cada peso a la fecha de la partida y lo deja reparado en el guardado", () => {
    useManagerStore.setState({ gymState: { ...store().gymState, extraSlots: 6 } });
    const behind = addBoxer({ name: "Atrasado" });
    store().setNutrition(behind.id, { plan: "bajar" });
    const ahead = addBoxer({ name: "Adelantado" });
    const undated = addBoxer({ name: "Sin fecha" });
    const broken = addBoxer({ name: "Fecha rota" });
    const lost = addBoxer({ name: "Sin peso" });
    const saved = savedWith((boxers) =>
      boxers.map((b) => {
        if (b.id === behind.id) return { ...b, weightDate: addDays(START, -6) };
        if (b.id === ahead.id) return { ...b, weightDate: addDays(START, 4) };
        if (b.id === undated.id) return { ...b, weightDate: undefined as unknown as string };
        if (b.id === broken.id) return { ...b, weightDate: "ayer" };
        if (b.id === lost.id) return { ...b, weightKg: null as unknown as number, weightDate: addDays(START, -9) };
        return b;
      }),
    );
    const was = (id: string) => saved.boxers.find((b) => b.id === id)!;
    expect(boxerNow(behind.id).weightKg).toBe(weightOnDay(was(behind.id), START));
    expect(boxerNow(behind.id).weightKg).toBeLessThan(behind.weightKg);
    expect(boxerNow(ahead.id).weightKg).toBe(ahead.weightKg);
    expect(boxerNow(undated.id).weightKg).toBe(undated.weightKg);
    expect(boxerNow(broken.id).weightKg).toBe(broken.weightKg);
    expect(weightClassOfWeight(boxerNow(lost.id).weightKg)).toBe("ligero");
    expectDated();
  });

  it("migrar dos veces da el mismo peso", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "subir" });
    savedWith((boxers) => boxers.map((x) => (x.id === b.id ? { ...x, weightDate: addDays(START, -5) } : x)));
    const first = boxerNow(b.id);
    store().loadForUid(UID);
    expect(boxerNow(b.id)).toMatchObject({ weightKg: first.weightKg, weightDate: first.weightDate });
    expectDated();
  });

  it("un rival guardado con fecha vieja conserva su peso", () => {
    const rival = store().rivals()[0]!;
    savedWith((boxers) => boxers.map((x) => (x.id === rival.id ? { ...x, weightDate: "2025-01-01" } : x)));
    expect(store().getBoxer(rival.id)).toMatchObject({ weightKg: rival.weightKg, weightDate: store().gameDate });
    expectDated();
  });
});
