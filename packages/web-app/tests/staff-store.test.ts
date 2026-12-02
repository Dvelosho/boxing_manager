import { beforeEach, describe, expect, it } from "vitest";
import { facilitiesUpkeep } from "@boxing-manager/sim-core/staff";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";

const START = "2026-03-02";

function setup(gym: Record<string, unknown> = {}) {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-staff");
  const g = useManagerStore.getState().gymState;
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...g,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
      cash: 20000,
      weekBalanceStart: 20000,
      ...gym,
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
    skills: { jab: 60, cross: 30 },
    age: 27,
  });
}

const gym = () => useManagerStore.getState().gymState;
const week = (n = 7) => Array.from({ length: n }, () => ({ sessions: [] }));

describe("entrenadores en la tienda", () => {
  beforeEach(() => setup());

  it("contrata, despide y reemplaza, y lo persiste por uid", () => {
    const store = useManagerStore.getState();
    expect(store.hireTrainer("general_1")).toEqual({ ok: true });
    expect(gym().trainers.map((t) => t.id)).toEqual(["general_1"]);
    expect(store.hireTrainer("general_2").ok).toBe(false);
    expect(store.replaceTrainer("general_1", "general_2")).toMatchObject({
      ok: false,
      reason: expect.stringMatching(/popularidad/),
    });
    useManagerStore.setState({ gymState: { ...gym(), popularity: 20 } });
    expect(store.replaceTrainer("general_1", "general_2")).toEqual({ ok: true });
    expect(gym().trainers.map((t) => t.id)).toEqual(["general_2"]);

    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-staff");
    expect(gym().trainers.map((t) => t.id)).toEqual(["general_2"]);

    expect(useManagerStore.getState().fireTrainer("general_2")).toEqual({ ok: true });
    expect(gym().trainers).toEqual([]);
  });

  it("el sueldo se cobra prorrateado en el cierre semanal", () => {
    const b = useManagerStore.getState().roster()[0]!;
    useManagerStore.getState().hireTrainer("general_1");
    const before = gym().cash;
    passDays(7);
    const report = gym().reports[0]!;
    const wage = report.lines.find((l) => l.kind === "sueldo");
    expect(wage?.amount).toBe(-60);
    expect(report.expenses).toBeGreaterThanOrEqual(60);
    expect(gym().cash).toBeLessThan(before);
  });
});

describe("instalaciones en la tienda", () => {
  beforeEach(() => setup());

  it("compra y mejora gastando la caja y cobrando mantención", () => {
    const store = useManagerStore.getState();
    const before = gym().cash;
    expect(store.upgradeFacility("pesas")).toEqual({ ok: true });
    expect(gym().facilities.pesas).toBe(1);
    expect(gym().cash).toBe(before - 900);
    expect(facilitiesUpkeep(gym().facilities)).toBe(20);
    expect(store.upgradeFacility("pesas").ok).toBe(false);
    expect(store.upgradeFacility("inexistente").ok).toBe(false);
  });

  it("kinesiología entra en obras y cobra mantención al habilitarse", () => {
    useManagerStore.setState({ gymState: { ...gym(), level: 2 } });
    expect(useManagerStore.getState().upgradeFacility("kinesiologia")).toEqual({ ok: true });
    expect(gym().facilities.kinesiologia).toBeUndefined();
    expect(gym().construction.some((j) => j.kind === "facility" && j.facilityId === "kinesiologia")).toBe(
      true,
    );
    expect(facilitiesUpkeep(gym().facilities)).toBe(0);
  });
});

describe("bonos al entrenar", () => {
  it("las pesas suben más la fuerza con el mismo plan", () => {
    const plan = [{ sessions: [{ type: "pesas" as const }] }];
    const b = setup({ cash: 50000, weekBalanceStart: 50000 });
    useManagerStore.getState().trainBoxer(b.id, plan);
    const plain = useManagerStore.getState().getBoxer(b.id)!.fuerza;

    const b2 = setup({ cash: 50000, weekBalanceStart: 50000 });
    useManagerStore.getState().upgradeFacility("pesas");
    useManagerStore.getState().upgradeFacility("pesas");
    useManagerStore.setState({ gymState: { ...gym(), level: 2 } });
    useManagerStore.getState().upgradeFacility("pesas");
    const res = useManagerStore.getState().trainBoxer(b2.id, plan);
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.report.bonus.sessions).toBe(1);
    expect(useManagerStore.getState().getBoxer(b2.id)!.fuerza).toBeGreaterThan(plain);
  });
});

describe("prensa y popularidad", () => {
  it("la prensa sube la popularidad del gym y del boxeador en el cierre", () => {
    const b = setup({ level: 2, popularity: 10 });
    useManagerStore.getState().upgradeFacility("prensa");
    const popBefore = useManagerStore.getState().getBoxer(b.id)!.popularity;
    passDays(7);
    expect(gym().reports[0]!.press?.gym).toBeGreaterThan(0);
    expect(useManagerStore.getState().getBoxer(b.id)!.popularity).toBeGreaterThan(popBefore);
  });
});

describe("partidas guardadas antes de entrenadores e instalaciones", () => {
  it("migra instalaciones en lista a niveles y agrega entrenadores vacíos", () => {
    setup();
    const legacy = {
      ...gym(),
      facilities: ["sacos", "ring_pequeno", "fantasma"],
    } as Record<string, unknown>;
    delete legacy.trainers;
    const raw = JSON.parse(localStorage.getItem("bm-manager-v1:uid-staff")!);
    raw.gymState = legacy;
    localStorage.setItem("bm-manager-v1:uid-staff", JSON.stringify(raw));

    useManagerStore.getState().clear();
    useManagerStore.getState().loadForUid("uid-staff");
    expect(gym().facilities).toEqual({ sacos: 1, ring_pequeno: 1 });
    expect(gym().trainers).toEqual([]);
  });
});
