import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { GymPage } from "../src/components/gym/GymPage";
import { ShopPage } from "../src/components/gym/ShopPage";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { useManagerStore } from "../src/stores/managerStore";

const START = "2026-03-02";

function seed(gym: Record<string, unknown> = {}) {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-staff-ui");
  const g = useManagerStore.getState().gymState;
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...g,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
      cash: 20000,
      weekBalanceStart: 20000,
      ...gym,
    },
  });
  return useManagerStore.getState().addBoxer({
    name: "Sofía Vega",
    nickname: "La Flecha",
    weightClass: "Ligero",
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 65, cross: 30 },
    age: 27,
  });
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/finanzas" element={<GymPage />} />
        <Route path="/gym" element={<GymPage />} />
        <Route path="/tienda" element={<ShopPage />} />
        <Route path="/entrenamiento" element={<TrainingPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Entrenadores", () => {
  beforeEach(() => seed({ level: 2, popularity: 20 }));

  it("lista disponibles con requisitos, contrata y despide con confirmación", async () => {
    const user = userEvent.setup();
    renderAt("/finanzas?tab=entrenadores");
    expect(screen.getByTestId("trainer-slots")).toHaveTextContent("General 0/1");
    expect(screen.getByTestId("trainer-slots")).toHaveTextContent("Específicos 0/1");
    expect(screen.getByTestId("no-trainers")).toBeInTheDocument();
    expect(screen.getByTestId("trainer-requirement-general_3")).toHaveTextContent(
      /popularidad del gym 35/,
    );

    await user.click(screen.getByTestId("hire-general_2"));
    expect(screen.getByTestId("trainer-message")).toHaveTextContent(/Contrataste a Marcela/);
    const hired = screen.getByTestId("trainers-hired");
    expect(within(hired).getByTestId("trainer-general_2")).toBeInTheDocument();
    expect(screen.getByTestId("trainer-slots")).toHaveTextContent("General 1/1");

    expect(screen.getByTestId("trainer-block-general_1")).toHaveTextContent(/despídelo/);
    await user.click(screen.getByTestId("replace-general_1"));
    expect(within(screen.getByTestId("trainers-hired")).getByTestId("trainer-general_1"))
      .toBeInTheDocument();

    await user.click(screen.getByTestId("fire-general_1"));
    expect(useManagerStore.getState().gymState.trainers).toHaveLength(1);
    await user.click(screen.getByTestId("fire-confirm-general_1"));
    expect(useManagerStore.getState().gymState.trainers).toHaveLength(0);
    expect(screen.getByTestId("no-trainers")).toBeInTheDocument();
  });
});

describe("Instalaciones", () => {
  beforeEach(() => seed({ level: 1, cash: 2000, weekBalanceStart: 2000 }));

  it("compra, mejora y explica por qué no se puede", async () => {
    const user = userEvent.setup();
    renderAt("/finanzas?tab=instalaciones");
    expect(screen.getByTestId("facility-level-pesas")).toHaveTextContent("No comprada");
    await user.click(screen.getByTestId("facility-buy-pesas"));
    expect(screen.getByTestId("facility-level-pesas")).toHaveTextContent("Nivel 1/3");
    expect(screen.getByTestId("facility-block-pesas")).toHaveTextContent(/gym nivel 2/);
    expect(screen.getByTestId("facility-buy-pesas")).toBeDisabled();
    expect(screen.getByTestId("facilities-upkeep")).toHaveTextContent("$20");
    expect(screen.getByTestId("facility-block-prensa")).toHaveTextContent(/gym nivel 2/);
  });

  it("kinesiología vive en la Tienda como área con obras", () => {
    renderAt("/finanzas?tab=instalaciones");
    expect(screen.queryByTestId("facility-kinesiologia")).toBeNull();
    renderAt("/tienda");
    expect(screen.getByTestId("shop-facility-kinesiologia")).toBeInTheDocument();
    expect(screen.getByTestId("shop-areas")).toBeInTheDocument();
  });
});

describe("Indicadores de bono en entrenamiento", () => {
  it("sin bonos no muestra chips; con entrenador y pesas aparecen en el selector", async () => {
    const user = userEvent.setup();
    const b = seed({ level: 2, popularity: 20 });
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    expect(screen.getByTestId("bonus-count")).toHaveTextContent("Ninguno");
    await user.click(screen.getByTestId("day-1-slot-1"));
    expect(screen.queryByTestId("session-saco-bonus")).toBeNull();
  });

  it("muestra bonos activos, chip por sesión y por objetivo", async () => {
    const user = userEvent.setup();
    const b = seed({ level: 2, popularity: 20 });
    useManagerStore.getState().hireTrainer("general_1");
    useManagerStore.getState().hireTrainer("golpeo_1");
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    expect(screen.getByTestId("bonus-count")).toHaveTextContent("2 activos");
    await user.click(screen.getByTestId("day-1-slot-1"));
    expect(screen.getByTestId("session-saco-bonus")).toHaveTextContent(/Bono/);
    await user.click(screen.getByTestId("session-saco"));
    expect(screen.getByTestId("target-bonus-move-jab")).toHaveTextContent(/^\+\d+%$/);
  });

  it("el resumen cuenta los bonos aplicados", async () => {
    const user = userEvent.setup();
    const b = seed({ level: 2, popularity: 20 });
    useManagerStore.getState().hireTrainer("general_1");
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    await user.click(screen.getByTestId("day-1-slot-1"));
    await user.click(screen.getByTestId("session-pesas"));
    await user.click(screen.getByTestId("confirm-training"));
    await user.click(screen.getByTestId("confirm-training-accept"));
    expect(await screen.findByTestId("training-bonus")).toHaveTextContent(/1 sesión con bono/);
  });
});
