import { foodSpent } from "./helpers/food";
import { passDays } from "./helpers/time";
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { gymConfig, type GymState } from "@boxing-manager/sim-core/gym";
import { GymPage } from "../src/components/gym/GymPage";
import { ShopPage } from "../src/components/gym/ShopPage";
import { BoxerFormPage } from "../src/components/boxers/BoxerFormPage";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { MailPage } from "../src/components/mail/MailPage";
import { OjeadorPage } from "../src/components/scout/OjeadorPage";
import { useManagerStore } from "../src/stores/managerStore";
import { formatMoney } from "../src/data/economyLabels";
import { openSlot } from "./helpers/training";

const START = "2026-03-02";

function seed(gym: Partial<GymState> = {}) {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-gym-ui");
  const g = useManagerStore.getState().gymState;
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...g,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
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
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/finanzas" element={<GymPage />} />
        <Route path="/gym" element={<GymPage />} />
        <Route path="/tienda" element={<ShopPage />} />
        <Route path="/boxeadores/nuevo" element={<BoxerFormPage />} />
        <Route path="/ojeador" element={<OjeadorPage />} />
        <Route path="/entrenamiento" element={<TrainingPage />} />
        <Route path="/correo" element={<MailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Pantalla Finanzas", () => {
  it("muestra caja, nivel, cupos, popularidad, instalaciones y el próximo cierre", async () => {
    const user = userEvent.setup();
    seed();
    renderAt("/finanzas");
    expect(screen.getByRole("heading", { name: "Finanzas" })).toBeInTheDocument();
    expect(screen.getByTestId("cash")).toHaveTextContent("$1.000");
    expect(screen.getByTestId("gym-level")).toHaveTextContent("1");
    expect(screen.getByTestId("gym-slots")).toHaveTextContent("1 / 2");
    expect(screen.getByTestId("gym-popularity")).toHaveTextContent(
      String(gymConfig.popularity.initial),
    );
    expect(screen.getByTestId("next-close")).toHaveTextContent(
      `$${gymConfig.levels[0]!.upkeep}`,
    );
    expect(screen.getByTestId("no-reports")).toBeInTheDocument();
    expect(screen.queryByTestId("gym-roster")).not.toBeInTheDocument();
    expect(screen.queryByTestId("gym-buy-slot")).not.toBeInTheDocument();
    expect(screen.queryByTestId("gym-shop-link")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("gym-tab-instalaciones"));
    const facilities = screen.getByTestId("gym-facilities");
    for (const f of ["Sacos de boxeo", "Ring pequeño", "Cuerdas para saltar"]) {
      expect(within(facilities).getByText(f)).toBeInTheDocument();
    }
  });

  it("desde finanzas enlaza a la plantilla y tiene tab de patrocinios", async () => {
    const user = userEvent.setup();
    seed();
    renderAt("/finanzas");
    expect(screen.getByTestId("finanzas-to-boxers")).toHaveAttribute("href", "/boxeadores");
    await user.click(screen.getByTestId("gym-tab-patrocinios"));
    expect(screen.getByTestId("sponsors-page")).toBeInTheDocument();
  });

  it("compra un cupo y sube de nivel desde la tienda", async () => {
    const user = userEvent.setup();
    seed({
      cash: 20000,
      weekBalanceStart: 20000,
      popularity: gymConfig.shop.extraSlot.fameUnlock,
    });
    renderAt("/tienda");
    const slotPrice = gymConfig.shop.extraSlot.priceStep * 1;
    await user.click(screen.getByTestId("buy-slot"));
    expect(useManagerStore.getState().gymState.extraSlots).toBe(1);
    await user.click(screen.getByTestId("upgrade-gym"));
    const g = useManagerStore.getState().gymState;
    expect(g.level).toBe(1);
    expect(g.construction.some((j) => j.kind === "gym" && j.targetLevel === 2)).toBe(true);
    expect(screen.getByTestId("gym-building")).toBeInTheDocument();
    expect(g.cash).toBe(
      20000 - slotPrice - gymConfig.levels[1]!.upgradePrice,
    );
  });

  it("sin fama suficiente bloquea la compra de cupo", () => {
    seed({ cash: 50000, weekBalanceStart: 50000, popularity: 10 });
    renderAt("/tienda");
    expect(screen.getByTestId("buy-slot")).toBeDisabled();
    expect(screen.getByTestId("slot-block")).toHaveTextContent(/popularidad|fama/i);
  });

  it("sin dinero deshabilita la mejora y dice cuánto falta", () => {
    seed({ cash: 100, weekBalanceStart: 100 });
    renderAt("/tienda");
    expect(screen.getByTestId("upgrade-gym")).toBeDisabled();
    expect(screen.getByTestId("upgrade-block")).toHaveTextContent(
      `Te faltan ${formatMoney(gymConfig.levels[1]!.upgradePrice - 100)}`,
    );
  });

  it("con penalizaciones bloquea la tienda y lo avisa por correo", () => {
    seed({
      cash: 50000,
      debtWeeks: gymConfig.debt.graceWeeks + 1,
      popularity: gymConfig.shop.extraSlot.fameUnlock,
    });
    const { unmount } = renderAt("/tienda");
    expect(screen.getByTestId("buy-slot")).toBeDisabled();
    expect(screen.getByTestId("slot-block")).toHaveTextContent(/deuda/);
    unmount();
    renderAt("/correo");
    const avisos = screen.getAllByTestId("mail-item-aviso").map((el) => el.textContent);
    expect(avisos.some((t) => /Penalizaciones por deuda/.test(t ?? ""))).toBe(true);
  });

  it("muestra planilla diaria (hoy + historial) sin tipos de movimiento", () => {
    seed();
    passDays(1);
    const food = foodSpent();
    const { gameDate, gymState } = useManagerStore.getState();
    const todayFood = gymState.ledger
      .filter((l) => l.kind === "comida" && l.date === gameDate)
      .reduce((n, l) => n + Math.abs(l.amount), 0);
    const pastFood = gymState.ledger
      .filter((l) => l.kind === "comida" && l.date < gameDate)
      .reduce((n, l) => n + Math.abs(l.amount), 0);
    renderAt("/finanzas");
    expect(screen.getByTestId("ledger-section")).toBeInTheDocument();
    expect(screen.getByTestId("ledger-sheet")).toBeInTheDocument();
    expect(screen.queryByTestId("ledger-kinds")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ledger-kind-comida")).not.toBeInTheDocument();
    expect(screen.queryByTestId("ledger-category-totals")).not.toBeInTheDocument();

    expect(screen.getByTestId("ledger-day-today")).toBeInTheDocument();
    expect(food).toBeGreaterThan(0);
    expect(screen.getByTestId("ledger-day-today-gastos")).toHaveTextContent(
      formatMoney(todayFood === 0 ? 0 : -todayFood),
    );
    expect(screen.getByTestId("ledger-day-today-total")).toHaveTextContent(
      formatMoney(gymState.cash),
    );
    if (pastFood > 0) {
      expect(screen.getByTestId("ledger-history-scroll")).toBeInTheDocument();
    }
  });

  it("historial scrollable con días anteriores tras pasar varios días", () => {
    seed();
    passDays(2);
    renderAt("/finanzas");
    expect(screen.getByTestId("ledger-history-scroll")).toBeInTheDocument();
    const history = screen.getByTestId("ledger-history");
    expect(
      within(history).getAllByTestId(/^ledger-day-2026-/).length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId("ledger-day-today")).toBeInTheDocument();
  });

  it("muestra el informe semanal después de un cierre", () => {
    const b = seed();
    passDays(7);
    const food = useManagerStore.getState().gymState.reports[0]?.lines
      .filter((l) => l.kind === "comida")
      .reduce((n, l) => n + Math.abs(l.amount), 0) ?? 0;
    const expenses = gymConfig.levels[0]!.upkeep + food;
    renderAt("/finanzas");
    const report = screen.getByTestId("weekly-report");
    expect(within(report).getByTestId("report-expenses")).toHaveTextContent(`$${expenses}`);
    expect(within(report).getByTestId("report-balance")).toHaveTextContent(
      `$${gymConfig.cash.initial - expenses}`,
    );
  });

  it("avisa cuando un boxeador quiere irse", () => {
    const b = seed({ departureRisk: {} });
    useManagerStore.setState({
      boxers: useManagerStore
        .getState()
        .boxers.map((x) => (x.id === b.id ? { ...x, popularity: 90 } : x)),
      gymState: { ...useManagerStore.getState().gymState, departureRisk: { [b.id]: 1 } },
    });
    passDays(1);
    renderAt("/correo");
    expect(screen.getByTestId("mail-item-aviso")).toHaveTextContent(/Sofía Vega quiere irse/);
  });
});

describe("Cupos al crear boxeador", () => {
  it("tras el primer boxeador gratis, /nuevo redirige al ojeador", () => {
    seed();
    useManagerStore.getState().addBoxer({
      name: "Dos",
      nickname: "",
      weightClass: "Ligero",
      fuerza: 45,
      agilidad: 45,
      vitalidad: 45,
      style: "estilista",
      learnedGuards: ["alta", "baja"],
      skills: { jab: 20, cross: 20 },
    });
    renderAt("/boxeadores/nuevo");
    // Free create ya usado → ojeador (no crear a mano).
    expect(screen.getByTestId("scout-page")).toBeInTheDocument();
  });
});

describe("Entrenamiento con deuda", () => {
  it("muestra la caja en negativo y deja entrenar gratis", async () => {
    const user = userEvent.setup();
    const b = seed({ cash: -300, weekBalanceStart: -300, debtWeeks: 1 });
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    expect(within(screen.getByTestId("train-economy")).getByTestId("cash")).toHaveTextContent(
      "-$300",
    );
    await openSlot(user, 1, "movimientos");
    expect(screen.getByTestId("session-sparring")).toBeDisabled();
    await user.click(screen.getByTestId("session-back-categories"));
    await user.click(screen.getByTestId("train-category-stats"));
    await user.click(screen.getByTestId("session-cuerda"));
    await user.click(screen.getByTestId("confirm-training"));
    expect(screen.getByTestId("confirm-total")).toHaveTextContent("Gratis");
    await user.click(screen.getByTestId("confirm-training-accept"));
    expect(await screen.findByTestId("training-summary")).toBeInTheDocument();
  });
});
