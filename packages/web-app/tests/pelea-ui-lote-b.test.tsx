import { act, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { HUD } from "../src/components/match/HUD";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import { useMatchStore } from "../src/stores/matchStore";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

const side = {
  hp: 80,
  hpMax: 100,
  energy: 50,
  energyMax: 100,
  equilibrium: 50,
  equilibriumMax: 100,
  punchesLanded: 1,
};

describe("Lote B — pelea UI", () => {
  beforeEach(() => {
    useMatchStore.getState().reset();
  });

  it("el HUD no muestra la barra de equilibrio (Eq)", () => {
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
    const hud = screen.getByTestId("match-hud");
    expect(within(hud).queryByRole("group", { name: "Eq" })).toBeNull();
    expect(within(hud).getAllByRole("group", { name: "PV" })).toHaveLength(2);
    expect(within(hud).getAllByRole("group", { name: "Energía" })).toHaveLength(2);
    expect(within(hud).getByTestId("hud-distance")).toHaveTextContent("Media");
  });

  it("el daño deja el tramo perdido en plomo antes de drenar", () => {
    const base = {
      round: 1,
      ticksRemaining: 300,
      tickDurationMs: 100,
      fighterA: { id: "fighter1", name: "Ana", ...side, hp: 100 },
      fighterB: { id: "fighter2", name: "Beto", ...side, hp: 100 },
    };
    const { rerender } = render(<HUD hud={base} />);
    expect(screen.queryByTestId("progress-trail")).toBeNull();
    rerender(
      <HUD
        hud={{
          ...base,
          fighterA: { ...base.fighterA, hp: 80 },
        }}
      />,
    );
    const trail = screen.getByTestId("progress-trail");
    expect(trail).toHaveStyle({ width: "100%" });
    const pv = within(
      within(screen.getByTestId("hud-side-blue")).getByRole("group", {
        name: "PV",
      }),
    ).getByRole("progressbar");
    expect(pv).toHaveStyle({ width: "80%" });
  });

  it("el narrador vive bajo el ring, entre animación y stats (sin duplicar)", async () => {
    const events: GameEvent[] = [
      {
        type: "info",
        tick: 0,
        target: "match",
        data: { message: "Campana" },
        highlight: "none",
        category: "info",
      },
    ];
    render(<MatchPlayer eventLog={events} />);
    act(() => useMatchStore.getState().setSeekIndex(0));

    const player = screen.getByTestId("match-player");
    // PixiRenderer is lazy; wait for the chunk stub past Suspense.
    const stub = await within(player).findByTestId("pixi-stub");
    const ring = stub.parentElement!;
    const narrator = screen.getByTestId("narrator");
    const hud = screen.getByTestId("match-hud");

    expect(screen.getAllByTestId("narrator")).toHaveLength(1);
    expect(narrator).toHaveAttribute("aria-label", "Narrador");
    expect(ring.contains(narrator)).toBe(false);

    const children = Array.from(player.children);
    const ringIdx = children.findIndex((el) => el.contains(stub));
    const narratorIdx = children.indexOf(narrator);
    const hudIdx = children.indexOf(hud);
    expect(ringIdx).toBeGreaterThanOrEqual(0);
    expect(narratorIdx).toBe(ringIdx + 1);
    expect(hudIdx).toBe(narratorIdx + 1);
  });
});
