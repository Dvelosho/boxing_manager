import { beforeEach, describe, expect, it } from "vitest";
import { useManagerStore } from "../src/stores/managerStore";
import { sessionCost } from "@boxing-manager/sim-core/training";
import { passDays } from "./helpers/time";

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
    expect(b.learnedStances).toEqual(["orthodox"]);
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

  it("aplica hoy sin avanzar el reloj y agenda el resto", () => {
    const boxer = useManagerStore.getState().roster()[0]!;
    const res = useManagerStore.getState().trainBoxer(boxer.id, [
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }] },
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }] },
      { sessions: [] },
    ]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const state = useManagerStore.getState();
    expect(state.gameDate).toBe(START);
    expect(res.scheduledDays).toBe(1);
    expect(state.trainingSchedule).toEqual([
      expect.objectContaining({ boxerId: boxer.id, gameDate: "2026-03-03" }),
    ]);
    expect(state.getBoxer(boxer.id)!.skills.jab).toBeGreaterThan(20);
    expect(state.getBoxer(boxer.id)!.careerDays).toBe(1);

    passDays(2);
    const after = useManagerStore.getState();
    expect(after.gameDate).toBe("2026-03-04");
    // Día 3 vacío ya no se agenda: el 04 aún no se cerró.
    expect(after.getBoxer(boxer.id)!.careerDays).toBe(2);
    expect(after.trainingSchedule).toHaveLength(0);

    after.clear();
    useManagerStore.getState().loadForUid("uid-train");
    expect(useManagerStore.getState().gameDate).toBe("2026-03-04");
    expect(useManagerStore.getState().getBoxer(boxer.id)!.skills.jab).toBe(
      after.getBoxer(boxer.id)!.skills.jab,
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
    expect(useManagerStore.getState().gameDate).toBe(START);
    expect(useManagerStore.getState().trainingSchedule[0]?.sessions).toEqual([
      { type: "descanso" },
    ]);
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

  it("envejece a los demás boxeadores del plantel al pasar el día", () => {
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
    expect(useManagerStore.getState().getBoxer(b.id)!.careerDays).toBe(0);
    passDays(1);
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

describe("informes al pasar el día", () => {
  it("lista entrenó / no hizo nada / lesionado con días restantes", () => {
    const a = setup("uid-day-report");
    // Level-1 gym has 2 slots: replace the second roster spot via setState.
    const idleId = "b-idle";
    const injuredId = "b-hurt";
    useManagerStore.setState({
      boxers: [
        ...useManagerStore.getState().boxers.filter((x) => x.isRival || x.id === a.id),
        {
          ...a,
          id: idleId,
          name: "Idle",
          createdAt: new Date().toISOString(),
        },
      ],
      gymState: {
        ...useManagerStore.getState().gymState,
        extraSlots: 1,
      },
    });
    useManagerStore.setState({
      boxers: [
        ...useManagerStore.getState().boxers,
        {
          ...a,
          id: injuredId,
          name: "Herido",
          createdAt: new Date().toISOString(),
          injury: {
            severity: "leve",
            untilDate: "2026-03-09",
            source: "test",
          },
        },
      ],
    });
    useManagerStore.getState().trainBoxer(a.id, [
      { sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }] },
    ]);
    passDays(1);
    const log = useManagerStore
      .getState()
      .dayLog.find((d) => d.date === START)!;
    const trained = log.training.find((t) => t.boxerId === a.id)!;
    const idle = log.training.find((t) => t.boxerId === idleId)!;
    const hurt = log.training.find((t) => t.boxerId === injuredId)!;
    expect(trained.status).toBe("trained");
    expect(trained.sessions.length).toBeGreaterThan(0);
    expect(idle.status).toBe("idle");
    expect(hurt.status).toBe("injured");
    expect(hurt.injuryDaysLeftBefore).toBe(7);
    expect(hurt.injuryDaysLeftAfter).toBe(6);
  });
});

describe("calendario por día (scheduleTraining)", () => {
  beforeEach(() => {
    setup("uid-schedule");
    useManagerStore.setState({
      gymState: { ...useManagerStore.getState().gymState, cash: 1000 },
    });
  });

  const store = () => useManagerStore.getState();

  it("programa un día futuro con fecha de juego, cobra y lo aplica al llegar", () => {
    const boxer = store().roster()[0]!;
    const res = store().scheduleTraining(boxer.id, "2026-03-04", [
      { type: "pesas" },
      { type: "saco", target: { kind: "move", id: "jab" } },
    ]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const cost = sessionCost({ type: "pesas" });
    expect(res.entry).toEqual({
      boxerId: boxer.id,
      gameDate: "2026-03-04",
      sessions: [
        { type: "pesas" },
        { type: "saco", target: { kind: "move", id: "jab" } },
      ],
      paid: cost,
    });
    expect(store().gymState.cash).toBe(1000 - cost);
    const jab = store().getBoxer(boxer.id)!.skills.jab;

    passDays(1);
    expect(store().trainingSchedule).toHaveLength(1);
    expect(store().getBoxer(boxer.id)!.skills.jab).toBe(jab);

    passDays(1);
    expect(store().gameDate).toBe("2026-03-04");
    expect(store().trainingSchedule).toHaveLength(0);
    expect(store().getBoxer(boxer.id)!.skills.jab).toBeGreaterThan(jab);
    const log = store().dayLog.find((d) => d.date === "2026-03-04")!;
    expect(log.training.find((t) => t.boxerId === boxer.id)?.status).toBe("trained");
  });

  it("rechaza pasado, hoy, más de 7 días, más de 2 sesiones y días repetidos", () => {
    const boxer = store().roster()[0]!;
    const one = [{ type: "cuerda" as const }];
    expect(store().scheduleTraining(boxer.id, "2026-03-01", one).ok).toBe(false);
    expect(store().scheduleTraining(boxer.id, START, one).ok).toBe(false);
    expect(store().scheduleTraining(boxer.id, "2026-03-10", one).ok).toBe(false);
    expect(store().scheduleTraining(boxer.id, "2026-03-09", one).ok).toBe(true);
    expect(
      store().scheduleTraining(boxer.id, "2026-03-05", [
        { type: "cuerda" },
        { type: "cuerda" },
        { type: "cuerda" },
      ]).ok,
    ).toBe(false);
    expect(store().scheduleTraining(boxer.id, "2026-03-09", one).ok).toBe(false);
  });

  it("respeta la pelea: víspera solo descanso y nada después de la pelea", () => {
    const boxer = store().roster()[0]!;
    addFight(boxer.id, "2026-03-05");
    expect(
      store().scheduleTraining(boxer.id, "2026-03-04", [{ type: "cardio" }]).ok,
    ).toBe(false);
    expect(
      store().scheduleTraining(boxer.id, "2026-03-04", [{ type: "descanso" }]).ok,
    ).toBe(true);
    expect(
      store().scheduleTraining(boxer.id, "2026-03-05", [{ type: "cardio" }]).ok,
    ).toBe(false);
    expect(
      store().scheduleTraining(boxer.id, "2026-03-06", [{ type: "cardio" }]).ok,
    ).toBe(false);
  });

  it("cancelar devuelve lo pagado", () => {
    const boxer = store().roster()[0]!;
    store().scheduleTraining(boxer.id, "2026-03-03", [{ type: "cardio" }]);
    expect(store().gymState.cash).toBe(1000 - sessionCost({ type: "cardio" }));
    const res = store().cancelScheduledTraining(boxer.id, "2026-03-03");
    expect(res).toEqual({ ok: true, refunded: sessionCost({ type: "cardio" }) });
    expect(store().trainingSchedule).toEqual([]);
    expect(store().gymState.cash).toBe(1000);
  });

  it("si el boxeador se lesiona antes del día, se devuelve y no entrena", () => {
    const boxer = store().roster()[0]!;
    store().scheduleTraining(boxer.id, "2026-03-03", [{ type: "cardio" }]);
    useManagerStore.setState({
      boxers: store().boxers.map((b) =>
        b.id === boxer.id
          ? { ...b, injury: { severity: "leve", untilDate: "2026-03-08", source: "test" } }
          : b,
      ),
    });
    const vit = store().getBoxer(boxer.id)!.vitalidad;
    passDays(1);
    expect(store().trainingSchedule).toEqual([]);
    expect(store().getBoxer(boxer.id)!.vitalidad).toBe(vit);
    expect(store().gymState.cash).toBeGreaterThanOrEqual(
      1000 - sessionCost({ type: "cardio" }),
    );
    expect(
      store().gymState.ledger.some((l) => /Devolución/.test(l.label)),
    ).toBe(true);
  });

  it("migra el plan multi-día de guardados viejos a entradas con fecha", () => {
    const boxer = store().roster()[0]!;
    const snap = JSON.parse(localStorage.getItem("bm-manager-v1:uid-schedule")!);
    delete snap.trainingSchedule;
    snap.pendingTraining = [
      {
        boxerId: boxer.id,
        nextDate: "2026-03-03",
        days: [{ sessions: [{ type: "cardio" }] }, { sessions: [] }, { sessions: [{ type: "pesas" }] }],
      },
    ];
    localStorage.setItem("bm-manager-v1:uid-schedule", JSON.stringify(snap));
    store().clear();
    store().loadForUid("uid-schedule");
    expect(store().trainingSchedule).toEqual([
      { boxerId: boxer.id, gameDate: "2026-03-03", sessions: [{ type: "cardio" }], paid: 0 },
      { boxerId: boxer.id, gameDate: "2026-03-05", sessions: [{ type: "pesas" }], paid: 0 },
    ]);
    const saved = JSON.parse(localStorage.getItem("bm-manager-v1:uid-schedule")!);
    expect(saved.pendingTraining).toBeUndefined();
    expect(saved.trainingSchedule).toHaveLength(2);
  });
});
