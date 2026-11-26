import { beforeEach, describe, expect, it } from "vitest";
import { useManagerStore } from "../src/stores/managerStore";

const START = "2026-03-02";

function setup(uid = "uid-train") {
  localStorage.clear();
  useManagerStore.getState().clear();
  const s = useManagerStore.getState();
  s.loadForUid(uid);
  useManagerStore.setState({ gameDate: START });
  const boxer = useManagerStore.getState().addBoxer({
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
  return boxer;
}

function addFight(boxerId: string, date: string) {
  const rival = useManagerStore.getState().rivals()[0]!;
  return useManagerStore.getState().createEvent({
    date,
    eventType: "regional",
    boxerId,
    rivalId: rival.id,
  });
}

describe("migración de boxeadores guardados", () => {
  beforeEach(() => {
    localStorage.clear();
    useManagerStore.getState().clear();
  });

  it("añade edad, calendario y aptitudes a un boxeador sin ellos", () => {
    localStorage.setItem(
      "bm-manager-v1:uid-old",
      JSON.stringify({
        version: 1,
        uid: "uid-old",
        gym: null,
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
            wins: 1,
            losses: 0,
            draws: 0,
            isRival: false,
            createdAt: new Date().toISOString(),
          },
        ],
        events: [],
        updatedAt: new Date().toISOString(),
      }),
    );
    useManagerStore.getState().loadForUid("uid-old");
    const b = useManagerStore.getState().getBoxer("b-old")!;
    expect(b.age).toBe(22);
    expect(b.careerDays).toBe(0);
    expect(b.aptitudes).toBeDefined();
    expect(b.learningProgress).toEqual({});
    expect(b.learnedStances).toEqual(["orthodox", "southpaw"]);
    expect(b.wins).toBe(1);
    expect(useManagerStore.getState().gameDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("los rivales por defecto también tienen edad", () => {
    useManagerStore.getState().loadForUid("uid-rivals");
    for (const r of useManagerStore.getState().rivals()) {
      expect(r.age).toBeGreaterThanOrEqual(18);
    }
  });
});

describe("trainBoxer", () => {
  beforeEach(() => {
    setup();
  });

  it("avanza la fecha, aplica sesiones y persiste por uid", () => {
    const boxer = useManagerStore.getState().roster()[0]!;
    const res = useManagerStore.getState().trainBoxer(boxer.id, [
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }] },
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }] },
      { sessions: [] },
    ]);
    expect(res.ok).toBe(true);
    const state = useManagerStore.getState();
    expect(state.gameDate).toBe("2026-03-05");
    expect(state.getBoxer(boxer.id)!.skills.jab).toBeGreaterThan(20);
    expect(state.getBoxer(boxer.id)!.careerDays).toBe(3);

    state.clear();
    useManagerStore.getState().loadForUid("uid-train");
    expect(useManagerStore.getState().gameDate).toBe("2026-03-05");
    expect(useManagerStore.getState().getBoxer(boxer.id)!.skills.jab).toBe(
      state.getBoxer(boxer.id)!.skills.jab,
    );
  });

  it("rechaza más de 2 sesiones en un día", () => {
    const boxer = useManagerStore.getState().roster()[0]!;
    const res = useManagerStore.getState().trainBoxer(boxer.id, [
      {
        sessions: [{ type: "cardio" }, { type: "cardio" }, { type: "cardio" }],
      },
    ]);
    expect(res.ok).toBe(false);
    expect(useManagerStore.getState().gameDate).toBe(START);
  });

  it("el día previo a la pelea solo admite descanso", () => {
    const boxer = useManagerStore.getState().roster()[0]!;
    addFight(boxer.id, "2026-03-04");
    const bad = useManagerStore.getState().trainBoxer(boxer.id, [
      { sessions: [{ type: "cardio" }] },
      { sessions: [{ type: "cardio" }] },
    ]);
    expect(bad.ok).toBe(false);
    const ok = useManagerStore.getState().trainBoxer(boxer.id, [
      { sessions: [{ type: "cardio" }] },
      { sessions: [{ type: "descanso" }] },
    ]);
    expect(ok.ok).toBe(true);
    expect(useManagerStore.getState().gameDate).toBe("2026-03-04");
  });

  it("no deja entrenar más allá de la fecha de la pelea", () => {
    const boxer = useManagerStore.getState().roster()[0]!;
    addFight(boxer.id, "2026-03-04");
    const res = useManagerStore.getState().trainBoxer(boxer.id, [
      { sessions: [] },
      { sessions: [{ type: "descanso" }] },
      { sessions: [] },
    ]);
    expect(res.ok).toBe(false);
  });

  it("envejece a los demás boxeadores del plantel al avanzar", () => {
    const a = useManagerStore.getState().roster()[0]!;
    const b = useManagerStore.getState().addBoxer({
      name: "Otro",
      nickname: "",
      weightClass: "Medio",
      fuerza: 50,
      agilidad: 50,
      vitalidad: 50,
      style: "estilista",
      learnedGuards: ["alta", "baja"],
      skills: { jab: 30, cross: 30 },
      age: 25,
    });
    useManagerStore.getState().trainBoxer(a.id, [{ sessions: [] }]);
    expect(useManagerStore.getState().getBoxer(b.id)!.careerDays).toBe(1);
  });

  it("nextEvent devuelve la pelea futura más cercana", () => {
    const boxer = useManagerStore.getState().roster()[0]!;
    addFight(boxer.id, "2026-03-20");
    const near = addFight(boxer.id, "2026-03-10");
    expect(useManagerStore.getState().nextEvent(boxer.id)!.id).toBe(near.id);
    expect(useManagerStore.getState().upcomingFightDates(boxer.id)).toEqual([
      "2026-03-10",
      "2026-03-20",
    ]);
  });
});

describe("finishEvent y calendario", () => {
  it("al terminar la pelea el calendario llega a su fecha", () => {
    const boxer = setup("uid-finish");
    const ev = addFight(boxer.id, "2026-03-12");
    useManagerStore.getState().finishEvent(ev.id, {
      outcome: "win",
      summary: "Victoria por decisión",
      finishedAt: "2026-03-12T00:00:00.000Z",
    });
    expect(useManagerStore.getState().gameDate).toBe("2026-03-12");
    expect(useManagerStore.getState().getBoxer(boxer.id)!.careerDays).toBe(10);
    expect(useManagerStore.getState().getBoxer(boxer.id)!.wins).toBe(1);
  });
});
