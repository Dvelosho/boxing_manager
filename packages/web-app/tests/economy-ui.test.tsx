import { foodOf, foodSpent } from "./helpers/food";
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { sessionCost } from "@boxing-manager/sim-core/training";
import { fightSalary } from "@boxing-manager/sim-core/gym";
import { HomePage } from "../src/components/home/HomePage";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { EventResultPage } from "../src/components/event/EventResultPage";
import { NewEventPage } from "../src/components/event/NewEventPage";
import { useManagerStore } from "../src/stores/managerStore";
import { mailOffer } from "./helpers/sponsors";

function seed(cash?: number) {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-eco-ui");
  useManagerStore.setState({ gameDate: "2026-03-02" });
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
  if (cash !== undefined) {
    const g = useManagerStore.getState().gymState;
    useManagerStore.setState({ gymState: { ...g, cash, weekBalanceStart: cash } });
  }
  return boxer;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/entrenamiento" element={<TrainingPage />} />
        <Route path="/evento/nuevo" element={<NewEventPage />} />
        <Route path="/evento/:id/prep" element={<p>Preparación</p>} />
        <Route path="/evento/:id/resultado" element={<EventResultPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("Home", () => {
  it("muestra popularidad y sueldo de cada boxeador (caja va al header)", () => {
    const b = seed(250);
    renderAt("/");
    expect(screen.queryByTestId("home-cash")).not.toBeInTheDocument();
    expect(screen.getByTestId("dev-advance-day")).toBeInTheDocument();
    const row = screen.getByTestId(`home-economy-${b.id}`);
    expect(within(row).getByTestId("home-popularity")).toHaveTextContent("5");
    expect(within(row).getByTestId("home-salary")).toHaveTextContent(
      `$${fightSalary(b.popularity)}`,
    );
  });

  it("avisa del préstamo mafioso al primer saldo negativo", () => {
    const b = seed(-120);
    const res = useManagerStore.getState().trainBoxer(b.id, [{ sessions: [] }]);
    if (!res.ok) throw new Error(res.reason);
    renderAt("/");
    // Bailout leaves the cash buffer of the mafia loan (shown in header, not home body).
    expect(useManagerStore.getState().gymState.cash).toBe(500);
    expect(screen.getByTestId("home-mafia")).toHaveTextContent(/Préstamo mafioso/);
    expect(screen.getByTestId("home-mail")).toHaveTextContent(/\d sin leer/);
    expect(screen.getByTestId("home-mail")).toHaveTextContent(/favor entre amigos|Un favor/i);
  });
});

describe("Entrenamiento con costo", () => {
  it("muestra el costo en el selector de sesión y el saldo", async () => {
    const user = userEvent.setup();
    const b = seed(1000);
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    expect(within(screen.getByTestId("train-economy")).getByTestId("cash")).toHaveTextContent(
      "$1.000",
    );
    await user.click(screen.getByTestId("day-1-slot-1"));
    expect(screen.getByTestId("session-saco-cost")).toHaveTextContent("Gratis");
    expect(screen.getByTestId("session-sparring-cost")).toHaveTextContent(
      `$${sessionCost({ type: "sparring" })}`,
    );
    await user.click(screen.getByTestId("session-pesas"));
  });

  it("sin dinero bloquea lo de pago, lo explica y deja entrenar gratis", async () => {
    const user = userEvent.setup();
    const b = seed(0);
    // Keep the debt open so food can leave cash negative without a new loan.
    useManagerStore.setState({
      story: {
        mafiaStatus: "active",
        offeredIds: [],
        buffs: [],
        mafia: {
          base: 600,
          phase: "cobro1",
          amountDue: 1200,
          dueDate: "2026-03-05",
          startedOn: "2026-03-02",
          mailId: "mafia:ui",
        },
      },
    });
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    await user.click(screen.getByTestId("day-1-slot-1"));
    expect(screen.getByTestId("session-sparring")).toBeDisabled();
    expect(screen.getByTestId("session-sparring-blocked")).toHaveTextContent(/Sin dinero/);
    for (const free of ["saco", "cuerda", "sombra", "descanso"]) {
      expect(screen.getByTestId(`session-${free}`)).toBeEnabled();
    }
    await user.click(screen.getByTestId("session-cuerda"));
    await user.click(screen.getByTestId("confirm-training"));
    await user.click(screen.getByTestId("confirm-training-accept"));
    expect(await screen.findByTestId("training-summary")).toBeInTheDocument();
    expect(useManagerStore.getState().gymState.cash).toBe(-foodSpent());
  });

  it("el saldo ya comprometido en la agenda bloquea la siguiente sesión de pago", async () => {
    const user = userEvent.setup();
    const price = sessionCost({ type: "sparring" });
    const b = seed(price);
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    await user.click(screen.getByTestId("day-1-slot-1"));
    await user.click(screen.getByTestId("session-sparring"));
    await user.click(screen.getByTestId("target-general"));
    expect(screen.getByTestId("plan-cost")).toHaveTextContent(`Costo: $${price}`);
    await user.click(screen.getByTestId("day-1-slot-2"));
    expect(screen.getByTestId("session-sparring")).toBeDisabled();
    expect(screen.getByTestId("picker-balance")).toHaveTextContent("$0");
  });

  it("cobra al confirmar y muestra el gasto en el resumen", async () => {
    const user = userEvent.setup();
    const b = seed(1000);
    renderAt(`/entrenamiento?boxeador=${b.id}`);
    await user.click(screen.getByTestId("day-1-slot-1"));
    await user.click(screen.getByTestId("session-cardio"));
    await user.click(screen.getByTestId("confirm-training"));
    await user.click(screen.getByTestId("confirm-training-accept"));
    expect(await screen.findByTestId("training-spent")).toHaveTextContent(
      `$${sessionCost({ type: "cardio" })}`,
    );
    expect(useManagerStore.getState().gymState.cash).toBe(
      1000 - sessionCost({ type: "cardio" }) - foodSpent(),
    );
  });
});

describe("Resultado de la pelea", () => {
  it("muestra premio, patrocinio y cambio de popularidad", () => {
    const b = seed();
    const store = useManagerStore.getState();
    store.answerOffer(mailOffer("kiosco_don_lalo", b).id, true);
    const rival = store.rivals()[0]!;
    const ev = store.createEvent({
      date: "2026-03-05",
      eventType: "ranking",
      boxerId: b.id,
      rivalId: rival.id,
    });
    store.finishEvent(ev.id, { outcome: "win", method: "ko", summary: "KO", finishedAt: "x" });
    renderAt(`/evento/${ev.id}/resultado`);
    const box = screen.getByTestId("fight-economy");
    expect(within(box).getByTestId("fight-prize")).toHaveTextContent("$");
    expect(within(box).getByTestId("sponsor-payouts")).toBeInTheDocument();
    expect(within(box).getByTestId("fight-popularity")).toHaveTextContent(/\+/);
    expect(within(box).getByTestId("fight-cash")).toHaveTextContent("Caja del manager");
    expect(within(box).getByTestId("fight-salary")).toHaveTextContent("$");
    expect(within(box).getByTestId("fight-gym-popularity")).toBeInTheDocument();
  });
});

describe("Nueva pelea", () => {
  it("permite elegir el torneo de novatos con premio fijo y bloquea la gala", async () => {
    const user = userEvent.setup();
    seed();
    renderAt("/evento/nuevo");
    const select = screen.getByLabelText("Evento especial");
    expect(
      within(select).getByRole("option", { name: /Gala regional/ }),
    ).toBeDisabled();
    await user.selectOptions(select, "torneo_novatos");
    expect(screen.getByTestId("prize-estimate")).toHaveTextContent(/Premio fijo/);
    expect(screen.getByTestId("special-info")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Ir a preparación/ }));
    const ev = useManagerStore.getState().events[0]!;
    expect(ev.specialEventId).toBe("torneo_novatos");
  });
});
