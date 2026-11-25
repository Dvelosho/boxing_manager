import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RoundPreparation } from "../src/components/preparation/RoundPreparation";
import { RestScreen } from "../src/components/preparation/RestScreen";
import { usePreparationStore } from "../src/stores/preparationStore";

beforeEach(() => {
  usePreparationStore.getState().reset();
});

describe("RoundPreparation", () => {
  it("muestra fichas jugador/rival, 7 slots y confirma pelea", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<RoundPreparation onConfirm={onConfirm} />);

    expect(screen.getByTestId("round-preparation")).toBeInTheDocument();
    expect(screen.getByTestId("player-ficha")).toBeInTheDocument();
    expect(screen.getByTestId("rival-ficha")).toBeInTheDocument();
    expect(screen.getByTestId("player-portrait")).toBeInTheDocument();
    expect(screen.getAllByText("Fuerza").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("round-nav")).toHaveTextContent(/Round 1/);

    const slots = within(screen.getByTestId("move-slots")).getAllByRole(
      "button",
    );
    expect(slots).toHaveLength(7);

    await user.click(screen.getByRole("button", { name: /Elegir golpe slot 1/i }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/i }));

    await user.click(screen.getByRole("button", { name: /Confirmar pelea/i }));
    expect(onConfirm).toHaveBeenCalled();
    const confirmed = onConfirm.mock.calls[0]![0];
    expect(confirmed.rounds).toBe(3);
    expect(confirmed.plansByRound["1"]).toBeTruthy();
    expect(usePreparationStore.getState().confirmed).not.toBeNull();
  });

  it("navega entre rounds y guarda plan por round", async () => {
    const user = userEvent.setup();
    render(<RoundPreparation />);

    await user.click(screen.getByRole("button", { name: /Postura siguiente/i }));
    expect(usePreparationStore.getState().plan.postura).toBe("southpaw");

    await user.click(screen.getByRole("button", { name: /Round siguiente/i }));
    expect(screen.getByTestId("round-nav")).toHaveTextContent(/Round 2/);
    expect(usePreparationStore.getState().plan.postura).toBe("orthodox");

    await user.click(screen.getByRole("button", { name: /Round anterior/i }));
    expect(usePreparationStore.getState().plan.postura).toBe("southpaw");
  });

  it("permite cambiar estilo activo del jugador", async () => {
    const user = userEvent.setup();
    render(<RoundPreparation />);
    expect(usePreparationStore.getState().player.style).toBe("estilista");
    await user.click(
      screen.getByRole("button", { name: /Estilo siguiente/i }),
    );
    expect(usePreparationStore.getState().player.style).toBe("fajador");
  });

  it("modal de golpes solo lista moves desbloqueados", async () => {
    const user = userEvent.setup();
    usePreparationStore.getState().configureMatch({
      matchId: "novice-1",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "p1",
        name: "Novato",
        imageUrl: null,
        fuerza: 45,
        agilidad: 45,
        vitalidad: 45,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta", "philly_shell"],
        skills: { jab: 30, hook: 30 },
      },
      rival: {
        id: "r1",
        name: "Rival",
        imageUrl: null,
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        style: "fajador",
        availableStyles: ["fajador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["baja"],
        skills: { jab: 40, cross: 40 },
      },
    });
    render(<RoundPreparation />);

    expect(usePreparationStore.getState().plan.guardia).toBe("alta");

    await user.click(screen.getByRole("button", { name: /Elegir golpe slot 1/i }));
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByRole("button", { name: /Jab/i })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: /Gancho/i })).toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Cross/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Uppercut/i })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: /Overhand/i })).not.toBeInTheDocument();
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
