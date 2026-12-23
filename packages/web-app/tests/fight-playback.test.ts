import { describe, expect, it } from "vitest";
import { simulateBout } from "@boxing-manager/sim-core/bout";
import type { GameEvent, RoundPlan } from "@boxing-manager/sim-core/types";
import {
  boutInputFor,
  eventFightSeed,
  fightEventResult,
} from "../src/data/fightSetup";
import type { ManagerEvent } from "../src/data/types";
import {
  buildFightPlayback,
  GETUP_COUNT,
  hudAt,
  ringDistanceOf,
  visualsOf,
  type HudFrame,
} from "../src/utils/fightPlayback";
import { roundBreakAt } from "../src/utils/playbackTiming";
import { sideOfFighter } from "../src/utils/corners";
import {
  NAMES,
  countOutFight,
  decisionFight,
  koFight,
  testPlayer,
  testRival,
  tkoFight,
} from "./helpers/fights";

function event(overrides: Partial<ManagerEvent> = {}): ManagerEvent {
  return {
    id: "event-fixed-1",
    date: "2026-03-05",
    eventType: "friendly",
    rounds: 3,
    boxerId: "boxer-test",
    rivalId: "rival-relampago",
    status: "fight",
    createdAt: "2026-03-01T00:00:00.000Z",
    ...overrides,
  };
}

const hudOf = (e: GameEvent) => e.data.hud as HudFrame;
const types = (events: GameEvent[]) => events.map((e) => e.type);

describe("semilla y reproducibilidad", () => {
  it("la semilla sale de datos estables del evento", () => {
    const base = eventFightSeed(event());
    expect(eventFightSeed(event())).toBe(base);
    expect(eventFightSeed(event({ id: "event-fixed-2" }))).not.toBe(base);
    expect(eventFightSeed(event({ date: "2026-03-06" }))).not.toBe(base);
    expect(eventFightSeed(event({ rivalId: "rival-roca" }))).not.toBe(base);
    expect(eventFightSeed(event({ boxerId: "boxer-otro" }))).not.toBe(base);
  });

  it("recargar (volver a simular el mismo evento) da la misma pelea", () => {
    const run = () =>
      buildFightPlayback(simulateBout(boutInputFor(event(), testPlayer(), testRival())), {
        names: NAMES,
      });
    const first = run();
    expect(run()).toEqual(first);
    expect(first.events.length).toBeGreaterThan(5);
  });

  it("usa el plan confirmado en prep para el jugador y un plan propio para el rival", () => {
    const plan = (guardia: string, slot1: string | null): RoundPlan => ({
      postura: "southpaw",
      guardia,
      slot1,
      slot2: null,
      slot3: null,
      slot4: null,
      slot5: null,
      slot6: null,
      slot7: null,
    });
    const input = boutInputFor(
      event({
        preparation: {
          playerStyle: "fajador",
          plansByRound: { "1": plan("baja", "hook"), "3": plan("alta", "jab") },
        },
      }),
      testPlayer(),
      testRival(),
    );
    expect(input.rounds).toBe(3);
    expect(input.fighter1.style).toBe("fajador");
    expect(input.fighter1.plans[0]).toMatchObject({ postura: "orthodox", guardia: "baja", slot1: "hook" });
    expect(input.fighter1.plans[1]).toMatchObject({ postura: "orthodox", guardia: "alta", slot1: null });
    expect(input.fighter1.plans[2]).toMatchObject({ guardia: "alta", slot1: "jab" });
    expect(input.fighter1.primaries).toEqual({ fuerza: 60, agilidad: 58, vitalidad: 58 });
    expect(input.fighter2.style).toBe("fajador");
    expect(input.fighter2.primaries.fuerza).toBe(72);
    expect(input.fighter2.plans[0]?.guardia).toBe("alta");
    expect(["ofensiva", "normal", "defensiva"]).toContain(
      input.fighter2.plans[0]?.tactica,
    );
  });
});

