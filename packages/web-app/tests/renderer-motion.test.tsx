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

describe("temblor del lienzo y velocidad de las animaciones", () => {
  beforeEach(() => {
    seen.length = 0;
    useMatchStore.getState().reset();
    window.localStorage.removeItem("bm.reduceVibration");
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: vi.fn() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("con movimiento normal y vibración activa el lienzo puede temblar", async () => {
    mockReducedMotion(false);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    expect(last()).toMatchObject({ shake: true, reducedMotion: false, speed: 1 });
  });

  it("prefers-reduced-motion apaga el temblor", async () => {
    mockReducedMotion(true);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    expect(last()).toMatchObject({ shake: false, reducedMotion: true });
  });

  it("el toggle de vibración también apaga el temblor", async () => {
    mockReducedMotion(false);
    render(<MatchPlayer eventLog={decisionLog(1)} totalRounds={1} />);
    await screen.findByTestId("pixi-stub");
    await userEvent.click(screen.getByRole("button", { name: /Vibración: sí/ }));
    expect(last().shake).toBe(false);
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
