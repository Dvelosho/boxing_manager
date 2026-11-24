import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { ProgressBar } from "../src/components/common/ProgressBar";
import { Button } from "../src/components/common/Button";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import type { GameEvent } from "@boxing-manager/sim-core/types";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-renderer" />,
}));

const events: GameEvent[] = [
  {
    type: "info",
    tick: 0,
    target: "match",
    data: { message: "Prueba" },
    highlight: "none",
    category: "info",
  },
];

describe("a11y basics", () => {
  it("ProgressBar expone roles progressbar", () => {
    render(<ProgressBar value={40} max={100} label="PV" tone="hp" />);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "40");
  });

  it("Button es focuseable y touch-target", () => {
    render(<Button>Acción</Button>);
    const btn = screen.getByRole("button", { name: "Acción" });
    expect(btn.className).toMatch(/touch-target|min-h/);
  });

  it("MatchPlayer controles tienen aria-label", () => {
    render(<MatchPlayer eventLog={events} />);
    expect(screen.getByLabelText(/Reproducir|Pausa/)).toBeInTheDocument();
    expect(screen.getByLabelText("Velocidad")).toBeInTheDocument();
  });
});
