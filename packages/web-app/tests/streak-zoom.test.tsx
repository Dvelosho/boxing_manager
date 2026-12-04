import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { StreakZoom } from "../src/components/match/StreakZoom";
import { Narrator } from "../src/components/match/Narrator";
import { HUD } from "../src/components/match/HUD";
import { CORNER_PALETTE } from "../src/config/corners";
import { STREAK_ZOOM_MS } from "../src/config/fightTiming";

function mockReducedMotion(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("StreakZoom", () => {
  it("hace zoom hacia el boxeador de la racha con la duración dividida por la velocidad", () => {
    render(
      <StreakZoom streak={{ side: "b", hits: 2 }} eventKey={3} speed={4}>
        <span>ring</span>
      </StreakZoom>,
    );
    const el = screen.getByTestId("streak-zoom");
    expect(el.dataset.zoomSide).toBe("b");
    expect(el.dataset.zoomMs).toBe(String(Math.round(STREAK_ZOOM_MS / 4)));
    expect(el.style.transformOrigin).toContain("68%");
  });

  it("sin racha no anima", () => {
    render(
      <StreakZoom streak={null} eventKey={1} speed={1}>
        <span>ring</span>
      </StreakZoom>,
    );
    expect(screen.getByTestId("streak-zoom").dataset.zoomSide).toBeUndefined();
  });

  it("respeta prefers-reduced-motion", () => {
    mockReducedMotion(true);
    render(
      <StreakZoom streak={{ side: "a", hits: 3 }} eventKey={1} speed={1}>
        <span>ring</span>
      </StreakZoom>,
    );
    expect(screen.getByTestId("streak-zoom").dataset.zoomSide).toBeUndefined();
  });

  it("no vuelve a montar el ring al cambiar de evento (el canvas Pixi sobrevive)", () => {
    const { rerender } = render(
      <StreakZoom streak={null} eventKey={1} speed={1}>
        <span data-testid="ring-child">ring</span>
      </StreakZoom>,
    );
    const before = screen.getByTestId("ring-child");
    rerender(
      <StreakZoom streak={{ side: "a", hits: 2 }} eventKey={2} speed={1}>
        <span data-testid="ring-child">ring</span>
      </StreakZoom>,
    );
    expect(screen.getByTestId("ring-child")).toBe(before);
  });

  it("anima la transformación con la duración escalada por la velocidad", () => {
    const animate = vi.fn().mockReturnValue({ cancel: vi.fn() });
    Object.defineProperty(HTMLElement.prototype, "animate", {
      configurable: true,
      value: animate,
    });
    try {
      render(
        <StreakZoom streak={{ side: "a", hits: 2 }} eventKey={1} speed={2}>
          <span>ring</span>
        </StreakZoom>,
      );
      expect(animate).toHaveBeenCalledTimes(1);
      expect(animate.mock.calls[0]![1]).toMatchObject({
        duration: STREAK_ZOOM_MS / 2,
      });
    } finally {
      delete (HTMLElement.prototype as { animate?: unknown }).animate;
    }
  });
});

describe("colores de esquina en la UI", () => {
  const landed = (target: string, attackerId: string): GameEvent => ({
    type: "punch_landed",
    tick: 5,
    target,
    data: { action: "Jab", attackerId },
    highlight: "none",
    category: "combat",
  });

  it("el narrador pinta a cada boxeador con su esquina y deja neutros los eventos de round", () => {
    const { rerender } = render(
      <Narrator
        event={landed("fighter2", "fighter1")}
        fighterAName="Ana"
        fighterBName="Beto"
      />,
    );
    let line = screen.getByTestId("narrator-line");
    expect(line.dataset.corner).toBe("blue");
    expect(screen.getByTestId("narrator-name")).toHaveTextContent("Ana");
    expect(screen.getByTestId("narrator-name")).toHaveStyle({
      color: CORNER_PALETTE.blue.text,
    });

    rerender(
      <Narrator
        event={landed("fighter1", "fighter2")}
        fighterAName="Ana"
        fighterBName="Beto"
      />,
    );
    const lines = screen.getAllByTestId("narrator-line");
    line = lines[lines.length - 1]!;
    expect(line.dataset.corner).toBe("red");
    const names = screen.getAllByTestId("narrator-name");
    expect(names[names.length - 1]).toHaveTextContent("Beto");

    rerender(
      <Narrator
        event={{
          type: "round_start",
          tick: 9,
          target: "match",
          data: { round: 2 },
          highlight: "phase",
          category: "phase",
        }}
        fighterAName="Ana"
        fighterBName="Beto"
      />,
    );
    const all = screen.getAllByTestId("narrator-line");
    const neutral = all[all.length - 1]!;
    expect(neutral.dataset.corner).toBe("neutral");
    expect(neutral).toHaveTextContent("Comienza el asalto 2.");
    expect(neutral.querySelector('[data-testid="narrator-name"]')).toBeNull();
  });

  it("el marcador usa el color de la esquina de cada boxeador", () => {
    const side = {
      hp: 80,
      hpMax: 100,
      energy: 50,
      energyMax: 100,
      equilibrium: 50,
      equilibriumMax: 100,
      punchesLanded: 1,
    };
    render(
      <HUD
        hud={{
          round: 1,
          ticksRemaining: 300,
          tickDurationMs: 100,
          fighterA: { id: "fighter1", name: "Ana", ...side },
          fighterB: { id: "fighter2", name: "Beto", ...side },
        }}
      />,
    );
    expect(screen.getByTestId("hud-side-blue")).toHaveTextContent("Ana");
    expect(screen.getByTestId("hud-side-red")).toHaveTextContent("Beto");
    expect(screen.getByTestId("hud-side-blue")).toHaveTextContent("Esquina azul");
    expect(screen.getByTestId("hud-side-red")).toHaveTextContent("Esquina roja");
    // Lote B: equilibrium stays in the snapshot/sim, not as a fight HUD bar.
    expect(screen.queryByRole("group", { name: "Eq" })).toBeNull();
  });
});
