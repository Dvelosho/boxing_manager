import { beforeEach, describe, expect, it } from "vitest";
import {
  CIRCUIT_RIVAL_IDS,
  DEFAULT_RIVALS,
  mapLegacyRivalId,
  pickCircuitRivalId,
  seedRivals,
} from "../src/data/rivals";
import { pickTutorialRivalId } from "../src/data/tutorialFlow";
import { useManagerStore } from "../src/stores/managerStore";
import { faceKey, facesEqual } from "../src/data/boxerFaces";

describe("circuit rivals", () => {
  beforeEach(() => {
    localStorage.clear();
    useManagerStore.getState().clear();
  });

  it("hay exactamente 5 rivales básicos con cara y gym distintos", () => {
    expect(DEFAULT_RIVALS).toHaveLength(5);
    expect(CIRCUIT_RIVAL_IDS).toHaveLength(5);
    const faces = new Set(DEFAULT_RIVALS.map((r) => faceKey(r.face)));
    const gyms = new Set(DEFAULT_RIVALS.map((r) => r.gymName));
    const logos = new Set(
      DEFAULT_RIVALS.map((r) =>
        r.gymLogo.layers.map((l) => `${l.sourceId}:${l.color}`).join("|"),
      ),
    );
    expect(faces.size).toBe(5);
    expect(gyms.size).toBe(5);
    expect(logos.size).toBe(5);
    for (const r of DEFAULT_RIVALS) {
      expect(r.isRival).toBe(true);
      expect(r.gymLogo.layers).toHaveLength(3);
      expect(r.fuerza + r.agilidad + r.vitalidad).toBeGreaterThanOrEqual(120);
      expect(r.fuerza + r.agilidad + r.vitalidad).toBeLessThanOrEqual(140);
    }
    const seeded = seedRivals("2026-01-01");
    expect(seeded).toHaveLength(5);
    expect(facesEqual(seeded[0]!.face!, DEFAULT_RIVALS[0]!.face)).toBe(true);
    expect(seeded[0]!.gymName).toBe(DEFAULT_RIVALS[0]!.gymName);
  });

  it("pickCircuitRivalId es determinista y evita exclusiones", () => {
    const a = pickCircuitRivalId({ key: "gym-a", salt: 1 });
    const b = pickCircuitRivalId({ key: "gym-a", salt: 1 });
    expect(a).toBe(b);
    expect(CIRCUIT_RIVAL_IDS).toContain(a);
    const other = pickCircuitRivalId({
      key: "gym-a",
      salt: 2,
      excludeIds: [a],
    });
    expect(other).not.toBe(a);
    expect(CIRCUIT_RIVAL_IDS).toContain(other);
  });

  it("tutorial elige rivales distintos por pelea con la misma semilla de partida", () => {
    const key = "uid:gym";
    const first = pickTutorialRivalId({ key, index: 1 });
    const second = pickTutorialRivalId({
      key,
      index: 2,
      excludeIds: [first],
    });
    expect(first).not.toBe(second);
    expect(pickTutorialRivalId({ key, index: 1 })).toBe(first);
  });

  it("remapéa rivales viejos al circuito", () => {
    expect(mapLegacyRivalId("rival-el-martillo")).toBe("rival-relampago");
    expect(mapLegacyRivalId("rival-la-cobra")).toBe("rival-roca");
    expect(mapLegacyRivalId("rival-tutorial-1-deadbeef")).toMatch(/^rival-/);
    expect(mapLegacyRivalId("rival-relampago")).toBe("rival-relampago");
  });

  it("al cargar una partida vieja remapea eventos y siembra el circuito", () => {
    const uid = "uid-legacy-rivals";
    localStorage.setItem(
      `bm-manager-v1:${uid}`,
      JSON.stringify({
        version: 1,
        uid,
        gym: null,
        boxers: [
          {
            id: "rival-el-martillo",
            name: "Tomás Ríos",
            nickname: "El Martillo",
            weightClass: "mediano",
            fuerza: 72,
            agilidad: 52,
            vitalidad: 60,
            style: "fajador",
            learnedGuards: ["alta"],
            skills: { jab: 55 },
            wins: 8,
            losses: 2,
            draws: 0,
            popularity: 30,
            isRival: true,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
          {
            id: "boxer-1",
            name: "Jugador",
            nickname: "Yo",
            weightClass: "welter",
            fuerza: 40,
            agilidad: 40,
            vitalidad: 40,
            style: "estilista",
            learnedGuards: ["alta", "baja"],
            skills: { jab: 30, cross: 30 },
            wins: 0,
            losses: 0,
            draws: 0,
            isRival: false,
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
        events: [
          {
            id: "event-1",
            date: "2026-01-01",
            time: "09:00",
            eventType: "friendly",
            rounds: 3,
            boxerId: "boxer-1",
            rivalId: "rival-el-martillo",
            status: "done",
            createdAt: "2026-01-01T00:00:00.000Z",
          },
        ],
        gameDate: "2026-01-01",
        gameTime: "09:00",
        dayLog: [],
        trainingSchedule: [],
        updatedAt: "2026-01-01T00:00:00.000Z",
      }),
    );
    useManagerStore.getState().loadForUid(uid);
    const rivals = useManagerStore.getState().rivals();
    expect(rivals).toHaveLength(5);
    expect(rivals.some((r) => r.id === "rival-el-martillo")).toBe(false);
    expect(useManagerStore.getState().getEvent("event-1")!.rivalId).toBe(
      "rival-relampago",
    );
    expect(useManagerStore.getState().getBoxer("rival-relampago")).toBeTruthy();
  });

  it("el tutorial usa rivales del circuito sin duplicar al aceptar", () => {
    const store = () => useManagerStore.getState();
    store().loadForUid("uid-tut-rivals");
    store().setGym({ name: "Gym", city: "Santiago", country: "Chile" });
    const before = store().rivals().length;
    store().addBoxer({
      name: "Novato",
      nickname: "N",
      weightClass: "welter",
      fuerza: 35,
      agilidad: 35,
      vitalidad: 35,
      style: "estilista",
      learnedGuards: ["alta", "baja"],
      skills: { jab: 30, cross: 30 },
      age: 20,
      heightCm: 175,
      tutorialChosenMoves: ["jab", "cross"],
    });
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    expect(store().acceptTutorial(mail.id).ok).toBe(true);
    expect(store().rivals()).toHaveLength(before);
    const rivalId = store().tutorial.rivalIds[0]!;
    expect(CIRCUIT_RIVAL_IDS).toContain(rivalId);
    expect(store().getEvent(store().tutorial.fightIds[0]!)!.rivalId).toBe(
      rivalId,
    );

    // Fight 2 after train must not repeat fight 1 rival.
    store().acknowledgeTutorialIntro();
    const e1 = store().getEvent(store().tutorial.fightIds[0]!)!;
    store().finishEvent(e1.id, {
      outcome: "win",
      method: "decision",
      summary: "ok",
      punches: { player: 10, rival: 5 },
      finishedAt: new Date().toISOString(),
    });
    store().acknowledgeTutorialPostFight1();
    expect(store().runTutorialTraining().ok).toBe(true);
    expect(store().tutorial.rivalIds[1]).toBeTruthy();
    expect(store().tutorial.rivalIds[1]).not.toBe(rivalId);
    expect(store().rivals()).toHaveLength(before);
  });
});