describe("adaptación del log al reproductor", () => {
  it("deja solo eventos narrables, numera ticks y lleva HUD en cada evento", () => {
    const { result, playback } = decisionFight(3);
    const events = playback.events;
    expect(types(events)).not.toContain("info");
    expect(types(events).filter((t) => t === "match_end")).toHaveLength(1);
    expect(events[events.length - 1]?.type).toBe("match_end");
    for (let i = 1; i < events.length; i++) {
      expect(events[i]!.tick).toBeGreaterThanOrEqual(events[i - 1]!.tick);
    }
    for (const e of events) expect(hudOf(e)).toBeDefined();

    const last = hudOf(events[events.length - 1]!);
    expect(last.a.hp).toBeCloseTo(result.fighter1.hp);
    expect(last.b.hp).toBeCloseTo(result.fighter2.hp);
    expect(last.a.hpMax).toBe(result.fighter1.hpMax);
    expect(last.a.punchesLanded).toBe(playback.summary.punches.a.landed);
    expect(last.b.punchesLanded).toBe(playback.summary.punches.b.landed);
  });

  it("decisión: rounds completos, descansos entre ellos y tarjetas en el cierre", () => {
    const { playback } = decisionFight(3);
    const events = playback.events;
    const starts = events.filter((e) => e.type === "round_start");
    const ends = events.filter((e) => e.type === "round_end");
    expect(starts.map((e) => e.data.round)).toEqual([1, 2, 3]);
    expect(ends.map((e) => e.data.round)).toEqual([1, 2, 3]);
    expect(events.filter((_, i) => roundBreakAt(events, i) !== null)).toHaveLength(2);
    const end = events[events.length - 1]!;
    expect(end.data).toMatchObject({
      method: "decision",
      round: 3,
      score1: playback.summary.score.a,
      score2: playback.summary.score.b,
    });
    expect(sideOfFighter(end.data.winner)).toBe(playback.summary.winner);
    expect(hudOf(starts[1]!).round).toBe(2);
    expect(hudOf(starts[1]!).ticksRemaining).toBe(300);
  });

  it("los golpes llevan atacante y defensor reales", () => {
    const { playback } = decisionFight(3);
    const strikes = playback.events.filter((e) =>
      ["punch_landed", "punch_missed", "punch_blocked"].includes(e.type),
    );
    expect(strikes.length).toBeGreaterThan(0);
    const attackers = new Set(strikes.map((e) => sideOfFighter(e.data.attackerId)));
    expect(attackers).toEqual(new Set(["a", "b"]));
    for (const e of strikes) {
      expect(sideOfFighter(e.data.attackerId)).not.toBe(sideOfFighter(e.target));
    }
  });

  it("los mensajes de eventos de fase usan los nombres, no los ids", () => {
    const { playback } = decisionFight(3);
    const messages = playback.events
      .map((e) => e.data.message)
      .filter((m): m is string => typeof m === "string");
    expect(messages.length).toBeGreaterThan(0);
    for (const m of messages) expect(m).not.toMatch(/fighter[12]/);
    expect(messages.some((m) => m.includes(NAMES.a) || m.includes(NAMES.b))).toBe(true);
  });

  it("caída con levantada: cuenta del árbitro en la levantada", () => {
    const { playback } = decisionFight(3);
    const events = playback.events;
    const kd = events.findIndex((e) => e.type === "KNOCKDOWN");
    const getup = events.findIndex(
      (e, i) => i > kd && e.type === "getup" && e.target === events[kd]!.target && e.data.success,
    );
    expect(getup).toBeGreaterThan(kd);
    expect(GETUP_COUNT.stands).toContain(events[getup]!.data.count);
  });

  it("KO por cuenta: levantadas fallidas con cuenta y KO a los 10", () => {
    const { playback } = countOutFight();
    const events = playback.events;
    const ko = events.findIndex((e) => e.type === "KO");
    const target = events[ko]!.target;
    const kd = events.map((e, i) => (e.type === "KNOCKDOWN" && e.target === target ? i : -1))
      .filter((i) => i >= 0 && i < ko)
      .pop()!;
    const failed = events.slice(kd, ko).filter((e) => e.type === "getup");
    expect(failed.every((e) => e.data.success === false)).toBe(true);
    expect(failed.map((e) => e.data.count)).toEqual(
      GETUP_COUNT.stays.slice(0, failed.length),
    );
    expect(events[ko]!.data.count).toBe(GETUP_COUNT.out);
    expect(types(events.slice(ko))).not.toContain("round_start");
    expect(events[events.length - 1]!.data.method).toBe("ko");
  });

  it("KO: termina en el round del KO y sin más descansos", () => {
    const { playback } = koFight("a");
    const events = playback.events;
    const ko = events.findIndex((e) => e.type === "KO");
    expect(ko).toBeGreaterThan(0);
    expect(sideOfFighter(events[ko]!.target)).toBe("b");
    expect(events.slice(ko).filter((_, i) => roundBreakAt(events, ko + i) !== null)).toHaveLength(0);
    const end = events[events.length - 1]!;
    expect(end.data).toMatchObject({ method: "ko", winner: "fighter1", round: playback.summary.round });
    expect(hudAt(events, events.length - 1, NAMES)?.round).toBe(playback.summary.round);
    expect(hudAt(events, events.length - 1, NAMES)?.distance).toMatch(/close|mid|long/);
  });

  it("TKO: tres caídas en el round y el árbitro detiene", () => {
    const { playback } = tkoFight();
    const events = playback.events;
    const tko = events.findIndex((e) => e.type === "TKO");
    const target = events[tko]!.target;
    const roundStart = events.map((e, i) => (e.type === "round_start" ? i : -1))
      .filter((i) => i >= 0 && i < tko)
      .pop()!;
    const kds = events.slice(roundStart, tko + 1).filter(
      (e) => e.type === "KNOCKDOWN" && e.target === target,
    );
    expect(kds).toHaveLength(3);
    expect(events[events.length - 1]!.data.method).toBe("tko");
  });
});

