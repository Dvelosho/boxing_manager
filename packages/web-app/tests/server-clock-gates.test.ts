import { beforeEach, describe, expect, it, vi } from "vitest";
import { getDailyEventConfig } from "@boxing-manager/sim-core/events";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";

const syncServerClock = vi.fn(async () => true);
const serverClockEnforced = vi.fn(() => true);
const canUseServerClockForGates = vi.fn(() => true);
const authoritativeServerHm = vi.fn(() => "12:00");

vi.mock("../src/lib/serverClock", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/serverClock")>(
    "../src/lib/serverClock",
  );
  return {
    ...actual,
    syncServerClock: (...args: unknown[]) => syncServerClock(...args),
    serverClockEnforced: () => serverClockEnforced(),
    canUseServerClockForGates: () => canUseServerClockForGates(),
    authoritativeServerHm: () => authoritativeServerHm(),
  };
});

// Import after mock so managerStore binds to mocked helpers.
const { useManagerStore } = await import("../src/stores/managerStore");

const store = () => useManagerStore.getState();

function dailyListing() {
  const config = getDailyEventConfig()!;
  return {
    id: config.id,
    kind: "special" as const,
    label: config.label,
    popularityMin: 0,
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
}

describe("gates de velada con hora de servidor", () => {
  beforeEach(() => {
    localStorage.clear();
    syncServerClock.mockClear();
    serverClockEnforced.mockReset();
    canUseServerClockForGates.mockReset();
    authoritativeServerHm.mockReset();
    serverClockEnforced.mockReturnValue(true);
    canUseServerClockForGates.mockReturnValue(true);
    authoritativeServerHm.mockReturnValue("12:00");
    syncServerClock.mockResolvedValue(true);

    store().clear();
    store().loadForUid("uid-server-clock");
    useManagerStore.setState({
      gameDate: "2026-04-10",
      gameTime: "10:00",
      gym: {
        id: "gym-1",
        name: "Gym Norte",
        city: "Santiago",
        country: "Chile",
        logoUrl: null,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });
    store().addBoxer({
      name: "Luis Valor",
      nickname: "El Número",
      weightClass: PLAYABLE_WEIGHT_CLASS,
      fuerza: 50,
      agilidad: 50,
      vitalidad: 50,
      style: "estilista",
      learnedGuards: ["alta", "baja"],
      skills: { jab: 40, cross: 40 },
      age: 22,
      popularity: 10,
    });
  });

  it("sin sync no deja inscribir en la velada", async () => {
    canUseServerClockForGates.mockReturnValue(false);
    syncServerClock.mockResolvedValue(false);

    const boxer = store().roster()[0]!;
    const res = await store().enrollInListing({
      listing: dailyListing(),
      boxerId: boxer.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.reason).toMatch(/hora de servidor/i);
  });

  it("tras 20:00 Chile inscribe la velada del día siguiente", async () => {
    authoritativeServerHm.mockReturnValue("20:00");
    useManagerStore.setState({ gameTime: "10:00" });
    const { setServerClockOffsetForTests } = await import(
      "../src/lib/serverClock"
    );
    const { dailyEnrollmentDayKey, serverClockHm } = await import(
      "@boxing-manager/sim-core/serverTime"
    );
    const candidates = [
      new Date("2026-04-11T00:00:00.000Z"),
      new Date("2026-04-11T01:00:00.000Z"),
      new Date("2026-04-11T02:00:00.000Z"),
      new Date("2026-04-11T03:00:00.000Z"),
    ];
    const evening = candidates.find((d) => serverClockHm(d) >= "20:00")!;
    setServerClockOffsetForTests(evening.getTime() - Date.now());
    const expectedDay = dailyEnrollmentDayKey(evening);

    const boxer = store().roster()[0]!;
    const res = await store().enrollInListing({
      listing: dailyListing(),
      boxerId: boxer.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      const t = store().tournaments.find((x) => x.id === res.tournamentId);
      expect(t?.dayKey).toBe(expectedDay);
    }
  });

  it("antes de 20:00 Chile permite inscripción", async () => {
    authoritativeServerHm.mockReturnValue("19:30");

    const boxer = store().roster()[0]!;
    const res = await store().enrollInListing({
      listing: dailyListing(),
      boxerId: boxer.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(res.ok).toBe(true);
  });
});
