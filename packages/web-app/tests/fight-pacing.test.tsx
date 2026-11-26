import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import { useMatchStore } from "../src/stores/matchStore";
import { buildDemoEvents } from "../src/data/demoFight";
import {
  EVENT_INTERVAL_MS,
  ROUND_BREAK_MS,
} from "../src/config/fightTiming";
import {
  eventHoldMs,
  roundAt,
  roundBreakAt,
} from "../src/utils/playbackTiming";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

function breakCount(rounds: number): number {
  const log = buildDemoEvents(rounds);
  return log.filter((_, i) => roundBreakAt(log, i) !== null).length;
}

describe("playbackTiming", () => {
  it("juega mucho más lento que los 100 ms originales", () => {
    expect(EVENT_INTERVAL_MS).toBeGreaterThanOrEqual(600);
    expect(EVENT_INTERVAL_MS).toBeLessThanOrEqual(1500);
  });

  it("la pausa entre rounds dura entre 3 y 4 s", () => {
    expect(ROUND_BREAK_MS).toBeGreaterThanOrEqual(3000);
    expect(ROUND_BREAK_MS).toBeLessThanOrEqual(4000);
  });

  it("retiene más los eventos dramáticos", () => {
    const log = buildDemoEvents(1);
    const plain = log.find((e) => e.type === "punch_blocked");
    const knockdown = log.find((e) => e.type === "KNOCKDOWN");
    expect(eventHoldMs(knockdown)).toBeGreaterThan(eventHoldMs(plain));
    expect(eventHoldMs(plain)).toBe(EVENT_INTERVAL_MS);
  });

  it("hay una pausa menos que rounds (amistoso 3, ranking 5)", () => {
    expect(breakCount(3)).toBe(2);
    expect(breakCount(5)).toBe(4);
    expect(breakCount(1)).toBe(0);
  });

  it("el último round no descansa y roundAt sigue el round actual", () => {
    const log = buildDemoEvents(3);
    const lastRoundEnd = log.map((e) => e.type).lastIndexOf("round_end");
    expect(roundBreakAt(log, lastRoundEnd)).toBeNull();
    expect(roundAt(log, lastRoundEnd)).toBe(3);
    expect(roundAt(log, 0)).toBe(1);
  });
});

describe("MatchPlayer pacing", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: [
        "setTimeout",
        "clearTimeout",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "performance",
      ],
    });
    useMatchStore.getState().reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function advance(ms: number) {
    for (let t = 0; t < ms; t += 50) {
      act(() => {
        vi.advanceTimersByTime(50);
      });
    }
  }

  it("espera EVENT_INTERVAL_MS antes de avanzar y escala con la velocidad", () => {
    const log = buildDemoEvents(2);
    render(<MatchPlayer eventLog={log} totalRounds={2} />);
    act(() => useMatchStore.getState().setPlaying(true));

    const hold = eventHoldMs(log[0]);
    advance(hold - 200);
    expect(useMatchStore.getState().seekIndex).toBe(0);

    advance(400);
    expect(useMatchStore.getState().seekIndex).toBe(1);

    act(() => useMatchStore.getState().setSpeed(4));
    const before = useMatchStore.getState().seekIndex;
    advance(EVENT_INTERVAL_MS / 4 + 150);
    expect(useMatchStore.getState().seekIndex).toBeGreaterThan(before);
  });

  it("muestra la pausa entre rounds y arranca el siguiente", () => {
    const log = buildDemoEvents(3);
    const endIdx = log.findIndex((e) => e.type === "round_end");
    render(<MatchPlayer eventLog={log} totalRounds={3} />);
    act(() => {
      useMatchStore.getState().setSeekIndex(endIdx);
      useMatchStore.getState().setPlaying(true);
    });

    expect(screen.getByTestId("round-rest")).toBeInTheDocument();
    expect(screen.getByText("Fin del round 1")).toBeInTheDocument();
    expect(screen.getByText("Descanso")).toBeInTheDocument();
    expect(screen.getByText(/Round 2 de 3 empieza en/)).toBeInTheDocument();
    expect(screen.getByTestId("round-rest-countdown")).toHaveTextContent("4");

    advance(ROUND_BREAK_MS - 500);
    expect(screen.getByTestId("round-rest")).toBeInTheDocument();
    expect(useMatchStore.getState().seekIndex).toBe(endIdx);
    expect(screen.getByTestId("round-rest-countdown")).toHaveTextContent("1");

    advance(900);
    expect(useMatchStore.getState().seekIndex).toBe(endIdx + 1);
    expect(screen.queryByTestId("round-rest")).not.toBeInTheDocument();
    expect(log[endIdx + 1]?.type).toBe("round_start");
  });

  it("la pausa también escala con la velocidad", () => {
    const log = buildDemoEvents(2);
    const endIdx = log.findIndex((e) => e.type === "round_end");
    render(<MatchPlayer eventLog={log} totalRounds={2} />);
    act(() => {
      useMatchStore.getState().setSeekIndex(endIdx);
      useMatchStore.getState().setSpeed(4);
      useMatchStore.getState().setPlaying(true);
    });
    advance(ROUND_BREAK_MS / 4 + 200);
    expect(useMatchStore.getState().seekIndex).toBe(endIdx + 1);
  });

  it("Saltar descanso salta la pausa", () => {
    const log = buildDemoEvents(2);
    const endIdx = log.findIndex((e) => e.type === "round_end");
    render(<MatchPlayer eventLog={log} totalRounds={2} />);
    act(() => {
      useMatchStore.getState().setSeekIndex(endIdx);
      useMatchStore.getState().setPlaying(true);
    });
    const skip = screen.getByRole("button", { name: "Saltar descanso" });
    act(() => {
      skip.click();
    });
    advance(100);
    expect(useMatchStore.getState().seekIndex).toBe(endIdx + 1);
  });

  it("no hay pausa tras el último round y completa la pelea", () => {
    const log = buildDemoEvents(2);
    const onComplete = vi.fn();
    render(<MatchPlayer eventLog={log} totalRounds={2} onComplete={onComplete} />);
    const lastRoundEnd = log.map((e) => e.type).lastIndexOf("round_end");
    act(() => {
      useMatchStore.getState().setSeekIndex(lastRoundEnd);
      useMatchStore.getState().setPlaying(true);
    });
    expect(screen.queryByTestId("round-rest")).not.toBeInTheDocument();
    advance(EVENT_INTERVAL_MS * 4);
    expect(useMatchStore.getState().seekIndex).toBe(log.length - 1);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("los controles de pausa y velocidad siguen funcionando", async () => {
    const log = buildDemoEvents(1);
    vi.useRealTimers();
    render(<MatchPlayer eventLog={log} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Reproducir" }));
    expect(useMatchStore.getState().playing).toBe(true);
    await user.click(screen.getByRole("button", { name: "×2" }));
    expect(useMatchStore.getState().speed).toBe(2);
    await user.click(screen.getByRole("button", { name: "Pausa" }));
    expect(useMatchStore.getState().playing).toBe(false);
  });
});
