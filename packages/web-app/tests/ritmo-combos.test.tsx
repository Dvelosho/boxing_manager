import { act, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  initFighterState,
  registerRitmoReceived,
  registerRitmoSuccess,
  ritmoMax,
  spendRitmo,
  type FighterState,
} from "@boxing-manager/sim-core";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import { buildDemoEvents } from "../src/data/demoFight";
import { useMatchStore } from "../src/stores/matchStore";
import { eventHoldMs } from "../src/utils/playbackTiming";
import { RITMO_FALLBACK_MAX, ritmoAt } from "../src/utils/ritmo";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

const other = (id: string) => (id === "fighter1" ? "fighter2" : "fighter1");

/** Replays the demo with sim-core's ritmo rules to prove its snapshots are real. */
function replayRitmo(log: GameEvent[]): Array<Record<string, number>> {
  const base = { fuerza: 50, agilidad: 50, vitalidad: 50 };
  let f: Record<string, FighterState> = {};
  const out: Array<Record<string, number>> = [];
  for (const e of log) {
    if (e.type === "round_start") {
      f = {
        fighter1: initFighterState(base, "", "orthodox", "media", "fighter1"),
        fighter2: initFighterState(base, "", "orthodox", "media", "fighter2"),
      };
    }
    if (!e.data.ritmo) continue;
    const target = f[e.target]!;
    const attacker = f[other(e.target)]!;
    if (e.type === "punch_landed" || e.type === "COUNTER_HIT") {
      registerRitmoSuccess(attacker, "hitLanded");
      registerRitmoReceived(target, "head");
    } else if (e.type === "punch_blocked") {
      registerRitmoSuccess(attacker, "guardHit");
      registerRitmoReceived(target, "guard");
    } else if (e.type === "punch_missed" && e.data.evaded) {
      registerRitmoSuccess(target, "evaded");
    } else if (e.type === "combo") {
      expect(spendRitmo(target, Number(e.data.ritmoCost))).toBe(true);
    }
    out.push({ fighter1: f.fighter1!.ritmo, fighter2: f.fighter2!.ritmo });
  }
  return out;
}

describe("ritmo en el log de demo", () => {
  it("los valores del demo siguen las reglas de sim-core", () => {
    const log = buildDemoEvents(2);
    const snaps = log.filter((e) => e.data.ritmo).map((e) => e.data.ritmo);
    expect(replayRitmo(log)).toEqual(snaps);
    const start = log.find((e) => e.type === "round_start");
    expect(start?.data.ritmoMax).toBe(ritmoMax());
  });

  it("incluye una combinación que el narrador puede anunciar", () => {
    const combo = buildDemoEvents(1).find((e) => e.type === "combo");
    expect(combo?.data.name).toBe("Uno-dos");
    expect(eventHoldMs(combo)).toBeGreaterThan(eventHoldMs(null));
  });
});

describe("ritmoAt", () => {
  const log = buildDemoEvents(2);
  const idx = (pred: (e: GameEvent) => boolean, from = 0) =>
    log.findIndex((e, i) => i >= from && pred(e));

  it("arranca en 0 y sigue la última instantánea", () => {
    expect(ritmoAt(log, 0)).toEqual({ a: 0, b: 0, max: 12 });
    const combo = idx((e) => e.type === "combo");
    expect(ritmoAt(log, combo - 1)).toMatchObject({ a: 5, b: 0 });
    expect(ritmoAt(log, combo)).toMatchObject({ a: 1, b: 0 });
  });

  it("vuelve a 0 al empezar el siguiente round", () => {
    const secondStart = idx((e) => e.type === "round_start", 1);
    expect(ritmoAt(log, secondStart - 2).a).toBeGreaterThan(0);
    expect(ritmoAt(log, secondStart)).toEqual({ a: 0, b: 0, max: 12 });
  });

  it("usa el máximo por defecto si el log no lo trae", () => {
    const bare: GameEvent[] = [
      { type: "round_start", tick: 0, target: "match", data: { round: 1 } },
    ];
    expect(ritmoAt(bare, 0).max).toBe(RITMO_FALLBACK_MAX);
  });
});

describe("MatchPlayer con ritmo y combos", () => {
  beforeEach(() => {
    useMatchStore.getState().reset();
  });

  it("muestra el ritmo de cada boxeador en el HUD", () => {
    const log = buildDemoEvents(1);
    const before = log.findIndex((e) => e.type === "combo") - 1;
    render(<MatchPlayer eventLog={log} />);
    act(() => useMatchStore.getState().setSeekIndex(before));
    const hud = screen.getByTestId("match-hud");
    const bars = within(hud).getAllByRole("group", { name: "Ritmo" });
    expect(bars).toHaveLength(2);
    expect(bars[0]).toHaveTextContent("5/12");
    expect(bars[1]).toHaveTextContent("0/12");
  });

  it("el narrador anuncia la combinación", () => {
    const log = buildDemoEvents(1);
    const comboIdx = log.findIndex((e) => e.type === "combo");
    render(<MatchPlayer eventLog={log} />);
    act(() => useMatchStore.getState().setSeekIndex(comboIdx));
    expect(screen.getByTestId("narrator")).toHaveTextContent("¡Combinación! Uno-dos");
  });
});

describe("combos exclusivos en la narración", () => {
  const comboEvent = (exclusive: boolean): GameEvent => ({
    type: "combo",
    tick: 5,
    target: "fighter2",
    highlight: "major",
    category: "combat",
    data: { comboId: "fajador_demolicion", name: "Demolición", exclusive },
  });

  it("muestra el nombre del combo exclusivo", () => {
    useMatchStore.getState().reset();
    render(<MatchPlayer eventLog={[comboEvent(true)]} />);
    act(() => useMatchStore.getState().setSeekIndex(0));
    expect(screen.getByTestId("narrator")).toHaveTextContent(
      "¡Combinación de estilo! Demolición",
    );
  });

  it("un combo común no lleva la marca de estilo", () => {
    useMatchStore.getState().reset();
    render(<MatchPlayer eventLog={[comboEvent(false)]} />);
    act(() => useMatchStore.getState().setSeekIndex(0));
    expect(screen.getByTestId("narrator")).toHaveTextContent("¡Combinación! Demolición");
  });
});
