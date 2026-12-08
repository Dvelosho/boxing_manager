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
    // pelea en 3 días → plan hoy+mañana (2 días); víspera es día 3, fuera del plan
    expect(screen.getByTestId("day-2")).toBeInTheDocument();
    expect(screen.queryByTestId("day-3")).not.toBeInTheDocument();
    expect(screen.getByTestId("train-stat-radar")).toBeInTheDocument();
    expect(screen.getByTestId("stat-radar")).toBeInTheDocument();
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
    expect(useManagerStore.getState().gameDate).toBe(START);
    expect(screen.getByTestId("training-scheduled")).toBeInTheDocument();
    expect(
      useManagerStore.getState().getBoxer(ctx.boxer.id)!.skills.jab,
    ).toBeGreaterThan(20);
  });

  it("sin pelea solo muestra hoy y mañana, sin botones 7/14/30", () => {
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    renderPage(`/entrenamiento?boxeador=${b.id}`);
    expect(screen.queryByTestId("horizon-picker")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "14 días" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "7 días" })).not.toBeInTheDocument();
    expect(screen.getByTestId("day-1")).toBeInTheDocument();
    expect(screen.getByTestId("day-2")).toBeInTheDocument();
    expect(screen.queryByTestId("day-3")).not.toBeInTheDocument();
    expect(screen.getByTestId("training-tab-plan")).toBeInTheDocument();
    expect(screen.getByTestId("training-tab-nutricion")).toBeInTheDocument();
  });

  it("subnav de entrada Stats / Movimientos / Guardia y árboles", async () => {
    const user = userEvent.setup();
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    renderPage(`/entrenamiento?boxeador=${b.id}`);

    const subnav = screen.getByTestId("training-sections");
    expect(subnav).toBeInTheDocument();
    expect(within(subnav).getByRole("tab", { name: "Stats" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(
      within(subnav).getByRole("tab", { name: "Movimientos" }),
    ).toBeInTheDocument();
    expect(
      within(subnav).getByRole("tab", { name: "Guardia" }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("training-section-body-stats")).toBeInTheDocument();
    expect(screen.getByTestId("stat-row-fuerza")).toBeInTheDocument();

    await user.click(screen.getByTestId("training-section-movimientos"));
    expect(screen.getByTestId("skill-trees-panel")).toBeInTheDocument();
    expect(screen.getByTestId("skill-tree-jab")).toBeInTheDocument();
    expect(screen.getByTestId("skill-tree-juegoPies")).toBeInTheDocument();
    expect(screen.getByTestId("skill-node-jab")).toHaveAttribute(
      "data-learned",
      "1",
    );
    expect(screen.getByTestId("skill-node-jab_body")).toHaveAttribute(
      "data-unlocked",
      "0",
    );
    expect(screen.getByTestId("skill-progress-jab")).toHaveTextContent(/20\s*\/\s*100/);

    await user.click(screen.getByTestId("training-section-guardia"));
    expect(screen.getByTestId("training-section-body-guardia")).toBeInTheDocument();
    expect(screen.queryByTestId("stance-row-orthodox")).not.toBeInTheDocument();
    expect(screen.getByTestId("guard-row-alta")).toBeInTheDocument();
  });

  it("abre Guardia desde ?seccion=guardia al entrar", () => {
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    renderPage(`/entrenamiento?boxeador=${b.id}&seccion=guardia`);
    expect(screen.getByTestId("training-section-guardia")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("training-section-body-guardia")).toBeInTheDocument();
  });

  it("acepta el alias legacy ?seccion=postura → Guardia", () => {
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    renderPage(`/entrenamiento?boxeador=${b.id}&seccion=postura`);
    expect(screen.getByTestId("training-section-guardia")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("training-section-body-guardia")).toBeInTheDocument();
  });

  it("bloquea agregar sesiones si ya hay entrenamiento en curso hoy", async () => {
    const user = userEvent.setup();
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    useManagerStore.setState({
      dayLog: [
        {
          date: START,
          training: [
            { boxerId: b.id, boxerName: b.name, sessions: ["Saco"] },
          ],
        },
      ],
    });
    renderPage(`/entrenamiento?boxeador=${b.id}`);
    expect(screen.getByTestId("training-in-progress")).toBeInTheDocument();
    expect(screen.getByTestId("day-1-slot-1")).toBeDisabled();
    expect(screen.queryByTestId("confirm-training")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("day-1-slot-1"));
    expect(screen.queryByTestId("session-saco")).not.toBeInTheDocument();
  });
});
