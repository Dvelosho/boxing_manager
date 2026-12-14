import { describe, expect, it } from "vitest";
import {
  applyMatchResult,
  canRegisterBoxer,
  closeRegistration,
  createTournamentInstance,
  desertEntrant,
  eventCardCopy,
  formatLabel,
  generateRoundRobin,
  generateSingleElimination,
  generateSingleFight,
  getEventConfig,
  listEventConfigs,
  migrateTournaments,
  pickNpcFillIds,
  registerEntrant,
  resolveFightDates,
  shouldCloseRegistration,
  type EventConfig,
  type TournamentInstance,
} from "../src/events.js";
import { FIGHT_COOLDOWN_DAYS } from "../src/fightCooldown.js";
import { daysBetween } from "../src/training.js";

function cfg(over: Partial<EventConfig> = {}): EventConfig {
  const base = getEventConfig("torneo_novatos")!;
  return { ...base, ...over };
}

describe("EventConfig catalog", () => {
  it("loads configurable events with required fields", () => {
    const list = listEventConfigs();
    expect(list.length).toBeGreaterThanOrEqual(4);
    for (const e of list) {
      expect(e.maxEntrants).toBeGreaterThan(0);
      expect(e.fightDays.length).toBeGreaterThan(0);
      expect(e.entryFee).toBeGreaterThanOrEqual(0);
      expect(e.desertionPenalty.fame).toBeGreaterThanOrEqual(0);
      expect(eventCardCopy(e).closeHint.length).toBeGreaterThan(10);
      expect(formatLabel(e.format).length).toBeGreaterThan(3);
    }
  });

  it("supports the three formats with defaults", () => {
    expect(listEventConfigs().some((e) => e.format === "single_elimination")).toBe(
      true,
    );
    expect(listEventConfigs().some((e) => e.format === "round_robin")).toBe(true);
    expect(listEventConfigs().some((e) => e.format === "single_fight")).toBe(true);
  });
});

describe("registration", () => {
  it("registers a boxer and closes when cupo fills", () => {
    const config = cfg({ maxEntrants: 2, registrationDeadline: 10 });
    let t = createTournamentInstance(config, "2026-03-01", "t1");
    const a = registerEntrant(t, config, { boxerId: "p1", gameDate: "2026-03-01" });
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(a.closed).toBe(false);
    t = a.tournament;
    const b = registerEntrant(t, config, { boxerId: "p2", gameDate: "2026-03-02" });
    expect(b.ok).toBe(true);
    if (!b.ok) return;
    expect(b.closed).toBe(true);
    expect(b.tournament.entrants).toHaveLength(2);
  });

  it("blocks double registration and post-deadline", () => {
    const config = cfg({ maxEntrants: 4, registrationDeadline: 5 });
    const t = createTournamentInstance(config, "2026-03-01", "t2");
    const first = registerEntrant(t, config, {
      boxerId: "p1",
      gameDate: "2026-03-01",
    });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(
      canRegisterBoxer(first.tournament, config, "p1", "2026-03-02"),
    ).toMatch(/ya está inscrito/i);
    expect(
      canRegisterBoxer(first.tournament, config, "p2", "2026-03-10"),
    ).toMatch(/fecha límite/i);
  });

  it("shouldCloseRegistration on deadline or full cupo", () => {
    const config = cfg({ maxEntrants: 2, registrationDeadline: 3 });
    const t = createTournamentInstance(config, "2026-03-01", "t3");
    expect(shouldCloseRegistration(t, config, "2026-03-01")).toBe(false);
    expect(shouldCloseRegistration(t, config, "2026-03-04")).toBe(true);
    const filled: TournamentInstance = {
      ...t,
      entrants: [
        {
          boxerId: "a",
          isNpc: false,
          enrolledOn: "2026-03-01",
          feePaid: 50,
          status: "registered",
        },
        {
          boxerId: "b",
          isNpc: false,
          enrolledOn: "2026-03-01",
          feePaid: 50,
          status: "registered",
        },
      ],
    };
    expect(shouldCloseRegistration(filled, config, "2026-03-01")).toBe(true);
  });
});

