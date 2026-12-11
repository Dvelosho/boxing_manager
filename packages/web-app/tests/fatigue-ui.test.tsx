import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { BoxersPage } from "../src/components/boxers/BoxersPage";
import { useManagerStore } from "../src/stores/managerStore";
import { pickSession } from "./helpers/training";

const START = "2026-03-02";

function seed(fatigue: number) {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-fatigue-ui");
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
  useManagerStore.setState({
    boxers: useManagerStore
      .getState()
      .boxers.map((b) => (b.id === boxer.id ? { ...b, fatigue } : b)),
  });
  return boxer;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/entrenamiento" element={<TrainingPage />} />
        <Route path="/boxeadores" element={<BoxersPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("indicador y avisos de fatiga", () => {
  let boxerId: string;
  beforeEach(() => {
    boxerId = seed(70).id;
  });

  it("entrenamiento: barra, puntos del calendario y aviso de lesión", async () => {
    const user = userEvent.setup();
    renderAt(`/entrenamiento?boxeador=${boxerId}`);
    expect(screen.getByTestId("train-fatigue")).toHaveAttribute("data-band", "muy_cansado");
    expect(screen.getByTestId(`train-cal-fatigue-${START}`)).toHaveAttribute(
      "data-band",
      "muy_cansado",
    );
    // Idle days recover: in a few days he is fresh again.
    expect(screen.getByTestId("train-cal-fatigue-2026-03-06")).toHaveAttribute(
      "data-band",
      "fresco",
    );
    expect(screen.getByTestId("train-fatigue-forecast")).toHaveTextContent(/70 \(Muy cansado\)/);
    expect(screen.getByTestId("train-fatigue-warning")).toHaveTextContent(/Riesgo de lesión/);

    await pickSession(user, 1, "stats", "cuerda");
    expect(screen.getByTestId("train-fatigue-after")).toHaveTextContent(/70 → 78/);

    await user.click(screen.getByTestId("confirm-training"));
    expect(screen.getByTestId("confirm-fatigue")).toHaveTextContent(/Riesgo de lesión/);
  });

  it("fresco: sin aviso", () => {
    seed(0);
    renderAt(`/entrenamiento`);
    expect(screen.getByTestId("train-fatigue")).toHaveAttribute("data-band", "fresco");
    expect(screen.queryByTestId("train-fatigue-warning")).not.toBeInTheDocument();
  });

  it("plantilla: chip de fatiga por boxeador", () => {
    renderAt("/boxeadores");
    expect(screen.getByTestId(`roster-fatigue-${boxerId}`)).toHaveTextContent(/Muy cansado · 70/);
  });
});
