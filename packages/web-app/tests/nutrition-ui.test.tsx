import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "../src/components/layout/AppShell";
import { NutritionPage } from "../src/components/nutrition/NutritionPage";
import { useManagerStore } from "../src/stores/managerStore";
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

  it("muestra el peso, las calorías del plan y guarda plan y calidad con alcance", async () => {
    const user = userEvent.setup();
    const b = addBoxer();
    renderAt(`/nutricion?boxeador=${b.id}`);
    expect(screen.getByTestId("nutrition-kg")).toHaveTextContent(String(b.weightKg).replace(".", ","));
    expect(screen.getByTestId("nutrition-kcal")).toHaveTextContent(/kcal/);
    expect(screen.getByTestId("nutrition-no-weigh")).toBeInTheDocument();
    expect(screen.queryByTestId("nutrition-class")).toBeNull();

    await user.click(screen.getByTestId("plan-bajar"));
    expect(store().getBoxer(b.id)!.nutrition.plan).not.toBe("bajar");
    expect(screen.getByTestId("plan-bajar")).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByTestId("quality-premium"));
    await user.click(screen.getByTestId("nutrition-save-btn"));
    await user.click(screen.getByTestId("scope-siempre"));
    await user.click(screen.getByTestId("nutrition-save-confirm"));
    expect(store().getBoxer(b.id)!.nutrition).toMatchObject({
      plan: "bajar",
      quality: "premium",
      scope: "siempre",
    });
    expect(screen.getByTestId("nutrition-cost")).toHaveTextContent(/\$16 por día|\$16/);
    expect(screen.getByTestId("nutrition-message")).toHaveTextContent(/Plan guardado/);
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

  it("antes de guardar, la línea de peso muestra el plan elegido", async () => {
    const user = userEvent.setup();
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
    const chart = screen.getByTestId("weight-chart").querySelector("svg");
    const savedEnd = chart?.getAttribute("aria-label");
    await user.click(screen.getByTestId("plan-bajar"));
    expect(store().getBoxer(b.id)!.nutrition.plan).not.toBe("bajar");
    expect(screen.getByTestId("nutrition-preview-note")).toBeInTheDocument();
    const preview = screen.getByTestId("weight-chart").querySelector("svg");
    expect(preview?.getAttribute("aria-label")).not.toBe(savedEnd);
  });

  it("el plan de bajar hace que se dé el peso a tiempo tras guardar", async () => {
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
    await user.click(screen.getByTestId("nutrition-save-btn"));
    await user.click(screen.getByTestId("scope-hasta_pelea"));
    await user.click(screen.getByTestId("nutrition-save-confirm"));
    expect(store().getBoxer(b.id)!.nutrition).toMatchObject({
      plan: "bajar",
      quality: "premium",
      scope: "hasta_pelea",
      scopeEndsOn: "2026-03-30",
    });
    expect(screen.getByTestId("nutrition-weigh-status")).toHaveTextContent(/Das el peso con/);
  });

  it("muestra el descuento del patrocinador de comida", () => {
    const b = addBoxer();
    store().answerOffer(mailOffer("carniceria_wilo_wilo", b).id, true);
    renderAt(`/nutricion?boxeador=${b.id}`);
    expect(screen.getByTestId("nutrition-sponsor")).toHaveTextContent(/Wilo Wilo.*50%/);
    expect(screen.getByTestId("quality-buena")).toHaveTextContent("$4 por día");
  });
});
