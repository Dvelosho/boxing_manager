import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RoundPreparation } from "../src/components/preparation/RoundPreparation";
import { RestScreen } from "../src/components/preparation/RestScreen";

describe("RoundPreparation", () => {
  it("muestra slots 120x120 y abre modal de golpes", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<RoundPreparation onConfirm={onConfirm} />);
    expect(screen.getByTestId("round-preparation")).toBeInTheDocument();
    const slot = screen.getByRole("button", { name: /Elegir golpe slot 1/i });
    expect(slot.className).toMatch(/h-\[120px\]/);
    await user.click(slot);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Confirmar plan/i }));
    expect(onConfirm).toHaveBeenCalled();
  });
});

describe("RestScreen", () => {
  it("muestra resumen y CTA siguiente asalto", async () => {
    const user = userEvent.setup();
    const onNext = vi.fn();
    render(
      <RestScreen
        stats={{
          round: 2,
          fighterA: {
            name: "Ana",
            damageDealt: 20,
            punchesLanded: 10,
            punchesThrown: 20,
            knockdowns: 0,
          },
          fighterB: {
            name: "Bea",
            damageDealt: 15,
            punchesLanded: 8,
            punchesThrown: 22,
            knockdowns: 1,
          },
        }}
        onNextRound={onNext}
      />,
    );
    expect(screen.getByTestId("rest-screen")).toBeInTheDocument();
    expect(screen.getByText(/Descanso — Asalto 2/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Siguiente asalto/i }));
    expect(onNext).toHaveBeenCalled();
  });
});
