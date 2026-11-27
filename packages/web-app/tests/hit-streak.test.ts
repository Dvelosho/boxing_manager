import { describe, expect, it } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { detectHitStreak } from "../src/utils/hitStreak";
import { decisionLog } from "./helpers/fights";
import { sideOfFighter } from "../src/utils/corners";
import {
  EVENT_INTERVAL_MS,
  STREAK_ZOOM_MS,
  STREAK_ZOOM_SCALE,
} from "../src/config/fightTiming";

function ev(
  type: string,
  target: string,
  attackerId?: string,
): GameEvent {
  return {
    type,
    tick: 0,
    target,
    data: attackerId ? { attackerId } : {},
    highlight: "none",
    category: type === "round_start" || type === "round_end" ? "phase" : "combat",
  };
}

const aHits = () => ev("punch_landed", "fighter2", "fighter1");
const bHits = () => ev("punch_landed", "fighter1", "fighter2");
const aMisses = () => ev("punch_missed", "fighter2", "fighter1");
const bMisses = () => ev("punch_missed", "fighter1", "fighter2");

describe("detectHitStreak", () => {
  it("un solo golpe no es racha", () => {
    expect(detectHitStreak([aHits()], 0)).toBeNull();
  });

  it("dos golpes seguidos del mismo boxeador activan la racha", () => {
    const log = [aHits(), aHits()];
    expect(detectHitStreak(log, 0)).toBeNull();
    expect(detectHitStreak(log, 1)).toEqual({ side: "a", hits: 2 });
  });

  it("funciona para el boxeador B", () => {
    expect(detectHitStreak([bHits(), bHits()], 1)).toEqual({
      side: "b",
      hits: 2,
    });
  });

  it("la racha crece con cada golpe consecutivo", () => {
    const log = [aHits(), aHits(), aHits(), aHits()];
    expect(detectHitStreak(log, 3)).toEqual({ side: "a", hits: 4 });
  });

  it("que el rival conecte entre medio rompe la racha", () => {
    const log = [aHits(), bHits(), aHits()];
    expect(detectHitStreak(log, 2)).toBeNull();
    expect(detectHitStreak([aHits(), bHits(), aHits(), aHits()], 3)).toEqual({
      side: "a",
      hits: 2,
    });
  });

  it("fallos y golpes bloqueados del rival no rompen la racha", () => {
    const log = [
      aHits(),
      bMisses(),
      ev("punch_blocked", "fighter1", "fighter2"),
      aHits(),
    ];
    expect(detectHitStreak(log, 3)).toEqual({ side: "a", hits: 2 });
  });

  it("los fallos propios tampoco cuentan como golpe conectado", () => {
    const log = [aHits(), aMisses(), aHits()];
    expect(detectHitStreak(log, 2)).toEqual({ side: "a", hits: 2 });
    expect(detectHitStreak(log, 1)).toBeNull();
  });

  it("un contragolpe del rival corta la racha", () => {
    const log = [
      aHits(),
      ev("COUNTER_HIT", "fighter1", "fighter2"),
      aHits(),
    ];
    expect(detectHitStreak(log, 2)).toBeNull();
  });

  it("una racha no cruza el cambio de round", () => {
    const log = [
      aHits(),
      ev("round_end", "match"),
      ev("round_start", "match"),
      aHits(),
    ];
    expect(detectHitStreak(log, 3)).toBeNull();
  });

  it("solo hay racha cuando el evento actual es un golpe conectado", () => {
    const log = [aHits(), aHits(), aMisses(), ev("info", "fighter1")];
    expect(detectHitStreak(log, 2)).toBeNull();
    expect(detectHitStreak(log, 3)).toBeNull();
  });

  it("es pura: índices inválidos devuelven null y no muta el log", () => {
    const log = [aHits(), aHits()];
    const copy = JSON.stringify(log);
    expect(detectHitStreak(log, -1)).toBeNull();
    expect(detectHitStreak(log, 9)).toBeNull();
    detectHitStreak(log, 1);
    expect(JSON.stringify(log)).toBe(copy);
  });

  it("acepta ids personalizados y umbral distinto", () => {
    const ids = { a: "x", b: "y" };
    const log = [
      ev("punch_landed", "y", "x"),
      ev("punch_landed", "y", "x"),
      ev("punch_landed", "y", "x"),
    ];
    expect(detectHitStreak(log, 1, ids)).toEqual({ side: "a", hits: 2 });
    expect(detectHitStreak(log, 1, ids, 3)).toBeNull();
    expect(detectHitStreak(log, 2, ids, 3)).toEqual({ side: "a", hits: 3 });
    expect(detectHitStreak(log, 1)).toBeNull();
  });

  it("en una pelea simulada cada racha es del boxeador que conecta", () => {
    const log = decisionLog(3);
    const streaks = log
      .map((e, i) => ({ e, streak: detectHitStreak(log, i) }))
      .filter((x) => x.streak !== null);
    expect(streaks.length).toBeGreaterThan(0);
    for (const { e, streak } of streaks) {
      expect(streak!.side).toBe(sideOfFighter(e.data.attackerId));
    }
  });
});

describe("tiempos del zoom", () => {
  it("el zoom es sutil y termina antes del siguiente evento incluso a ×4", () => {
    expect(STREAK_ZOOM_SCALE).toBeGreaterThan(1);
    expect(STREAK_ZOOM_SCALE).toBeLessThanOrEqual(1.2);
    for (const speed of [1, 2, 4]) {
      expect(STREAK_ZOOM_MS / speed).toBeLessThan(EVENT_INTERVAL_MS / speed);
    }
  });
});
