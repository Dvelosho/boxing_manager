import { beforeEach, describe, expect, it } from "vitest";
import { classLimitKg, weightClassOfWeight, weightOnDay } from "@boxing-manager/sim-core/body";
import { foodCostPerDay } from "@boxing-manager/sim-core/nutrition";
import { foodSponsor } from "@boxing-manager/sim-core/sponsors";
import { addDays } from "@boxing-manager/sim-core/training";
import { useManagerStore } from "../src/stores/managerStore";
import type { ManagerSnapshot } from "../src/data/types";
import { foodOf, foodSpent } from "./helpers/food";
import { passDays } from "./helpers/time";
import { mailOffer } from "./helpers/sponsors";

const store = () => useManagerStore.getState();
const START = "2026-03-02";
const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));

function seed(cash = 5000) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-nutri");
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
  return store().addBoxer({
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
}

const boxerNow = (id: string) => store().getBoxer(id)!;

describe("plan de nutrición del boxeador", () => {
  beforeEach(() => seed());

  it("un boxeador nuevo mantiene el peso con comida básica y el peso es de hoy", () => {
    const b = addBoxer();
    expect(b.nutrition).toEqual({ plan: "mantener", quality: "basica" });
    expect(b.weightDate).toBe(START);
  });

  it("mantener no mueve el peso y solo cobra la comida", () => {
    const b = addBoxer();
    passDays(5);
    expect(boxerNow(b.id).weightKg).toBe(b.weightKg);
    expect(boxerNow(b.id).weightDate).toBe(addDays(START, 5));
    expect(foodSpent()).toBe(5 * foodCostPerDay("basica"));
    expect(
      store()
        .gymState.ledger.filter((l) => l.kind === "comida")
        .reduce((n, l) => n + l.amount, 0),
    ).toBe(-5 * foodCostPerDay("basica"));
  });

  it("bajar peso baja los kilos día a día y la comida premium baja más rápido", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "bajar" });
    passDays(6);
    const basic = b.weightKg - boxerNow(b.id).weightKg;
    expect(basic).toBeGreaterThan(0);

    seed();
    const c = addBoxer();
    store().setNutrition(c.id, { plan: "bajar", quality: "premium" });
    passDays(6);
    expect(c.weightKg - boxerNow(c.id).weightKg).toBeGreaterThan(basic);
    expect(foodSpent()).toBe(6 * foodCostPerDay("premium"));
  });

  it("subir peso sube los kilos", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "subir" });
    passDays(6);
    expect(boxerNow(b.id).weightKg).toBeGreaterThan(b.weightKg);
  });

  it("el peso de un día futuro sale del plan y coincide con el que llega después", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "bajar" });
    const date = addDays(START, 8);
    const predicted = weightOnDay(boxerNow(b.id), date);
    expect(predicted).toBeLessThan(b.weightKg);
    passDays(8);
    expect(boxerNow(b.id).weightKg).toBe(predicted);
  });

  it("sin plan ni días el peso es el guardado", () => {
    const b = addBoxer();
    expect(weightOnDay(boxerNow(b.id), START)).toBe(b.weightKg);
  });

  it("cambiar de plan descarta la meta de categoría; cambiar la calidad no", () => {
    // Pin media: random bodyForId can roll ligera (~37%), which cannot move up to welter.
    const b = addBoxer({ heightCm: 175, complexion: "media" });
    const start = store().startClassChange(b.id, "welter");
    expect(start.ok).toBe(true);
    expect(boxerNow(b.id).nutrition).toMatchObject({ plan: "subir", targetClass: "welter" });
    store().setNutrition(b.id, { quality: "buena" });
    expect(boxerNow(b.id).nutrition).toMatchObject({ plan: "subir", quality: "buena", targetClass: "welter" });
    store().setNutrition(b.id, { plan: "mantener" });
    expect(boxerNow(b.id).nutrition).toEqual({ plan: "mantener", quality: "buena" });
  });

  it("la comida se cobra aunque deje la caja en deuda y la deuda queda en el libro", () => {
    const b = addBoxer();
    useManagerStore.setState({
      gymState: { ...store().gymState, cash: 1, weekBalanceStart: 1 },
      // Active mafia: food can push cash negative without a new bailout.
      story: {
        mafiaStatus: "active",
        offeredIds: [],
        buffs: [],
        mafia: {
          base: 600,
          phase: "cobro1",
          amountDue: 1200,
          dueDate: "2026-03-05",
          startedOn: START,
          mailId: "mafia:nutri",
        },
      },
    });
    passDays(3);
    expect(store().gymState.cash).toBe(1 - 3 * foodCostPerDay("basica"));
  });

  it("los rivales no comen a cuenta del gym", () => {
    const b = addBoxer();
    const rivals = store().rivals();
    passDays(3);
    expect(
      store().gymState.ledger.filter((l) => l.kind === "comida" && l.boxerId === b.id),
    ).toHaveLength(3);
    expect(
      store().gymState.ledger.some((l) => l.kind === "comida" && rivals.some((r) => r.id === l.boxerId)),
    ).toBe(false);
    expect(store().rivals().map((r) => r.weightKg)).toEqual(rivals.map((r) => r.weightKg));
  });
});

