import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { useManagerStore } from "../src/stores/managerStore";

const START = "2026-03-02";

function seed(fightDate: string | null) {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-ui");
  useManagerStore.setState({ gameDate: START });
  const boxer = useManagerStore.getState().addBoxer({
    name: "Sofía Vega",
    nickname: "La Flecha",
    weightClass: "Ligero",
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
  let eventId = "";
  if (fightDate) {
    const rival = useManagerStore.getState().rivals()[0]!;
    eventId = useManagerStore.getState().createEvent({
      date: fightDate,
      eventType: "regional",
      boxerId: boxer.id,
      rivalId: rival.id,
    }).id;
  }
  return { boxer, eventId };
}

function renderPage(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/entrenamiento" element={<TrainingPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("TrainingPage", () => {
  let ctx: ReturnType<typeof seed>;
  beforeEach(() => {
    ctx = seed("2026-03-05");
  });

  it("muestra días hasta la pelea y fuerza el descanso la víspera", () => {
    renderPage(`/entrenamiento?boxeador=${ctx.boxer.id}&evento=${ctx.eventId}`);
    expect(screen.getByTestId("days-to-fight")).toHaveTextContent(/3 días/);
    expect(screen.getByTestId("day-1-slot-1")).toBeInTheDocument();
    expect(screen.getByTestId("day-1-slot-2")).toBeInTheDocument();
    expect(screen.queryByTestId("day-1-slot-3")).not.toBeInTheDocument();
    expect(screen.getByTestId("day-3-forced-rest")).toBeInTheDocument();
    expect(screen.queryByTestId("day-3-slot-1")).not.toBeInTheDocument();
  });

  it("elige sesión con objetivo, confirma, avanza los días y muestra el resumen", async () => {
    const user = userEvent.setup();
    renderPage(`/entrenamiento?boxeador=${ctx.boxer.id}&evento=${ctx.eventId}`);

    await user.click(screen.getByTestId("day-1-slot-1"));
    await user.click(screen.getByTestId("session-saco"));
    await user.click(screen.getByTestId("target-move-jab"));
    expect(screen.getByTestId("day-1-slot-1")).toHaveTextContent(/saco/i);

    await user.click(screen.getByTestId("confirm-training"));
    await user.click(screen.getByTestId("confirm-training-accept"));

    const summary = await screen.findByTestId("training-summary");
    expect(within(summary).getByText(/Golpes/)).toBeInTheDocument();
    expect(useManagerStore.getState().gameDate).toBe("2026-03-05");
    expect(
      useManagerStore.getState().getBoxer(ctx.boxer.id)!.skills.jab,
    ).toBeGreaterThan(20);
  });

  it("sin pelea permite elegir cuántos días planificar", async () => {
    const user = userEvent.setup();
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    renderPage(`/entrenamiento?boxeador=${b.id}`);
    expect(screen.getByTestId("horizon-picker")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "14 días" }));
    expect(screen.getByTestId("day-14")).toBeInTheDocument();
    expect(screen.queryByTestId("day-15")).not.toBeInTheDocument();
    expect(screen.queryByTestId("day-14-forced-rest")).not.toBeInTheDocument();
  });
});
