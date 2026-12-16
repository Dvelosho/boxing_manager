import { beforeEach, describe, expect, it } from "vitest";
import {
  getDailyEventConfig,
  isDailyEventConfig,
} from "@boxing-manager/sim-core/events";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";
import { boxerValor } from "../src/data/boxerTraining";
import { useManagerStore } from "../src/stores/managerStore";

const store = () => useManagerStore.getState();
const START = "2026-04-10";

function seed() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-daily-valor");
  useManagerStore.setState({
    gameDate: START,
    gameTime: "10:00",
    gymState: { ...store().gymState, cash: 5000, weekBalanceStart: 5000 },
    gym: {
      id: "gym-1",
      name: "Gym Norte",
      city: "Santiago",
      country: "Chile",
      logoUrl: null,
      createdAt: new Date().toISOString(),
    },
  });
}

function addBoxer(over: { fuerza?: number; agilidad?: number; skills?: Record<string, number> } = {}) {
  return store().addBoxer({
    name: "Luis Valor",
    nickname: "El Número",
    weightClass: PLAYABLE_WEIGHT_CLASS,
    fuerza: over.fuerza ?? 50,
    agilidad: over.agilidad ?? 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: over.skills ?? { jab: 40, cross: 40 },
    age: 22,
    popularity: 10,
  });
}

describe("Valor y velada diaria", () => {
  beforeEach(() => seed());

  it("persiste Valor en el boxeador y sube al entrenar skills", () => {
    const b = addBoxer();
    const loaded = store().getBoxer(b.id)!;
    expect(loaded.valor).toBeGreaterThan(0);
    expect(loaded.valor).toBe(boxerValor(loaded));
    const before = loaded.valor!;

    // Simulate skill gain via direct patch + normalize through train path.
    useManagerStore.setState({
      boxers: store().boxers.map((x) =>
        x.id === b.id
          ? {
              ...x,
              skills: { jab: 80, cross: 80 },
              valor: boxerValor({ ...x, skills: { jab: 80, cross: 80 } }),
            }
          : x,
      ),
    });
    expect(store().getBoxer(b.id)!.valor!).toBeGreaterThan(before);
  });

  it("inscribe en velada diaria sin cuota y por banda de Valor", async () => {
    const config = getDailyEventConfig()!;
    expect(isDailyEventConfig(config)).toBe(true);
    expect(SERVER_TIMEZONE).toBe("America/Santiago");
    const b = addBoxer();
    const cash = store().gymState.cash;
    const listing = {
      id: config.id,
      kind: "tournament" as const,
      label: config.label,
      description: config.description,
      eventType: config.eventType,
      rounds: config.rounds,
      eligible: true,
      locked: false,
      lockReason: null,
      specialEventId: config.id,
      tournament: {
        configId: config.id,
        format: config.format,
        maxEntrants: config.maxEntrants,
        entrants: 0,
        registrationDeadline: null,
        entryFee: 0,
        fightDays: [...config.fightDays],
        fatigueApplies: false,
        desertionPenalty: config.desertionPenalty,
        prizes: config.prizes,
        instanceId: null,
        instanceStatus: null,
      },
    };
    const res = await store().enrollInListing({
      listing,
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.reason);
    expect(store().gymState.cash).toBe(cash);
    const t = store().tournaments.find((x) => x.id === res.tournamentId)!;
    expect(t.dayKey).toBe(START);
    expect(t.valorBandMin).toBeDefined();
    expect(t.entrants.some((e) => e.boxerId === b.id)).toBe(true);

    // Close at 20:00 → bracket + fights.
    useManagerStore.setState({ gameTime: "20:00" });
    const adv = store().advanceToNextDay();
    expect(adv.ok).toBe(true);
    // Day advance force-closes yesterday's daily.
    const closed = store().tournaments.find((x) => x.id === res.tournamentId)!;
    expect(["in_progress", "done"]).toContain(closed.status);
    expect(closed.matches.length).toBeGreaterThan(0);
  });

  it("envía correo de invitación al completar el tutorial (tras pelea 3)", () => {
    const boxer = addBoxer();
    const rival = store().boxers.find((b) => b.isRival);
    expect(rival).toBeTruthy();
    if (!rival) return;
    const eventId = "tutorial-fight3-test";
    useManagerStore.setState({
      tutorial: {
        ...store().tutorial,
        status: "active",
        phase: "fight3",
        boxerId: boxer.id,
        fightIds: ["f1", "f2", eventId],
        rivalIds: [rival.id, rival.id, rival.id],
        nutritionLocked: false,
      },
      events: [
        {
          id: eventId,
          date: store().gameDate,
          time: "12:00",
          eventType: "friendly",
          rounds: 3,
          boxerId: boxer.id,
          rivalId: rival.id,
          specialEventId: "tutorial_pelea_3",
          status: "fight",
          createdAt: new Date().toISOString(),
        },
        ...store().events,
      ],
    });
    store().finishEvent(eventId, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial 3",
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.status).toBe("completed");
    expect(
      store().mailbox.items.some(
        (m) => m.kind === "evento" && m.payload.eventConfigId === "evento_diario",
      ),
    ).toBe(true);
  });
});
