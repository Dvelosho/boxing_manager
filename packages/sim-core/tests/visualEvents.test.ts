import { describe, expect, it } from "vitest";
import { simulateMatch, type MatchRoundPlans } from "../src/match.js";
import type { GameEvent, MatchConfig, RoundPlan } from "../src/types.js";

const plan: RoundPlan = {
  postura: "orthodox",
  guardia: "media",
  slot1: "adaptativo",
  slot2: "adaptativo",
  slot3: "adaptativo",
};

const config = (seed: number): MatchConfig => ({
  rounds: 3,
  ticksPerRound: 300,
  tickDurationMs: 100,
  seed,
  restTicksBetweenRounds: 150,
});

const plans: MatchRoundPlans[] = Array.from({ length: 3 }, () => ({ plan1: plan, plan2: plan }));
const STYLES = ["estilista", "fajador", "contragolpeador", "presionador"] as const;

function fights(seeds: number): GameEvent[][] {
  const logs: GameEvent[][] = [];
  for (const style1 of STYLES) {
    for (let seed = 1; seed <= seeds; seed++) {
      logs.push(
        simulateMatch(config(seed), plans, seed, { style1, style2: "contragolpeador" }).eventLog,
      );
    }
  }
  return logs;
}

describe("COUNTER_HIT y STAGGER (eventos descriptivos)", () => {
  const logs = fights(15);

  it("el motor los emite en peleas normales", () => {
    const all = logs.flat();
    expect(all.some((e) => e.type === "COUNTER_HIT")).toBe(true);
    expect(all.some((e) => e.type === "STAGGER")).toBe(true);
  });

  it("cada contragolpe sigue al golpe limpio que lo produjo", () => {
    for (const log of logs) {
      log.forEach((e, i) => {
        if (e.type !== "COUNTER_HIT") return;
        const hit = log[i - 1]!;
        expect(hit.type).toBe("punch_landed");
        expect(hit.tick).toBe(e.tick);
        expect(hit.target).toBe(e.target);
        expect(hit.data.attackerId).toBe(e.data.attackerId);
        expect(hit.data.actionId).toBe(e.data.actionId);
      });
    }
  });

  it("el tambaleo sigue a una levantada exitosa del mismo boxeador", () => {
    for (const log of logs) {
      log.forEach((e, i) => {
        if (e.type !== "STAGGER") return;
        const getup = log[i - 1]!;
        expect(getup.type).toBe("getup");
        expect(getup.data.getupType).not.toBe("FAILED");
        expect(getup.target).toBe(e.target);
        expect(e.data).toMatchObject({ reason: "getup", staggerTicks: 8 });
      });
    }
  });

  it("no cuentan como golpes: las estadísticas salen solo de punch_landed", () => {
    const r = simulateMatch(config(7), plans, 7, { style1: "contragolpeador", style2: "presionador" });
    const landed = r.eventLog.filter(
      (e) => e.type === "punch_landed" && e.data.attackerId === "fighter1",
    ).length;
    const stats = r.roundStats.reduce((n, round) => n + round.fighter1.punchesLanded, 0);
    expect(stats).toBe(landed);
  });
});