describe("la comida pasa también al pelear", () => {
  beforeEach(() => seed());

  it("los días hasta la pelea se comen y el peso llega al pesaje", () => {
    const b = addBoxer();
    store().setNutrition(b.id, { plan: "bajar" });
    const date = addDays(START, 4);
    const rival = store().rivals()[0]!;
    const ev = store().createEvent({
      date,
      eventType: "friendly",
      boxerId: b.id,
      rivalId: rival.id,
    });
    const predicted = weightOnDay(boxerNow(b.id), date);
    store().finishEvent(ev.id, { outcome: "win", summary: "", finishedAt: "x" });
    expect(boxerNow(b.id).weightKg).toBe(predicted);
    expect(boxerNow(b.id).weightDate).toBe(date);
    expect(foodSpent()).toBe(4 * foodCostPerDay("basica"));
  });
});

describe("patrocinador de comida", () => {
  beforeEach(() => seed());

  it("Carnicería Wilo Wilo da 50% de descuento mientras dure el contrato", () => {
    const b = addBoxer();
    const mail = mailOffer("carniceria_wilo_wilo", b);
    expect(mail.offer.benefits.foodDiscount).toBe(0.5);
    expect(store().answerOffer(mail.id, true).ok).toBe(true);
    expect(store().foodSponsorToday()).toMatchObject({ brandName: "Carnicería Wilo Wilo", pct: 0.5 });

    const gross = 4 * foodCostPerDay("buena");
    store().setNutrition(b.id, { quality: "buena" });
    passDays(4);
    expect(foodSpent()).toBe(Math.round(gross / 2));
    expect(store().gymState.ledger.find((l) => l.kind === "comida")!.label).toMatch(/Wilo Wilo cubre 50%/);
  });

  it("el descuento termina cuando acaba el contrato", () => {
    const b = addBoxer();
    store().answerOffer(mailOffer("carniceria_wilo_wilo", b).id, true);
    const contract = store().sponsorship.contracts[0]!;
    const after = addDays(contract.expiresOn, 1);
    expect(foodSponsor(store().sponsorship, store().gymId(), contract.expiresOn)).not.toBeNull();
    expect(foodSponsor(store().sponsorship, store().gymId(), after)).toBeNull();
  });
});

