import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { useManagerStore } from "../src/stores/managerStore";
import { confirmTraining, pickSession } from "./helpers/training";
import { sessionCost } from "@boxing-manager/sim-core/training";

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

  it("muestra días hasta la pelea; la víspera es descanso y después de la pelea no se programa", async () => {
    const user = userEvent.setup();
    renderPage(`/entrenamiento?boxeador=${ctx.boxer.id}&evento=${ctx.eventId}`);
    expect(screen.getByTestId("days-to-fight")).toHaveTextContent(/3 días/);
    expect(screen.getByTestId("train-day")).toHaveAttribute("data-date", START);
    expect(screen.getByTestId("train-slot-1")).toBeInTheDocument();
    expect(screen.getByTestId("train-slot-2")).toBeInTheDocument();
    expect(screen.queryByTestId("train-slot-3")).not.toBeInTheDocument();
    expect(screen.getByTestId("train-cal-mark-2026-03-04")).toHaveTextContent("Desc.");
    expect(screen.getByTestId("train-cal-mark-2026-03-05")).toHaveTextContent("Pelea");

    await user.click(screen.getByTestId("train-cal-2026-03-04"));
    expect(screen.getByTestId("train-day-forced-rest")).toBeInTheDocument();
    await user.click(screen.getByTestId("train-cal-2026-03-06"));
    expect(screen.getByTestId("train-day-blocked")).toHaveTextContent(/después de la pelea/);
    expect(screen.queryByTestId("confirm-training")).not.toBeInTheDocument();
    expect(screen.getByTestId("train-stat-radar")).toBeInTheDocument();
    expect(screen.getByTestId("stat-radar")).toBeInTheDocument();
  });

  it("hoy: categoría → ejercicio → objetivo, confirma y ofrece el día siguiente", async () => {
    const user = userEvent.setup();
    renderPage(`/entrenamiento?boxeador=${ctx.boxer.id}&evento=${ctx.eventId}`);

    await user.click(screen.getByTestId("train-slot-1"));
    expect(screen.getByTestId("train-category-stats")).toHaveTextContent(
      "Mejorar estadísticas base",
    );
    expect(screen.getByTestId("train-category-movimientos")).toBeInTheDocument();
    expect(screen.getByTestId("train-category-guardia")).toBeInTheDocument();
    await user.click(screen.getByTestId("train-category-movimientos"));
    expect(screen.queryByTestId("session-pesas")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("session-saco"));
    await user.click(screen.getByTestId("target-move-jab"));
    expect(screen.getByTestId("train-slot-1")).toHaveTextContent(/saco/i);

    await confirmTraining(user);

    const summary = await screen.findByTestId("training-summary");
    expect(within(summary).getByText(/Golpes/)).toBeInTheDocument();
    expect(useManagerStore.getState().gameDate).toBe(START);
    expect(
      useManagerStore.getState().getBoxer(ctx.boxer.id)!.skills.jab,
    ).toBeGreaterThan(20);

    await user.click(screen.getByTestId("train-add-next-day"));
    expect(screen.getByTestId("train-day")).toHaveAttribute(
      "data-date",
      "2026-03-03",
    );
    expect(screen.getByTestId("train-cal-mark-2026-03-02")).toHaveTextContent("Entrenó");
  });

  it("programa un día futuro, cobra, se puede quitar con devolución y se aplica al llegar", async () => {
    const user = userEvent.setup();
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    useManagerStore.setState({
      gymState: { ...useManagerStore.getState().gymState, cash: 500 },
    });
    renderPage(`/entrenamiento?boxeador=${b.id}`);
    await user.click(screen.getByTestId("train-cal-2026-03-04"));
    await pickSession(user, 1, "stats", "pesas");
    await pickSession(user, 2, "stats", "cardio");
    expect(screen.getByTestId("confirm-training")).toHaveTextContent(/Programar/);
    await confirmTraining(user);

    const cost = sessionCost({ type: "pesas" }) + sessionCost({ type: "cardio" });
    expect(screen.getByTestId("train-day-saved")).toBeInTheDocument();
    expect(useManagerStore.getState().gymState.cash).toBe(500 - cost);
    expect(useManagerStore.getState().trainingSchedule).toEqual([
      expect.objectContaining({ boxerId: b.id, gameDate: "2026-03-04", paid: cost }),
    ]);
    expect(screen.getByTestId("train-day-scheduled")).toBeInTheDocument();
    expect(screen.getByTestId("train-cal-mark-2026-03-04")).toHaveTextContent("Prog.");

    await user.click(screen.getByTestId("train-add-next-day"));
    expect(screen.getByTestId("train-day")).toHaveAttribute("data-date", "2026-03-05");

    await user.click(screen.getByTestId("train-cal-2026-03-04"));
    await user.click(screen.getByTestId("train-cancel-scheduled"));
    expect(useManagerStore.getState().trainingSchedule).toEqual([]);
    expect(useManagerStore.getState().gymState.cash).toBe(500);
  });

  it("calendario normal: 7 días pasados (solo ver) y 7 hacia adelante", async () => {
    const user = userEvent.setup();
    seed(null);
    const b = useManagerStore.getState().roster()[0]!;
    useManagerStore.setState({
      dayLog: [
        {
          date: "2026-03-01",
          training: [
            {
              boxerId: b.id,
              boxerName: b.name,
              status: "trained",
              sessions: ["Pesas / Fuerza"],
            },
          ],
        },
      ],
    });
    renderPage(`/entrenamiento?boxeador=${b.id}`);
    const cal = screen.getByTestId("train-calendar");
    expect(cal).toHaveAttribute("data-mode", "normal");
    expect(within(cal).getAllByRole("tab")).toHaveLength(15);
    expect(screen.getByTestId("train-cal-2026-02-23")).toBeInTheDocument();
    expect(screen.getByTestId("train-cal-2026-03-09")).toBeInTheDocument();
    expect(screen.queryByTestId("train-cal-2026-03-10")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("train-cal-2026-03-01"));
    expect(screen.getByTestId("train-day-past")).toHaveTextContent(/Pesas/);
    expect(screen.queryByTestId("train-slot-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("confirm-training")).not.toBeInTheDocument();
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
    expect(screen.queryByTestId("train-slot-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("confirm-training")).not.toBeInTheDocument();
    expect(screen.getByTestId("train-cal-mark-2026-03-02")).toHaveTextContent("Entrenó");
    await user.click(screen.getByTestId("train-cal-2026-03-03"));
    expect(screen.getByTestId("train-slot-1")).toBeInTheDocument();
  });
});
