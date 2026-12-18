import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { EventResultPage } from "../src/components/event/EventResultPage";
import { useManagerStore } from "../src/stores/managerStore";

const START = "2026-03-02";

function setup() {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-result-faces");
  useManagerStore.getState().setGym({
    name: "Gym Norte",
    city: "Santiago",
    country: "Chile",
    logoUrl: null,
  });
  useManagerStore.setState({
    gameDate: START,
    gameTime: "08:00",
    gymState: {
      ...useManagerStore.getState().gymState,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
    },
  });
  return useManagerStore.getState().addBoxer({
    name: "Leo Díaz",
    nickname: "",
    weightClass: "Ligero",
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

describe("EventResultPage caras y escudos", () => {
  it("muestra caras, escudos y confeti en victoria", () => {
    const boxer = setup();
    const rival = useManagerStore.getState().rivals()[0]!;
    const event = useManagerStore.getState().createEvent({
      date: START,
      eventType: "friendly",
      boxerId: boxer.id,
      rivalId: rival.id,
    });
    useManagerStore.getState().finishEvent(event.id, {
      outcome: "win",
      method: "decision",
      summary: "Victoria por puntos",
      punches: {
        player: { thrown: 80, landed: 40 },
        rival: { thrown: 70, landed: 30 },
      },
      damageByMove: {
        player: { jab: 45 },
        rival: { cross: 20 },
      },
      finishedAt: "2026-03-02T21:00:00.000Z",
    });

    render(
      <MemoryRouter initialEntries={[`/evento/${event.id}/resultado`]}>
        <Routes>
          <Route path="/evento/:id/resultado" element={<EventResultPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId("fight-result")).toHaveTextContent("Victoria");
    expect(screen.getByTestId("result-face-player")).toBeInTheDocument();
    expect(screen.getByTestId("result-face-rival")).toHaveAttribute(
      "data-face-damage",
    );
    expect(screen.getByTestId("result-face-player")).not.toHaveAttribute(
      "data-face-damage",
    );
    expect(screen.getByTestId("result-gym-player")).toBeInTheDocument();
    expect(screen.getByTestId("result-gym-rival")).toBeInTheDocument();
    const confetti = screen.getByTestId("victory-confetti");
    expect(confetti).toBeInTheDocument();
    expect(confetti.className).toMatch(/fixed/);
    expect(confetti.className).toMatch(/inset-0/);
  });
});
