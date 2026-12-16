import { describe, expect, it } from "vitest";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import {
  bandKeyFor,
  bandValorBounds,
  closeDailyBand,
  dailyEventConfigOrThrow,
  dayKeyForDaily,
  defaultDailyPlans,
  parseBandKey,
  rewardIdFor,
  settleDailyBand,
  snapshotToBoutFighter,
  validateEnrollRequest,
  type DailyEntrantDoc,
  type DailyFighterSnapshot,
} from "../src/lib/dailyEventLogic.js";

function snap(id: string, valor: number): DailyFighterSnapshot {
  return {
    boxerId: id,
    name: `Boxer ${id}`,
    nickname: "",
    weightClass: PLAYABLE_WEIGHT_CLASS,
    valor,
    isNpc: false,
    primaries: { fuerza: 50, agilidad: 50, vitalidad: 50 },
    style: "estilista",
    skills: { jab: 40, cross: 40 },
    combosSkill: 20,
    learnedCombos: [],
    learnedGuards: ["alta"],
    plans: defaultDailyPlans("estilista", 3),
  };
}

describe("dailyEventLogic", () => {
  it("arma bandKey y dayKey America/Santiago", () => {
    expect(bandKeyFor("welter", 40)).toBe("welter_40");
    expect(parseBandKey("welter_40")).toEqual({
      weightClass: "welter",
      valorBandMin: 40,
    });
    const key = dayKeyForDaily(new Date("2026-12-15T06:30:00.000Z"));
    expect(key).toBe("2026-12-15");
    const bounds = bandValorBounds(45, 10);
    expect(bounds.bandMin).toBe(40);
    expect(bounds.bandMax).toBe(50);
  });

  it("valida inscripción: categoría, hora y snapshot", () => {
    const config = dailyEventConfigOrThrow();
    expect(config.weightClass).toBe(PLAYABLE_WEIGHT_CLASS);
    expect(
      validateEnrollRequest({
        gymId: "g1",
        boxerId: "b1",
        fighter: snap("b1", 42),
        nowHm: "19:59",
        config,
      }),
    ).toBeNull();
    expect(
      validateEnrollRequest({
        gymId: "g1",
        boxerId: "b1",
        fighter: snap("b1", 42),
        nowHm: "20:00",
        config,
      }),
    ).toMatch(/cerrada/);
    expect(
      validateEnrollRequest({
        gymId: "g1",
        boxerId: "b1",
        fighter: { ...snap("b1", 42), weightClass: "ligero" },
        nowHm: "12:00",
        config,
      }),
    ).toMatch(/categoría/);
  });

  it("cierra con NPC fill y resuelve con simulateBout determinista", () => {
    const dayKey = "2026-12-15";
    const bandKey = "welter_40";
    const entrants: DailyEntrantDoc[] = [
      {
        uid: "u1",
        gymId: "gym-1",
        boxerId: "b1",
        valorSnapshot: 42,
        enrolledAt: `${dayKey}T12:00:00.000Z`,
        fighter: snap("b1", 42),
      },
    ];
    const closed = closeDailyBand({
      dayKey,
      bandKey,
      valorBandMin: 40,
      valorBandMax: 50,
      entrants,
    });
    expect(closed.tournament.status).toBe("in_progress");
    expect(closed.npcSnapshots.length).toBe(7);
    expect(closed.npcSnapshots.every((n) => n.boxerId.startsWith("npc:"))).toBe(
      true,
    );
    expect(closed.fights.length).toBeGreaterThan(0);

    const fighterMap = new Map(
      [
        ...entrants.map((e) => e.fighter),
        ...closed.npcSnapshots,
      ].map((f) => [f.boxerId, f]),
    );
    const a = settleDailyBand({
      tournament: closed.tournament,
      fights: closed.fights,
      fighterMap,
      dayKey,
    });
    const b = settleDailyBand({
      tournament: closed.tournament,
      fights: closed.fights,
      fighterMap,
      dayKey,
    });
    expect(a.tournament.status).toBe("done");
    expect(
      a.tournament.matches.filter((m) => m.status === "done" || m.status === "bye")
        .length,
    ).toBe(a.tournament.matches.length);
    expect(a.fights.map((f) => f.result?.winnerId)).toEqual(
      b.fights.map((f) => f.result?.winnerId),
    );
    expect(snapshotToBoutFighter(snap("x", 1)).plans.length).toBeGreaterThan(0);
    expect(
      rewardIdFor({ dayKey, bandKey, boxerId: "b1" }),
    ).toBe(`daily:${dayKey}:${bandKey}:b1`);
  });
});
