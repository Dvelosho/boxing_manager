import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "../src/components/layout/AppShell";
import { NutritionPage } from "../src/components/nutrition/NutritionPage";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";
import { mailOffer } from "./helpers/sponsors";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "u-n", email: "t@t.com" }, logout: vi.fn() }),
}));

const store = () => useManagerStore.getState();
const START = "2026-03-02";

function seed() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-nutri-ui");
  store().setGym({ name: "Gym", city: "Santiago", country: "Chile" });
  useManagerStore.setState({ gameDate: START });
}

function addBoxer(weightClass = "welter") {
  const boxer = store().addBoxer({
    name: "Sofía Vega",
    nickname: "La Flecha",
    weightClass,
    fuerza: 45,
    agilidad: 70,
    vitalidad: 45,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
  if (
    store().tutorial.status === "offered" ||
    store().tutorial.status === "active"
  ) {
    store().skipTutorial();
  }
  return boxer;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/nutricion" element={<NutritionPage />} />
          <Route path="/boxeadores" element={<div data-testid="boxers-events" />} />
          <Route path="/boxeadores/nuevo" element={<div data-testid="new-boxer" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("pantalla de nutrición", () => {
  beforeEach(seed);

  it("sin boxeadores invita a crear uno", () => {
    renderAt("/nutricion");
    expect(screen.getByTestId("nutrition-empty")).toBeInTheDocument();
  });

  it("la navegación ya no tiene Nutrición; vive en Entrenamiento", () => {
    renderAt("/nutricion");
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(nav).not.toHaveTextContent("Nutrición");
    expect(nav).toHaveTextContent("Entrenamiento");
  });

  it("muestra el peso, las calorías del plan y elige plan y calidad", async () => {
    const user = userEvent.setup();
    const b = addBoxer();
    renderAt(`/nutricion?boxeador=${b.id}`);
    expect(screen.getByTestId("nutrition-kg")).toHaveTextContent(String(b.weightKg).replace(".", ","));
    expect(screen.getByTestId("nutrition-kcal")).toHaveTextContent(/kcal/);
    expect(screen.getByTestId("nutrition-no-weigh")).toBeInTheDocument();

    await user.click(screen.getByTestId("plan-bajar"));
    expect(store().getBoxer(b.id)!.nutrition.plan).toBe("bajar");
    expect(screen.getByTestId("plan-bajar")).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByTestId("quality-premium"));
    expect(store().getBoxer(b.id)!.nutrition.quality).toBe("premium");
    expect(screen.getByTestId("nutrition-cost")).toHaveTextContent(/\$16 por día|\$16/);
  });

  it("con una pelea con límite dice cuánto falta para dar el peso", () => {
    const b = addBoxer("welter");
    store().createEvent({
      date: "2026-03-12",
      eventType: "friendly",
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
      weightClass: "ligero",
      allowWeightMiss: true,
    });
    renderAt(`/nutricion?boxeador=${b.id}`);
    const status = screen.getByTestId("nutrition-weigh-status");
    expect(status).toHaveTextContent(/Todavía no das el peso/);
    expect(status).toHaveTextContent(/Te faltan/);
    expect(screen.getByTestId("weight-chart")).toBeInTheDocument();
  });

  it("el plan de bajar hace que se dé el peso a tiempo", async () => {
    const user = userEvent.setup();
    const b = addBoxer("welter");
    store().createEvent({
      date: "2026-03-30",
      eventType: "friendly",
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
      weightClass: "ligero",
    });
    renderAt(`/nutricion?boxeador=${b.id}`);
    await user.click(screen.getByTestId("plan-bajar"));
    await user.click(screen.getByTestId("quality-premium"));
    expect(screen.getByTestId("nutrition-weigh-status")).toHaveTextContent(/Das el peso con/);
  });

  it("muestra el descuento del patrocinador de comida", () => {
    const b = addBoxer();
    store().answerOffer(mailOffer("carniceria_wilo_wilo", b).id, true);
    renderAt(`/nutricion?boxeador=${b.id}`);
    expect(screen.getByTestId("nutrition-sponsor")).toHaveTextContent(/Wilo Wilo.*50%/);
    expect(screen.getByTestId("quality-buena")).toHaveTextContent("$4 por día");
  });

  it("bajar de categoría: inicia el plan y al llegar se confirma con sus efectos", async () => {
    const user = userEvent.setup();
    const b = addBoxer("welter");
    const first = renderAt(`/nutricion?boxeador=${b.id}`);
    await user.click(screen.getByTestId("class-start-ligero"));
    expect(store().getBoxer(b.id)!.nutrition).toMatchObject({ plan: "bajar", targetClass: "ligero" });
    expect(screen.getByTestId("nutrition-message")).toHaveTextContent(/Plan listo/);
    expect(screen.getByTestId("class-progress")).toBeInTheDocument();

    const days = 30;
    passDays(days);
    first.unmount();
    renderAt(`/nutricion?boxeador=${b.id}`);
    await user.click(screen.getByTestId("class-confirm-ligero"));
    expect(store().getBoxer(b.id)!.weightClass).toBe("ligero");
    expect(screen.getByTestId("class-changed")).toHaveTextContent(/ahora pelea en Ligero/i);
  });
});