describe("cambio de categoría", () => {
  beforeEach(() => seed());

  it("rechaza categorías inviables por altura y cambios sin llegar al peso", () => {
    // Pin a short ligero height: random bodyForId can land at ~180 cm
    // (~1–2% of seeds), which overlaps pesado's height range and makes
    // startClassChange("pesado") succeed — flaking CI on Node 22.
    const b = addBoxer({ heightCm: 166 });
    expect(b.heightCm).toBe(166);
    expect(store().startClassChange(b.id, "pesado").ok).toBe(false);
    expect(store().changeWeightClass(b.id, "welter").ok).toBe(false);
  });

  it("rechaza subir de categoría si la contextura es ligera", () => {
    const b = addBoxer({ heightCm: 178, complexion: "ligera" });
    const res = store().startClassChange(b.id, "welter");
    expect(res.ok).toBe(false);
    expect(store().startClassChange(b.id, "pluma").ok).toBe(true);
  });

  it("bajar de categoría: se llega por peso y recién entonces se confirma", () => {
    const b = addBoxer({ weightClass: "welter" });
    const start = store().startClassChange(b.id, "ligero");
    if (!start.ok) throw new Error("reason" in start ? start.reason : start.message);
    expect(start.goalKg).toBeLessThan(classLimitKg("ligero")!);
    expect(boxerNow(b.id).nutrition).toMatchObject({ plan: "bajar", targetClass: "ligero" });

    const early = store().changeWeightClass(b.id, "ligero");
    expect(early).toMatchObject({ ok: false });

    expect(start.days).toBeGreaterThan(5);
    passDays(start.days! - 10);
    expect(weightClassOfWeight(boxerNow(b.id).weightKg)).toBe("welter");
    expect(store().changeWeightClass(b.id, "ligero").ok).toBe(false);
    passDays(10);
    expect(weightClassOfWeight(boxerNow(b.id).weightKg)).toBe("ligero");
    const done = store().changeWeightClass(b.id, "ligero");
    expect(done).toMatchObject({ ok: true, from: "welter", to: "ligero" });
    expect(boxerNow(b.id).weightClass).toBe("ligero");
    expect(boxerNow(b.id).nutrition.plan).toBe("mantener");
  });

  it("el plan se detiene al llegar a la meta y no sigue bajando", () => {
    const b = addBoxer({ weightClass: "welter" });
    const start = store().startClassChange(b.id, "ligero");
    if (!start.ok) throw new Error("reason" in start ? start.reason : start.message);
    passDays(40);
    const kg = boxerNow(b.id).weightKg;
    expect(kg).toBeGreaterThanOrEqual(start.goalKg - 0.01);
    expect(boxerNow(b.id).nutrition.plan).toBe("mantener");
    passDays(5);
    expect(boxerNow(b.id).weightKg).toBe(kg);
  });

  it("cancelar deja el peso como está y vuelve a mantener", () => {
    const b = addBoxer({ heightCm: 175, complexion: "media" });
    store().startClassChange(b.id, "welter");
    store().cancelClassChange(b.id);
    expect(boxerNow(b.id).nutrition).toEqual({ plan: "mantener", quality: "basica" });
  });

  it("subir de categoría llega a la meta", () => {
    // Pin media so startClassChange(welter) is not blocked by a ligera roll.
    const b = addBoxer({ heightCm: 175, complexion: "media" });
    const start = store().startClassChange(b.id, "welter");
    if (!start.ok) throw new Error("reason" in start ? start.reason : start.message);
    expect(start.days).toBeGreaterThan(0);
    passDays(start.days!);
    expect(weightClassOfWeight(boxerNow(b.id).weightKg)).toBe("welter");
    expect(store().changeWeightClass(b.id, "welter")).toMatchObject({ ok: true, to: "welter" });
  });
});

describe("partidas guardadas", () => {
  it("una partida sin nutrición carga con plan mantener y el peso de hoy", () => {
    seed();
    const b = addBoxer();
    const raw = JSON.parse(localStorage.getItem("bm-manager-v1:uid-nutri")!) as ManagerSnapshot;
    for (const x of raw.boxers) {
      const legacy = x as unknown as Record<string, unknown>;
      delete legacy.nutrition;
      delete legacy.weightDate;
    }
    localStorage.setItem("bm-manager-v1:uid-nutri", JSON.stringify(raw));
    store().loadForUid("uid-nutri");
    expect(boxerNow(b.id).nutrition).toEqual({ plan: "mantener", quality: "basica" });
    expect(boxerNow(b.id).weightDate).toBe(store().gameDate);
    expect(boxerNow(b.id).weightKg).toBe(b.weightKg);
  });
});
