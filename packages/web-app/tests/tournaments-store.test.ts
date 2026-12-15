import { beforeEach, describe, expect, it } from "vitest";
import { getEventConfig } from "@boxing-manager/sim-core/events";
import { useManagerStore } from "../src/stores/managerStore";

const store = () => useManagerStore.getState();
const START = "2026-03-02";

function seed(cash = 5000) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-tournaments");
  useManagerStore.setState({
    gameDate: START,
    gymState: { ...store().gymState, cash, weekBalanceStart: cash },
  });
}

function addBoxer() {
  return store().addBoxer({
    name: "Ana Ruiz",
    nickname: "La Sombra",
    weightClass: "ligero",
    fuerza: 45,
    agilidad: 70,
    vitalidad: 45,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 30, cross: 28 },
    age: 20,
    popularity: 8,
  });
}

describe("torneos con inscripción", () => {
  beforeEach(() => seed());

  it("inscribe, cobra cuota y cierra al llenar cupo generando peleas", async () => {
    const config = getEventConfig("liga_local")!;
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
        entryFee: config.entryFee,
        fightDays: [...config.fightDays],
        fatigueApplies: config.fatigueApplies,
        desertionPenalty: config.desertionPenalty,
        prizes: config.prizes,
        instanceId: null,
        instanceStatus: null,
      },
    };

    // Fill cupo with one player; close fills NPCs.
    // Force tiny cupo by registering until close via config maxEntrants=4 —
    // close manually by advancing past deadline after one enroll.
    const res = await store().enrollInListing({
      listing,
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(res.ok).toBe(true);
    if (!res.ok) throw new Error(res.reason);
    expect(store().gymState.cash).toBe(cash - config.entryFee);
    expect(res.tournamentId).toBeTruthy();

    // Jump to deadline to auto-close on day advance.
    const t = store().tournaments.find((x) => x.id === res.tournamentId)!;
    useManagerStore.setState({ gameDate: t.registrationDeadline });
    const adv = store().advanceToNextDay();
    expect(adv.ok).toBe(true);
    const closed = store().tournaments.find((x) => x.id === res.tournamentId)!;
    expect(closed.status).toBe("in_progress");
    expect(closed.matches.some((m) => m.status === "scheduled")).toBe(true);
    expect(
      store().events.some(
        (e) => e.tournamentId === closed.id && e.boxerId === b.id,
      ),
    ).toBe(true);
  });

  it("desertar pierde cuota y fama configurable", async () => {
    const config = getEventConfig("torneo_novatos")!;
    const b = addBoxer();
    const fame = store().getBoxer(b.id)!.popularity;
    const listing = {
      id: config.id,
      kind: "novatos" as const,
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
        entryFee: config.entryFee,
        fightDays: [...config.fightDays],
        fatigueApplies: config.fatigueApplies,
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
    const desert = store().desertTournament(res.tournamentId!, b.id);
    expect(desert.ok).toBe(true);
    expect(store().getBoxer(b.id)!.popularity).toBe(
      fame - config.desertionPenalty.fame,
    );
    expect(
      store().tournaments
        .find((t) => t.id === res.tournamentId)!
        .entrants.find((e) => e.boxerId === b.id)!.status,
    ).toBe("deserted");
  });
});