describe("close + brackets", () => {
  const pool = [
    { id: "rival-relampago", levelScore: 6, levelId: "novato" },
    { id: "rival-roca", levelScore: 5, levelId: "novato" },
    { id: "rival-esquina", levelScore: 7, levelId: "novato" },
    { id: "rival-halcon", levelScore: 8, levelId: "novato" },
    { id: "rival-muro", levelScore: 4, levelId: "novato" },
  ];

  it("fills empty slots with similar NPCs and builds single-elim bracket", () => {
    const config = cfg({
      format: "single_elimination",
      maxEntrants: 4,
      fightDays: [0, 3],
    });
    let t = createTournamentInstance(config, "2026-03-01", "bracket-1");
    const reg = registerEntrant(t, config, {
      boxerId: "player-1",
      gameDate: "2026-03-01",
      feePaid: config.entryFee,
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    t = reg.tournament;
    const closed = closeRegistration({
      tournament: t,
      config,
      closedOn: "2026-03-05",
      playerScores: [{ id: "player-1", levelScore: 6 }],
      npcPool: pool,
      seedKey: "gym:1",
    });
    expect(closed.npcIds.length).toBe(3);
    expect(closed.tournament.status).toBe("in_progress");
    expect(closed.tournament.entrants.filter((e) => e.status === "active")).toHaveLength(
      4,
    );
    const scheduled = closed.tournament.matches.filter((m) => m.status === "scheduled");
    expect(scheduled.length).toBeGreaterThanOrEqual(1);
    // Fight days respect cooldown between rounds.
    const rounds = [...new Set(closed.tournament.matches.map((m) => m.roundIndex))].sort();
    expect(rounds[0]).toBe(0);
    expect(rounds.at(-1)).toBe(1);
    const d0 = closed.tournament.matches.find((m) => m.roundIndex === 0)!.date;
    const d1 = closed.tournament.matches.find((m) => m.roundIndex === 1)!.date;
    expect(daysBetween(d0, d1)).toBeGreaterThanOrEqual(FIGHT_COOLDOWN_DAYS);
  });

  it("generates round-robin matchdays and single fight", () => {
    const ids = ["a", "b", "c", "d"];
    const rr = generateRoundRobin("rr1", ids, ["2026-04-01", "2026-04-04", "2026-04-07"], 42);
    expect(rr.matches.filter((m) => m.status === "scheduled").length).toBe(6);
    expect(Object.keys(rr.points)).toHaveLength(4);

    const sf = generateSingleFight("sf1", ["p", "r"], ["2026-05-01"], 7);
    expect(sf).toHaveLength(1);
    expect(sf[0]!.status).toBe("scheduled");
    expect(sf[0]!.boxerAId && sf[0]!.boxerBId).toBeTruthy();
  });

  it("single-elim advances winner and marks loser eliminated", () => {
    const matches = generateSingleElimination(
      "se1",
      ["a", "b", "c", "d"],
      ["2026-06-01", "2026-06-04"],
      99,
    );
    const first = matches.find((m) => m.roundIndex === 0 && m.status === "scheduled")!;
    const winner = first.boxerAId!;
    const tournament: TournamentInstance = {
      id: "se1",
      configId: "torneo_novatos",
      status: "in_progress",
      openedOn: "2026-05-01",
      registrationDeadline: "2026-05-15",
      entrants: ["a", "b", "c", "d"].map((id) => ({
        boxerId: id,
        isNpc: false,
        enrolledOn: "2026-05-01",
        feePaid: 50,
        status: "active" as const,
      })),
      matches,
    };
    const next = applyMatchResult(tournament, cfg(), first.id, { winnerId: winner });
    const loser = first.boxerAId === winner ? first.boxerBId! : first.boxerAId!;
    expect(next.entrants.find((e) => e.boxerId === loser)?.status).toBe("eliminated");
    const finalSlot = Math.floor(first.slot / 2);
    const nextMatch = next.matches.find(
      (m) => m.roundIndex === 1 && m.slot === finalSlot,
    )!;
    expect(
      nextMatch.boxerAId === winner || nextMatch.boxerBId === winner,
    ).toBe(true);
  });

  it("pickNpcFillIds is deterministic", () => {
    const a = pickNpcFillIds(
      2,
      [{ id: "p", levelScore: 6 }],
      pool,
      cfg({ npcLevel: "novato" }),
      ["seed-a"],
    );
    const b = pickNpcFillIds(
      2,
      [{ id: "p", levelScore: 6 }],
      pool,
      cfg({ npcLevel: "novato" }),
      ["seed-a"],
    );
    expect(a).toEqual(b);
    expect(a).toHaveLength(2);
    expect(a.includes("p")).toBe(false);
  });
});

describe("desertion", () => {
  it("forfeits fee and applies configurable fame/extra fee", () => {
    const config = cfg({
      entryFee: 50,
      desertionPenalty: { fee: 25, fame: 4 },
    });
    let t = createTournamentInstance(config, "2026-03-01", "des-1");
    const reg = registerEntrant(t, config, {
      boxerId: "p1",
      gameDate: "2026-03-01",
      feePaid: 50,
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    t = reg.tournament;
    const d = desertEntrant(t, config, "p1");
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.feeForfeited).toBe(50);
    expect(d.extraFee).toBe(25);
    expect(d.fameLost).toBe(4);
    expect(d.tournament.entrants[0]!.status).toBe("deserted");
  });
});

describe("migrateTournaments", () => {
  it("returns empty for missing legacy saves", () => {
    expect(migrateTournaments(undefined)).toEqual([]);
    expect(migrateTournaments(null)).toEqual([]);
    expect(migrateTournaments({})).toEqual([]);
  });

  it("keeps well-formed instances", () => {
    const raw = [
      {
        id: "t",
        configId: "torneo_novatos",
        status: "open",
        openedOn: "2026-01-01",
        registrationDeadline: "2026-01-15",
        entrants: [],
        matches: [],
      },
    ];
    expect(migrateTournaments(raw)).toHaveLength(1);
  });
});

describe("resolveFightDates", () => {
  it("pads with cooldown when fightDays is short", () => {
    const dates = resolveFightDates("2026-07-01", [0], 3);
    expect(dates).toHaveLength(3);
    expect(daysBetween(dates[0]!, dates[1]!)).toBeGreaterThanOrEqual(
      FIGHT_COOLDOWN_DAYS,
    );
  });
});
