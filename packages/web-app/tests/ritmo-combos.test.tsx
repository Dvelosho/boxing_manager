import { act, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ritmoMax } from "@boxing-manager/sim-core";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import { useMatchStore } from "../src/stores/matchStore";
import { eventHoldMs } from "../src/utils/playbackTiming";
import { RITMO_FALLBACK_MAX, ritmoAt } from "../src/utils/ritmo";
import { decisionLog } from "./helpers/fights";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

type RitmoSnap = Record<string, number>;

describe("ritmo en el log de una pelea simulada", () => {
  it("las instantáneas vienen de sim-core y respetan el máximo", () => {
    const log = decisionLog(3);
    const snaps = log
      .map((e) => e.data.ritmo as RitmoSnap | undefined)
      .filter((r): r is RitmoSnap => Boolean(r));
    expect(snaps.length).toBeGreaterThan(0);
    for (const snap of snaps) {
      for (const id of ["fighter1", "fighter2"]) {
        expect(snap[id]).toBeGreaterThanOrEqual(0);
        expect(snap[id]).toBeLessThanOrEqual(ritmoMax());
      }
    }
    const start = log.find((e) => e.type === "round_start");
    expect(start?.data.ritmoMax).toBe(ritmoMax());
  });

  it("incluye una combinación que el narrador puede anunciar", () => {
    const combo = decisionLog(3).find((e) => e.type === "combo");
    expect(typeof combo?.data.name).toBe("string");
    expect(eventHoldMs(combo)).toBeGreaterThan(eventHoldMs(null));
  });
});

describe("ritmoAt", () => {
  const log = decisionLog(3);
  const idx = (pred: (e: GameEvent) => boolean, from = 0) =>
    log.findIndex((e, i) => i >= from && pred(e));

  it("arranca en 0 y sigue la última instantánea", () => {
    expect(ritmoAt(log, 0)).toEqual({ a: 0, b: 0, max: 12 });
    const combo = idx((e) => e.type === "combo");
    const snap = log[combo]!.data.ritmo as RitmoSnap;
    expect(ritmoAt(log, combo)).toMatchObject({ a: snap.fighter1, b: snap.fighter2 });
  });

  it("vuelve a 0 al empezar el siguiente round", () => {
    const secondStart = idx((e) => e.type === "round_start", 1);
    const before = Array.from({ length: secondStart }, (_, i) => ritmoAt(log, i));
    expect(before.some((r) => r.a + r.b > 0)).toBe(true);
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
    const log = decisionLog(3);
    const before = log.findIndex((e) => e.type === "combo") - 1;
    const expected = ritmoAt(log, before);
    render(<MatchPlayer eventLog={log} />);
    act(() => useMatchStore.getState().setSeekIndex(before));
    const hud = screen.getByTestId("match-hud");
    const bars = within(hud).getAllByRole("group", { name: "Ritmo" });
    expect(bars).toHaveLength(2);
    expect(bars[0]).toHaveTextContent(`${expected.a}/12`);
    expect(bars[1]).toHaveTextContent(`${expected.b}/12`);
  });

  it("el narrador anuncia la combinación", () => {
    const log = decisionLog(3);
    const comboIdx = log.findIndex((e) => e.type === "combo");
    const combo = log[comboIdx]!;
    render(<MatchPlayer eventLog={log} />);
    act(() => useMatchStore.getState().setSeekIndex(comboIdx));
    expect(screen.getByTestId("narrator")).toHaveTextContent(
      `¡Combinación${combo.data.exclusive === true ? " de estilo" : ""}! ${String(combo.data.name)}`,
    );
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