describe("señales visuales para el arte", () => {
  const VISUAL_ONLY = new Set(["info", "COUNTER_HIT", "STAGGER"]);

  it("no agregan eventos: la pelea dura lo mismo que antes", () => {
    const { result, playback } = decisionFight(3);
    const narrated = result.eventLog.filter(
      (e, i) =>
        !VISUAL_ONLY.has(e.type) &&
        !(e.type === "match_end" && i !== result.eventLog.length - 1),
    );
    expect(types(playback.events)).toEqual(types(narrated));
    for (const t of VISUAL_ONLY) expect(types(playback.events)).not.toContain(t);
  });

  it("las acciones defensivas y el juego de pies llegan como visuals del evento siguiente", () => {
    const { result, playback } = decisionFight(3);
    expect(result.eventLog.some((e) => e.type === "info")).toBe(true);
    const all = playback.events.flatMap((e) => visualsOf(e));
    expect(all.some((v) => v.kind === "defensive")).toBe(true);
    expect(all.some((v) => v.kind === "footwork")).toBe(true);
    for (const e of playback.events) {
      const v = visualsOf(e);
      // One signal per kind and side at most: compact even after long exchanges.
      const keys = v.map((x) => `${x.kind}:${x.side}`);
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  it("los contragolpes y el tambaleo del motor quedan pegados al golpe y a la levantada", () => {
    let counters = 0;
    let staggers = 0;
    for (const fight of [decisionFight(3), koFight("a"), koFight("b"), tkoFight()]) {
      for (const e of fight.playback.events) {
        for (const v of visualsOf(e)) {
          if (v.kind === "counter") {
            counters += 1;
            expect(e.type).toBe("punch_landed");
            expect(sideOfFighter(e.data.attackerId)).toBe(v.side);
          }
          if (v.kind === "stagger") {
            staggers += 1;
            expect(e.type).toBe("getup");
            expect(e.data.success).toBe(true);
            expect(sideOfFighter(e.target)).toBe(v.side);
          }
        }
      }
    }
    expect(counters).toBeGreaterThan(0);
    expect(staggers).toBeGreaterThan(0);
  });

  it("cada evento lleva la distancia del ring, que sigue al juego de pies", () => {
    const { playback } = decisionFight(3);
    for (const e of playback.events) expect(["close", "mid", "long"]).toContain(ringDistanceOf(e));
    for (const e of playback.events) {
      const step = visualsOf(e).filter((v) => v.kind === "footwork").pop();
      if (step?.kind === "footwork" && typeof e.data.distance !== "string") {
        expect(ringDistanceOf(e)).toBe(step.to);
      }
    }
    const starts = playback.events.filter((e) => e.type === "round_start");
    for (const s of starts) expect(ringDistanceOf(s)).toBe(s.data.distance ?? "mid");
  });
});

describe("resultado del evento desde la simulación", () => {
  it("victoria por KO", () => {
    const { playback } = koFight("a");
    const r = fightEventResult(playback.summary, NAMES);
    expect(r).toMatchObject({ outcome: "win", method: "ko", round: playback.summary.round });
    expect(r.summary).toBe(`${NAMES.a} derrota a ${NAMES.b} por KO en el asalto ${playback.summary.round}.`);
    expect(r.punches).toEqual({ player: playback.summary.punches.a, rival: playback.summary.punches.b });
    expect(r.knockdowns).toEqual({ player: playback.summary.knockdowns.a, rival: playback.summary.knockdowns.b });
  });

  it("derrota por KO y por KO técnico", () => {
    const ko = fightEventResult(koFight("b").playback.summary, NAMES);
    expect(ko.outcome).toBe("loss");
    expect(ko.summary).toContain(`${NAMES.b} derrota a ${NAMES.a} por KO`);
    const tko = fightEventResult(tkoFight().playback.summary, NAMES);
    expect(tko.method).toBe("tko");
    expect(tko.summary).toContain("por KO técnico en el asalto");
  });

  it("decisión y empate llevan las tarjetas", () => {
    const { playback } = decisionFight(3);
    const r = fightEventResult(playback.summary, NAMES);
    expect(r.method).toBe("decision");
    expect(r.score).toEqual({ player: playback.summary.score.a, rival: playback.summary.score.b });
    expect(r.summary).toContain(`por decisión (${playback.summary.score.a}-${playback.summary.score.b})`);
    const draw = fightEventResult(
      { ...playback.summary, winner: "draw", score: { a: 28, b: 28 } },
      NAMES,
    );
    expect(draw.outcome).toBe("draw");
    expect(draw.summary).toBe(`${NAMES.a} y ${NAMES.b} empatan por decisión (28-28).`);
  });
});
