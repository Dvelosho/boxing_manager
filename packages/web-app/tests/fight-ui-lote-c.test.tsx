import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import { Narrator } from "../src/components/match/Narrator";
import { useMatchStore } from "../src/stores/matchStore";
import { fightEndSeekIndex, nextRoundSeekIndex } from "../src/utils/playbackTiming";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

function roundLog(): GameEvent[] {
  return [
    {
      type: "round_start",
      tick: 0,
      target: "match",
      highlight: "phase",
      category: "phase",
      data: { round: 1 },
    },
    {
      type: "punch_landed",
      tick: 10,
      target: "fighter2",
      highlight: "none",
      category: "combat",
      data: { attackerId: "fighter1", actionId: "jab" },
    },
    {
      type: "round_end",
      tick: 300,
      target: "match",
      highlight: "phase",
      category: "phase",
      data: { round: 1 },
    },
    {
      type: "round_start",
      tick: 300,
      target: "match",
      highlight: "phase",
      category: "phase",
      data: { round: 2 },
    },
    {
      type: "combo",
      tick: 320,
      target: "fighter1",
      highlight: "major",
      category: "combat",
      data: {
        attackerId: "fighter1",
        punches: ["jab", "cross"],
        name: "Uno-dos",
      },
    },
    {
      type: "round_end",
      tick: 600,
      target: "match",
      highlight: "phase",
      category: "phase",
      data: { round: 2 },
    },
    {
      type: "match_end",
      tick: 600,
      target: "match",
      highlight: "epic",
      category: "phase",
      data: { winner: "fighter1", method: "decision", round: 2, score1: 20, score2: 18 },
    },
  ];
}

/** Mirrors EventFightPage: MatchPlayer warm under intro, then reveal + autoPlay. */
function FightStage({ eventLog }: { eventLog: GameEvent[] }) {
  const [introDone, setIntroDone] = useState(false);
  return (
    <div data-testid="event-fight-page">
      <div
        className={introDone ? undefined : "invisible pointer-events-none"}
        data-testid="fight-stage"
        data-ready={introDone ? "true" : "false"}
        aria-hidden={introDone ? undefined : true}
      >
        <MatchPlayer eventLog={eventLog} autoPlay={introDone} totalRounds={2} />
      </div>
      {!introDone ? (
        <button type="button" data-testid="fight-intro-skip" onClick={() => setIntroDone(true)}>
          Saltar
        </button>
      ) : null}
    </div>
  );
}

describe("playbackTiming — adelantar", () => {
  it("nextRoundSeekIndex salta al siguiente round_start", () => {
    const log = roundLog();
    expect(nextRoundSeekIndex(log, 0)).toBe(3);
    expect(nextRoundSeekIndex(log, 3)).toBe(log.length - 1);
  });

  it("fightEndSeekIndex apunta al último evento", () => {
    const log = roundLog();
    expect(fightEndSeekIndex(log)).toBe(log.length - 1);
    expect(fightEndSeekIndex([])).toBe(0);
  });
});

describe("Lote C — controles y combo UI", () => {
  beforeEach(() => {
    useMatchStore.getState().reset();
  });

  it("no muestra ×4; sí Adelantar round y Adelantar pelea", () => {
    render(<MatchPlayer eventLog={roundLog()} totalRounds={2} />);
    expect(screen.queryByRole("button", { name: "×4" })).toBeNull();
    expect(screen.getByRole("button", { name: "×1" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "×2" })).toBeInTheDocument();
    expect(screen.getByTestId("skip-round")).toHaveTextContent("Adelantar round");
    expect(screen.getByTestId("skip-fight")).toHaveTextContent("Adelantar pelea");
  });

  it("deja cambiar a los gráficos pixel del demo", async () => {
    window.localStorage.removeItem("bm.fightPixelDemo");
    const user = userEvent.setup();
    render(<MatchPlayer eventLog={roundLog()} totalRounds={2} />);
    const toggle = screen.getByTestId("toggle-fight-graphics");
    expect(toggle).toHaveTextContent("Gráficos pixel: no");
    await user.click(toggle);
    expect(toggle).toHaveTextContent("Gráficos pixel: sí");
    expect(window.localStorage.getItem("bm.fightPixelDemo")).toBe("1");
  });

  it("la batalla rápida oculta Adelantar round y Adelantar pelea", () => {
    render(<MatchPlayer eventLog={roundLog()} totalRounds={2} allowSkip={false} />);
    expect(screen.queryByTestId("skip-round")).toBeNull();
    expect(screen.queryByTestId("skip-fight")).toBeNull();
    expect(screen.getByRole("button", { name: "×1" })).toBeInTheDocument();
  });

  it("Adelantar round salta al inicio del siguiente asalto", async () => {
    const user = userEvent.setup();
    const log = roundLog();
    render(<MatchPlayer eventLog={log} totalRounds={2} />);
    await user.click(screen.getByTestId("skip-round"));
    expect(useMatchStore.getState().seekIndex).toBe(3);
    expect(useMatchStore.getState().playing).toBe(true);
  });

  it("Adelantar pelea salta al final y dispara onComplete", async () => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
      ],
    });
    const onComplete = vi.fn();
    const log = roundLog();
    render(<MatchPlayer eventLog={log} totalRounds={2} onComplete={onComplete} />);
    await act(async () => {
      screen.getByTestId("skip-fight").click();
    });
    expect(useMatchStore.getState().seekIndex).toBe(log.length - 1);
    for (let t = 0; t < 5000 && onComplete.mock.calls.length === 0; t += 50) {
      await act(async () => {
        vi.advanceTimersByTime(50);
      });
    }
    expect(onComplete).toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("muestra la etiqueta COMBO sin flash en un evento combo", () => {
    const log = roundLog();
    const comboIdx = log.findIndex((e) => e.type === "combo");
    render(<MatchPlayer eventLog={log} />);
    act(() => useMatchStore.getState().setSeekIndex(comboIdx));
    expect(screen.getByTestId("combo-label")).toHaveTextContent("COMBO");
    expect(screen.queryByTestId("getup-flash")).toBeNull();
  });

  it("el narrador tiene altura fija y no crece con el contenido", () => {
    render(
      <Narrator
        event={{
          type: "punch_landed",
          tick: 1,
          target: "fighter2",
          data: { attackerId: "fighter1", actionId: "jab" },
        }}
        fighterAName="Ana"
        fighterBName="Beto"
      />,
    );
    const narrator = screen.getByTestId("narrator");
    expect(narrator.className).toMatch(/\bh-24\b/);
    expect(narrator.className).toMatch(/overflow-y-auto/);
    expect(narrator.className).not.toMatch(/min-h-/);
  });
});

describe("Lote C — intro → pelea sin pantalla negra", () => {
  beforeEach(() => {
    useMatchStore.getState().reset();
  });

  it("tras saltar la intro el ring/HUD quedan montados y listos (data-ready)", async () => {
    const user = userEvent.setup();
    render(<FightStage eventLog={roundLog()} />);
    expect(screen.getByTestId("fight-stage")).toHaveAttribute("data-ready", "false");
    expect(screen.getByTestId("match-player")).toBeInTheDocument();
    await user.click(screen.getByTestId("fight-intro-skip"));
    expect(screen.getByTestId("fight-stage")).toHaveAttribute("data-ready", "true");
    expect(screen.getByTestId("match-player")).toBeInTheDocument();
    expect(await screen.findByTestId("pixi-stub")).toBeInTheDocument();
    expect(screen.getByTestId("match-hud")).toBeInTheDocument();
    expect(useMatchStore.getState().playing).toBe(true);
  });
});
