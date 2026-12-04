import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AppShell } from "../src/components/layout/AppShell";
import { BoxerFormPage } from "../src/components/boxers/BoxerFormPage";
import { BoxersPage } from "../src/components/boxers/BoxersPage";
import { EventFightPage } from "../src/components/event/EventFightPage";
import { EventWeighInPage } from "../src/components/event/EventWeighInPage";
import { NewEventPage } from "../src/components/event/NewEventPage";
import { MailDetailPage } from "../src/components/mail/MailDetailPage";
import { MailPage } from "../src/components/mail/MailPage";
import { useManagerStore } from "../src/stores/managerStore";
import { mailOffer } from "./helpers/sponsors";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "u-w", email: "t@t.com" }, logout: vi.fn() }),
}));

vi.mock("../src/components/match/MatchPlayer", () => ({
  MatchPlayer: () => <div data-testid="match-player" />,
}));

const store = () => useManagerStore.getState();
const START = "2026-03-02";

function seed() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-weight-ui");
  store().setGym({ name: "Gym", city: "Santiago", country: "Chile" });
  useManagerStore.setState({ gameDate: START, gameTime: "08:00" });
}

function addBoxer(weightClass = "ligero", extra: Record<string, unknown> = {}) {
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
    ...extra,
  });
  // Non-tutorial suites: dismiss the onboarding bubble so AppShell doesn't redirect.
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
          <Route path="/boxeadores" element={<BoxersPage />} />
          <Route path="/boxeadores/nuevo" element={<BoxerFormPage />} />
          <Route path="/boxeadores/:id" element={<BoxerFormPage />} />
          <Route path="/evento/nuevo" element={<NewEventPage />} />
          <Route path="/evento/:id/pesaje" element={<EventWeighInPage />} />
          <Route path="/evento/:id/pelea" element={<EventFightPage />} />
          <Route path="/correo" element={<MailPage />} />
          <Route path="/correo/:id" element={<MailDetailPage />} />
          <Route path="/" element={<div data-testid="home" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("formulario: altura, alcance y peso", () => {
  beforeEach(seed);

  it("crea con altura (alcance derivado) y muestra el peso sin complexión", async () => {
    const user = userEvent.setup();
    renderAt("/boxeadores/nuevo");
    const height = screen.getByLabelText(/^Altura/) as HTMLInputElement;
    // Age 18: young height penalty caps ligero below the adult max.
    const target = Number(height.max);
    fireEvent.change(height, { target: { value: "170" } });
    const weightLow = screen.getByTestId("body-weight").textContent;
    fireEvent.change(height, { target: { value: String(target) } });
    expect(screen.getByTestId("boxer-height-value")).toHaveTextContent(
      `${target} cm`,
    );
    expect(screen.getByTestId("boxer-reach-readonly")).toHaveTextContent(
      `${Math.round(target * 1.02)} cm`,
    );
    expect(screen.queryByLabelText(/^Alcance/)).not.toBeInTheDocument();
    expect(screen.queryByTestId("boxer-complexion")).not.toBeInTheDocument();
    expect(screen.getByTestId("body-weight").textContent).not.toBe(weightLow);
    await user.type(screen.getByLabelText(/^Nombre$/i), "Tomás");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const b = store().roster()[0]!;
    expect(b.heightCm).toBe(target);
    expect(b.reachCm).toBe(Math.round(target * 1.02));
    expect(b.weightClass).toBe("ligero");
  });

  it("el rango de altura sigue a la categoría", async () => {
    const user = userEvent.setup();
    renderAt("/boxeadores/nuevo");
    const height = screen.getByLabelText(/^Altura/) as HTMLInputElement;
    const ligeroMax = Number(height.max);
    await user.selectOptions(screen.getByLabelText(/Categoría/i), "pesado");
    expect(Number(height.max)).toBeGreaterThan(ligeroMax);
    expect(Number(height.value)).toBeGreaterThanOrEqual(Number(height.min));
  });

  it("al editar la categoría no se cambia", () => {
    const b = addBoxer("welter");
    renderAt(`/boxeadores/${b.id}`);
    expect(screen.getByRole("heading", { name: /Editar boxeador/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Categoría/i)).toBeDisabled();
    expect(screen.getByLabelText(/^Altura/)).toHaveValue(String(b.heightCm));
  });

  it("la lista de boxeadores muestra su altura, alcance y peso", () => {
    const b = addBoxer("ligero", { heightCm: 172, reachCm: 176 });
    renderAt("/boxeadores");
    const line = screen.getByTestId("boxer-body").textContent ?? "";
    expect(line).toContain("172 cm");
    expect(line).toContain("alcance 176 cm");
    expect(line).toContain(String(b.weightKg.toFixed(1)).replace(".", ","));
    expect(screen.queryByRole("link", { name: /^Editar$/i })).not.toBeInTheDocument();
  });
});

describe("nueva pelea: límite de peso y rivales aleatorios", () => {
  beforeEach(seed);

  it("avisa si el boxeador no da el peso de la categoría elegida", async () => {
    const user = userEvent.setup();
    addBoxer("welter", { heightCm: 185, complexion: "robusta" });
    renderAt("/evento/nuevo");
    expect(screen.queryByTestId("weight-check")).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText("Límite de peso"), "ligero");
    expect(screen.getByTestId("weight-rule")).toHaveTextContent(/multa/);
    expect(screen.getByTestId("weight-check")).toHaveAttribute("data-outcome", "fined");
    await user.selectOptions(screen.getByLabelText("Límite de peso"), "pesado");
    expect(screen.getByTestId("weight-check")).toHaveAttribute("data-outcome", "ok");
  });

  it("el torneo trae su categoría con pesaje estricto", async () => {
    const user = userEvent.setup();
    addBoxer("welter", { heightCm: 185, complexion: "robusta" });
    renderAt("/evento/nuevo");
    await user.selectOptions(screen.getByLabelText("Evento especial"), "torneo_novatos");
    expect(screen.getByTestId("weight-limit-special")).toHaveTextContent(/Ligero/);
    expect(screen.getByTestId("weight-rule")).toHaveTextContent(/pierdes la inscripción/);
    expect(screen.getByTestId("weight-check")).toHaveAttribute("data-outcome", "withdrawn");
    expect(screen.queryByLabelText("Límite de peso")).not.toBeInTheDocument();
  });

  it("genera rivales por categoría y dificultad y los deja elegir", async () => {
    const user = userEvent.setup();
    addBoxer();
    renderAt("/evento/nuevo");
    const panel = within(screen.getByTestId("random-rivals"));
    expect(screen.queryByTestId("generated-rivals")).not.toBeInTheDocument();
    await user.selectOptions(panel.getByLabelText("Categoría"), "pluma");
    await user.selectOptions(panel.getByLabelText("Dificultad"), "elite");
    await user.click(panel.getByTestId("generate-rivals"));
    const first = screen.getAllByTestId("generated-rival");
    expect(first).toHaveLength(3);
    expect(first[0]!).toHaveTextContent(/Pluma · Élite/);
    const rivalSelect = screen.getByLabelText("Rival") as HTMLSelectElement;
    expect(store().getBoxer(rivalSelect.value)?.difficulty).toBe("elite");

    await user.selectOptions(panel.getByLabelText("Dificultad"), "facil");
    await user.click(panel.getByTestId("generate-rivals"));
    expect(store().getBoxer(rivalSelect.value)).toMatchObject({
      difficulty: "facil",
      weightClass: "pluma",
    });
    const easy = store().getBoxer(rivalSelect.value)!;
    expect(Object.keys(easy.skills)).toHaveLength(2);
    await user.click(screen.getAllByTestId("generated-rival")[1]!);
    expect(store().getBoxer(rivalSelect.value)?.difficulty).toBe("facil");
  });

  it("la pelea creada guarda el límite de la categoría", async () => {
    const user = userEvent.setup();
    addBoxer();
    renderAt("/evento/nuevo");
    await user.selectOptions(screen.getByLabelText("Límite de peso"), "welter");
    await user.click(screen.getByRole("button", { name: /Ir a preparación/i }));
    expect(store().events[0]!.weightLimit).toEqual({ classId: "welter", rule: "fine" });
  });
});

describe("pesaje", () => {
  beforeEach(seed);

  function event(boxerId: string, extra: Record<string, unknown> = {}) {
    return store().createEvent({
      date: START,
      eventType: "friendly",
      boxerId,
      rivalId: store().rivals()[0]!.id,
      ...extra,
    });
  }

  it("con sobrepeso en un amistoso: multa, menos energía y sigue a la pelea", async () => {
    const user = userEvent.setup();
    const b = addBoxer("welter", { heightCm: 185, complexion: "robusta" });
    const e = event(b.id, { weightClass: "ligero", allowWeightMiss: true });
    const cash = store().gymState.cash;
    renderAt(`/evento/${e.id}/pesaje`);
    expect(screen.getByTestId("weigh-in-limit")).toHaveTextContent(/Ligero/);
    await user.click(screen.getByTestId("weigh-in-button"));
    const result = screen.getByTestId("weigh-in-result");
    expect(result).toHaveAttribute("data-outcome", "fined");
    expect(result).toHaveTextContent(/Multa/);
    expect(result).toHaveTextContent(/menos de energía/);
    expect(store().gymState.cash).toBeLessThan(cash);
    expect(screen.getByTestId("weigh-in-fight")).toHaveAttribute("href", `/evento/${e.id}/pelea`);
  });

  it("en un torneo con sobrepeso: no pelea y pierde la inscripción", async () => {
    const user = userEvent.setup();
    const b = addBoxer("welter", { heightCm: 185, complexion: "robusta" });
    const e = event(b.id, {
      specialEventId: "torneo_novatos",
      allowWeightMiss: true,
    });
    renderAt(`/evento/${e.id}/pesaje`);
    await user.click(screen.getByTestId("weigh-in-button"));
    expect(screen.getByTestId("weigh-in-result")).toHaveAttribute("data-outcome", "withdrawn");
    expect(screen.getByTestId("weigh-in-result")).toHaveTextContent(/pierde la inscripción/);
    expect(screen.queryByTestId("weigh-in-fight")).not.toBeInTheDocument();
    expect(store().getEvent(e.id)!.status).toBe("withdrawn");
  });

  it("un boxeador en peso pasa y pelea", async () => {
    const user = userEvent.setup();
    const b = addBoxer("ligero");
    const e = event(b.id, { weightClass: "welter" });
    renderAt(`/evento/${e.id}/pesaje`);
    await user.click(screen.getByTestId("weigh-in-button"));
    expect(screen.getByTestId("weigh-in-result")).toHaveAttribute("data-outcome", "ok");
    expect(screen.getByTestId("weigh-in-fight")).toBeInTheDocument();
  });

  it("no se puede pelear sin pesarse: la pelea manda al pesaje", () => {
    const b = addBoxer("ligero");
    const e = event(b.id, { weightClass: "welter" });
    renderAt(`/evento/${e.id}/pelea`);
    expect(screen.getByTestId("weigh-in-page")).toBeInTheDocument();
    expect(screen.queryByTestId("match-player")).not.toBeInTheDocument();
  });

  it("una pelea sin límite va a la intro y luego a pelear", async () => {
    const user = userEvent.setup();
    const b = addBoxer("ligero");
    const e = event(b.id);
    renderAt(`/evento/${e.id}/pesaje`);
    expect(screen.getByTestId("fight-intro")).toBeInTheDocument();
    await user.click(screen.getByTestId("fight-intro-skip"));
    expect(screen.getByTestId("match-player")).toBeInTheDocument();
  });
});

describe("despedir", () => {
  beforeEach(seed);
  afterEach(() => vi.unstubAllGlobals());

  it("muestra el aviso, y el correo explica qué pasó con contratos y ofertas", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("confirm", () => true);
    const b = addBoxer();
    expect(store().answerOffer(mailOffer("energetica_real", b).id, true).ok).toBe(true);
    renderAt("/boxeadores");
    await user.click(screen.getByRole("button", { name: /Despedir/i }));
    expect(screen.getByTestId("fired-notice")).toHaveTextContent(/Despediste a Sofía Vega/);
    expect(store().roster()).toHaveLength(0);

    await user.click(screen.getByRole("link", { name: /Ver el aviso en el Correo/i }));
    const row = screen.getByTestId("mail-item-baja");
    expect(row).toHaveAttribute("data-unread", "true");
    expect(row).toHaveTextContent(/Despediste a Sofía Vega/);
    expect(row).toHaveTextContent(/1 contrato terminado sin multa/);
    await user.click(row);
    expect(screen.getByTestId("mail-body")).toHaveTextContent(/terminaron sin multa ni penalización/);
  });

  it("si cancelas la confirmación, no pasa nada", async () => {
    const user = userEvent.setup();
    vi.stubGlobal("confirm", () => false);
    addBoxer();
    renderAt("/boxeadores");
    await user.click(screen.getByRole("button", { name: /Despedir/i }));
    expect(store().roster()).toHaveLength(1);
    expect(screen.queryByTestId("fired-notice")).not.toBeInTheDocument();
  });
});
