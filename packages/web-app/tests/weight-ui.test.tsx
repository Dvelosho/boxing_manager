import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import { EVENTS_PATH } from "../src/data/navigation";
import { AppShell } from "../src/components/layout/AppShell";
import { BoxerFormPage } from "../src/components/boxers/BoxerFormPage";
import { BoxersPage } from "../src/components/boxers/BoxersPage";
import { EventFightPage } from "../src/components/event/EventFightPage";
import { EventWeighInPage } from "../src/components/event/EventWeighInPage";
import { MailDetailPage } from "../src/components/mail/MailDetailPage";
import { MailPage } from "../src/components/mail/MailPage";
import { SocialCategoryPage } from "../src/components/social/SocialCategoryPage";
import { SocialHubPage } from "../src/components/social/SocialHubPage";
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

function addBoxer(
  weightClass = PLAYABLE_WEIGHT_CLASS,
  extra: Record<string, unknown> = {},
) {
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

function LocationProbe() {
  const loc = useLocation();
  return <p data-testid="location">{loc.pathname + loc.search}</p>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/boxeadores" element={<BoxersPage />} />
          <Route path="/boxeadores/nuevo" element={<BoxerFormPage />} />
          <Route path="/boxeadores/:id" element={<BoxerFormPage />} />
          <Route path="/social" element={<SocialHubPage />} />
          <Route
            path="/social/categoria/:weightClass"
            element={<SocialCategoryPage />}
          />
          <Route
            path="/social/categoria/:weightClass/eventos"
            element={<SocialCategoryPage events />}
          />
          <Route path="/evento/nuevo" element={<Navigate to={EVENTS_PATH} replace />} />
          <Route path="/evento/:id" element={<div data-testid="event-hub-page" />} />
          <Route path="/evento/:id/prep" element={<div data-testid="prep-page" />} />
          <Route path="/evento/:id/pesaje" element={<EventWeighInPage />} />
          <Route path="/evento/:id/pelea" element={<EventFightPage />} />
          <Route path="/correo" element={<MailPage />} />
          <Route path="/correo/:id" element={<MailDetailPage />} />
          <Route path="/" element={<div data-testid="home" />} />
        </Route>
      </Routes>
      <LocationProbe />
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
    expect(b.weightClass).toBe("welter");
  });

  it("la categoría está fija en welter al crear", () => {
    renderAt("/boxeadores/nuevo");
    expect(screen.getByTestId("boxer-fixed-class")).toHaveTextContent(/Welter/);
    expect(screen.queryByLabelText(/Categoría/i)).not.toBeInTheDocument();
    const height = screen.getByLabelText(/^Altura/) as HTMLInputElement;
    expect(Number(height.max)).toBeGreaterThan(Number(height.min));
  });

  it("al editar muestra la categoría fija y la altura", () => {
    const b = addBoxer("welter");
    renderAt(`/boxeadores/${b.id}`);
    expect(screen.getByRole("heading", { name: /Editar boxeador/i })).toBeInTheDocument();
    expect(screen.getByTestId("boxer-fixed-class")).toHaveTextContent(/Welter/);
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

describe("pelear solo vía Eventos", () => {
  beforeEach(seed);

  it("/evento/nuevo (pelea libre) redirige a Social → Eventos", () => {
    addBoxer();
    renderAt("/evento/nuevo");
    expect(screen.getByTestId("location")).toHaveTextContent(EVENTS_PATH);
    expect(screen.getByTestId("events-tab")).toBeInTheDocument();
    expect(screen.getByTestId("tab-eventos")).toHaveAttribute("aria-selected", "true");
    expect(screen.queryByText(/pelea libre/i)).not.toBeInTheDocument();
  });

  it("una pelea sin evento activo redirige a Eventos", () => {
    addBoxer();
    renderAt("/evento/no-existe/pelea");
    expect(screen.getByTestId("location")).toHaveTextContent(EVENTS_PATH);
    expect(screen.queryByTestId("match-player")).not.toBeInTheDocument();
  });

  it("inscribirse en un evento crea la pelea y abre la ficha", async () => {
    const user = userEvent.setup();
    const b = addBoxer();
    renderAt(EVENTS_PATH);
    await user.click(screen.getByTestId("event-enroll-ranking_peso"));
    const ev = store().events.find((e) => e.boxerId === b.id);
    expect(ev).toBeDefined();
    expect(screen.getByTestId("event-hub-page")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent(`/evento/${ev!.id}`);
  });

  it("desde Boxeadores, Eventos lleva a Social por categoría", async () => {
    const user = userEvent.setup();
    addBoxer();
    renderAt("/boxeadores");
    expect(screen.queryByTestId("events-tab")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("tab-eventos"));
    expect(screen.getByTestId("location")).toHaveTextContent(EVENTS_PATH);
    expect(screen.getByTestId("events-tab")).toBeInTheDocument();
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
