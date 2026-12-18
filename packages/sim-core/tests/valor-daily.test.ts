import { describe, expect, it } from "vitest";
import {
  computeValor,
  valorBandMin,
  valorBandMax,
  valorLabel,
} from "../src/career.js";
import {
  autoResolveNpcMatches,
  closeRegistration,
  createTournamentInstance,
  ensureDailyBandInstance,
  eventFightTime,
  getDailyEventConfig,
  isDailyEventConfig,
  prizeForRound,
  registerEntrant,
  shouldCloseRegistration,
} from "../src/events.js";
import {
  DAILY_EVENT_REGISTRATION_CLOSE_TIME,
  DAILY_EVENT_START_TIME,
  SERVER_TIMEZONE,
  dailyFightsStarted,
  dailyRegistrationOpen,
  dailyVeladaPhase,
  serverClockHm,
  timeReached,
} from "../src/serverTime.js";

describe("Valor", () => {
  it("usa la etiqueta Valor y bandas configurables", () => {
    expect(valorLabel()).toBe("Valor");
    expect(valorBandMin(47, 10)).toBe(40);
    expect(valorBandMax(47, 10)).toBe(50);
    expect(
      computeValor({
        baseStats: { fuerza: 50, agilidad: 50, vitalidad: 50 },
        skills: { jab: 50 },
      }),
    ).toBeGreaterThan(0);
  });
});

describe("serverTime", () => {
  it("centraliza America/Santiago y horarios de la velada", () => {
    expect(SERVER_TIMEZONE).toBe("America/Santiago");
    expect(DAILY_EVENT_REGISTRATION_CLOSE_TIME).toBe("20:00");
    expect(DAILY_EVENT_START_TIME).toBe("22:00");
    expect(timeReached("20:00", "20:00")).toBe(true);
    expect(timeReached("19:59", "20:00")).toBe(false);
    expect(serverClockHm(new Date("2026-06-15T23:00:00Z"))).toMatch(
      /^\d{2}:\d{2}$/,
    );
    expect(dailyVeladaPhase("19:59")).toBe("registration");
    expect(dailyVeladaPhase("20:00")).toBe("closed");
    expect(dailyVeladaPhase("22:00")).toBe("live");
    expect(dailyRegistrationOpen("19:59")).toBe(true);
    expect(dailyFightsStarted("22:00")).toBe(true);
  });
});

describe("evento diario", () => {
  const config = getDailyEventConfig()!;

  it("carga plantilla EventConfig diaria sin cuota ni fatiga", () => {
    expect(config).toBeTruthy();
    expect(isDailyEventConfig(config)).toBe(true);
    expect(config.maxEntrants).toBe(8);
    expect(config.format).toBe("single_elimination");
    expect(config.entryFee).toBe(0);
    expect(config.entryMode).toBe("valor");
    expect(config.fatigueApplies).toBe(false);
    expect(config.skipWeighIn).toBe(false);
    expect(config.intraEventCooldownExempt).toBe(true);
    expect(eventFightTime(config)).toBe("22:00");
    expect(prizeForRound(config, 0).cash).toBeGreaterThan(0);
    expect(prizeForRound(config, 2).fame).toBeGreaterThan(
      prizeForRound(config, 0).fame,
    );
  });

  it("arma brackets por banda de Valor", () => {
    let tournaments = [] as ReturnType<typeof ensureDailyBandInstance>["tournaments"];
    const a = ensureDailyBandInstance(tournaments, config, "2026-04-01", 42, "t-a");
    tournaments = a.tournaments;
    expect(a.instance.valorBandMin).toBe(40);
    const b = ensureDailyBandInstance(tournaments, config, "2026-04-01", 45, "t-b");
    expect(b.instance.id).toBe(a.instance.id);
    const c = ensureDailyBandInstance(b.tournaments, config, "2026-04-01", 55, "t-c");
    expect(c.instance.id).not.toBe(a.instance.id);
    expect(c.instance.valorBandMin).toBe(50);
  });

  it("cierra a las 20:00 del día y rellena NPCs de Valor cercano", () => {
    let t = createTournamentInstance(config, "2026-04-01", "daily-1", {
      dayKey: "2026-04-01",
      valorBandMin: 40,
      valorBandMax: 50,
    });
    expect(shouldCloseRegistration(t, config, "2026-04-01", "19:00")).toBe(
      false,
    );
    expect(shouldCloseRegistration(t, config, "2026-04-01", "20:00")).toBe(
      true,
    );
    expect(shouldCloseRegistration(t, config, "2026-04-02", "08:00")).toBe(
      true,
    );

    const reg = registerEntrant(t, config, {
      boxerId: "p1",
      gameDate: "2026-04-01",
      feePaid: 0,
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;
    t = reg.tournament;

    const pool = Array.from({ length: 12 }, (_, i) => ({
      id: `npc-${i}`,
      levelScore: 40 + (i % 8),
      levelId: "novato",
    }));
    const closed = closeRegistration({
      tournament: t,
      config,
      closedOn: "2026-04-01",
      playerScores: [{ id: "p1", levelScore: 42 }],
      npcPool: pool,
      seedKey: "test",
    });
    expect(closed.tournament.status).toBe("in_progress");
    expect(
      closed.tournament.entrants.filter((e) => e.status === "active"),
    ).toHaveLength(8);

    const scores = new Map<string, number>();
    for (const e of closed.tournament.entrants) {
      scores.set(e.boxerId, e.boxerId === "p1" ? 42 : 44);
    }
    const resolved = autoResolveNpcMatches(
      closed.tournament,
      config,
      scores,
      "test",
    );
    const npcPending = resolved.matches.filter((m) => {
      if (m.status !== "scheduled" || !m.boxerAId || !m.boxerBId) return false;
      const a = resolved.entrants.find((e) => e.boxerId === m.boxerAId);
      const b = resolved.entrants.find((e) => e.boxerId === m.boxerBId);
      return Boolean(a?.isNpc && b?.isNpc);
    });
    expect(npcPending).toHaveLength(0);
  });
});
