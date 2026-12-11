import { beforeEach, describe, expect, it } from "vitest";
import { dayRecovery, fatigueConfig } from "@boxing-manager/sim-core/fatigue";
import { useManagerStore } from "../src/stores/managerStore";
import { boutInputFor } from "../src/data/fightSetup";
import { fatigueWarningText, projectFatigue } from "../src/data/boxerFatigue";
import { passDays } from "./helpers/time";

const START = "2026-03-02";
const juvenil = { vitalidad: 50, ageBracketId: "juvenil" };

function setup(uid = "uid-fatigue") {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid(uid);
  useManagerStore.setState({ gameDate: START });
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

function setFatigue(boxerId: string, fatigue: number, restedOn: string | null = null) {
  useManagerStore.setState({
    boxers: useManagerStore
      .getState()
      .boxers.map((b) => (b.id === boxerId ? { ...b, fatigue, restedOn } : b)),
  });
}

const fatigueOf = (id: string) => useManagerStore.getState().getBoxer(id)!.fatigue!;

describe("fatiga: migración", () => {
  it("un boxeador guardado sin fatiga empieza fresco", () => {
    localStorage.clear();
    useManagerStore.getState().clear();
    localStorage.setItem(
      "bm-manager-v1:uid-old",
      JSON.stringify({
        version: 1,
        uid: "uid-old",
        gym: null,
        gameDate: START,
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
            wins: 0,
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
    expect(b.fatigue).toBe(0);
    expect(b.fatigueDate).toBe(START);
    expect(b.restedOn).toBeNull();
  });
});

describe("fatiga en el día a día", () => {
  let id: string;
  beforeEach(() => {
    id = setup().id;
  });

  it("entrenar suma carga (la 2.ª sesión pesa más) y la noche recupera", () => {
    const res = useManagerStore.getState().trainBoxer(id, [
      { sessions: [{ type: "cuerda" }, { type: "saco", target: { kind: "move", id: "jab" } }] },
    ]);
    expect(res.ok).toBe(true);
    expect(fatigueOf(id)).toBe(8 + 10 * fatigueConfig.secondSessionMult);
    if (res.ok) expect(res.report.fatigue).toEqual({ from: 0, to: 20.5 });
    passDays(1);
    expect(fatigueOf(id)).toBeCloseTo(20.5 - dayRecovery("two", juvenil), 1);
    expect(useManagerStore.getState().getBoxer(id)!.fatigueDate).toBe("2026-03-03");
  });

  it("un descanso explícito recupera más que un día sin programar y da el bonus", () => {
    setFatigue(id, 40);
    passDays(1);
    const idle = fatigueOf(id);
    expect(idle).toBeCloseTo(40 - dayRecovery("idle", juvenil), 1);
    expect(useManagerStore.getState().getBoxer(id)!.restedOn).toBeNull();

    setFatigue(id, 40);
    const rest = useManagerStore.getState().trainBoxer(id, [{ sessions: [{ type: "descanso" }] }]);
    expect(rest.ok).toBe(true);
    passDays(1);
    const rested = fatigueOf(id);
    expect(rested).toBeLessThan(idle);
    const today = useManagerStore.getState().gameDate;
    expect(useManagerStore.getState().getBoxer(id)!.restedOn).toBe(today);

    const res = useManagerStore.getState().trainBoxer(id, [{ sessions: [{ type: "cuerda" }] }]);
    expect(res.ok && res.report.days[0]!.sessions[0]!.fatigueMult).toBeCloseTo(
      fatigueConfig.gain.restedBonus,
    );
  });

  it("lo programado se resuelve con la fatiga de ese día", () => {
    setFatigue(id, 90);
    const s = useManagerStore.getState();
    expect(s.scheduleTraining(id, "2026-03-03", [{ type: "cuerda" }]).ok).toBe(true);
    passDays(1);
    const log = useManagerStore
      .getState()
      .dayLog.find((d) => d.date === "2026-03-03")!
      .training.find((t) => t.boxerId === id)!;
    expect(log.status).toBe("trained");
    // 90 − idle recovery, then cuerda: tired, still trains.
    expect(fatigueOf(id)).toBeCloseTo(90 - dayRecovery("idle", juvenil) + 8, 1);
  });

  it("pelear suma fatiga (más si pierde por KO) y la pelea arranca con menos energía", () => {
    const store = useManagerStore.getState();
    const rival = store.rivals()[0]!;
    const ev = store.createEvent({
      date: START,
      eventType: "regional",
      boxerId: id,
      rivalId: rival.id,
    });
    setFatigue(id, 100);
    const player = useManagerStore.getState().getBoxer(id)!;
    const input = boutInputFor(ev, player, useManagerStore.getState().getBoxer(rival.id)!);
    expect(input.fighter1.startEnergy).toBeCloseTo(1 - fatigueConfig.fight.startEnergyMaxPenalty);
    expect(input.fighter2.startEnergy).toBeUndefined();

    setFatigue(id, 0);
    useManagerStore.getState().finishEvent(ev.id, {
      outcome: "loss",
      method: "ko",
      round: 3,
      summary: "KO",
      finishedAt: new Date().toISOString(),
    });
    expect(fatigueOf(id)).toBe(
      fatigueConfig.fight.loadBase +
        3 * fatigueConfig.fight.loadPerRound +
        fatigueConfig.fight.loadKoLoss,
    );
    expect(useManagerStore.getState().getBoxer(id)!.lastBoutDate).toBe(START);
  });

  it("sobreentrenar acaba en lesión leve que bloquea el entrenamiento", () => {
    let hurtOn: string | null = null;
    for (let day = 0; day < 80 && !hurtOn; day++) {
      setFatigue(id, 100);
      const res = useManagerStore.getState().trainBoxer(id, [
        { sessions: [{ type: "cuerda" }, { type: "sombra" }] },
      ]);
      if (res.ok && res.report.injury) hurtOn = useManagerStore.getState().gameDate;
      passDays(1);
    }
    expect(hurtOn).not.toBeNull();
    const injury = useManagerStore.getState().getBoxer(id)!.injury;
    expect(injury?.source).toBe(fatigueConfig.injury.source);
    expect(injury?.severity).toBe("leve");
  });
});

describe("proyección y avisos", () => {
  it("proyecta la fatiga de días futuros con lo programado", () => {
    const b = setup("uid-proj");
    setFatigue(b.id, 50);
    const s = useManagerStore.getState();
    expect(s.scheduleTraining(b.id, "2026-03-03", [{ type: "cuerda" }, { type: "sombra" }]).ok).toBe(true);
    const boxer = useManagerStore.getState().getBoxer(b.id)!;
    const ctx = {
      gameDate: START,
      dayLog: useManagerStore.getState().dayLog,
      schedule: useManagerStore.getState().trainingSchedule,
    };
    const today = projectFatigue(boxer, { ...ctx, date: START });
    expect(today.fatigue).toBe(50);
    const tomorrow = projectFatigue(boxer, { ...ctx, date: "2026-03-03" });
    expect(tomorrow.fatigue).toBeCloseTo(50 - dayRecovery("idle", juvenil), 1);
    const after = projectFatigue(boxer, { ...ctx, date: "2026-03-04" });
    expect(after.fatigue).toBeCloseTo(tomorrow.fatigue - dayRecovery("two", juvenil), 1);
  });

  it("textos de aviso", () => {
    expect(fatigueWarningText(10, 25, 0)).toBeNull();
    expect(fatigueWarningText(45, 60, 0)).toMatch(/podría lesionarse/);
    expect(fatigueWarningText(45, 50, 0)).toMatch(/Llega cansado/);
    expect(fatigueWarningText(85, 100, 0.06)).toMatch(/Está agotado.*6 %/);
  });
});
