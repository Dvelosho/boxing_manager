import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import { useMatchStore } from "../src/stores/matchStore";
import { decisionLog } from "./helpers/fights";

type RendererProps = { shake?: boolean; reducedMotion?: boolean; speed?: number; eventKey?: number };
const seen: RendererProps[] = [];

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: (props: RendererProps) => {
    seen.push(props);
    return <div data-testid="pixi-stub" />;
  },
}));

const last = () => seen[seen.length - 1]!;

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

function clearFxPrefs() {
  window.localStorage.removeItem("bm.reduceVibration");
  window.localStorage.removeItem("bm.fightShake");
  window.localStorage.removeItem("bm.fightFx");
}

describe("temblor del lienzo y velocidad de las animaciones", () => {
  beforeEach(() => {
    seen.length = 0;
    useMatchStore.getState().reset();
    clearFxPrefs();
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("con movimiento normal el lienzo puede temblar (independiente de la vibración)", async () => {
    mockReducedMotion(false);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    expect(last()).toMatchObject({ shake: true, reducedMotion: false, speed: 1 });
  });

  it("prefers-reduced-motion apaga el temblor y marca reducedMotion", async () => {
    mockReducedMotion(true);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    expect(last()).toMatchObject({ shake: false, reducedMotion: true });
  });

  it("apagar efectos de pelea reduce el motion del ring", async () => {
    mockReducedMotion(false);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    await userEvent.click(screen.getByTestId("toggle-fight-fx"));
    expect(last()).toMatchObject({ shake: false, reducedMotion: true });
    expect(screen.getByTestId("toggle-fight-fx")).toHaveAttribute("aria-pressed", "false");
  });

  it("el toggle de temblor apaga solo el shake (no la vibración)", async () => {
    mockReducedMotion(false);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    await userEvent.click(screen.getByTestId("toggle-fight-shake"));
    expect(last().shake).toBe(false);
    expect(last().reducedMotion).toBe(false);
    expect(screen.getByRole("button", { name: /Vibración: sí/ })).toBeInTheDocument();
  });

  it("el toggle de vibración ya no apaga el temblor de pantalla", async () => {
    mockReducedMotion(false);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    await userEvent.click(screen.getByRole("button", { name: /Vibración: sí/ }));
    expect(last().shake).toBe(true);
  });

  it("la velocidad elegida llega al renderer (las animaciones van a ×2)", async () => {
    mockReducedMotion(false);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    expect(screen.queryByRole("button", { name: "×4" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "×2" }));
    expect(last().speed).toBe(2);
    expect(last().eventKey).toBe(0);
  });
});
