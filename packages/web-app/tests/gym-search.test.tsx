import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import type { ScoutMail } from "@boxing-manager/sim-core/mail";
import { GYM_SEARCH_COOLDOWN_DAYS, getScout } from "@boxing-manager/sim-core/scouting";
import { AppShell } from "../src/components/layout/AppShell";
import { BoxersPage } from "../src/components/boxers/BoxersPage";
import { OjeadorPage } from "../src/components/scout/OjeadorPage";
import { MailDetailPage } from "../src/components/mail/MailDetailPage";
import { mailPath } from "../src/data/mailLabels";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "u-g", email: "t@t.com" }, logout: vi.fn() }),
}));

const store = () => useManagerStore.getState();
const PLAIN_DAY = "2026-03-03";
const CHRISTMAS = "2026-12-25";

function seed(date = PLAIN_DAY, level = 1) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-gym-search");
  store().setGym({ name: "Gym", city: "Santiago", country: "Chile" });
  useManagerStore.setState({
    gameDate: date,
    gymState: {
      ...store().gymState,
      level,
      cash: 5000,
      weekBalanceStart: 5000,
      asOf: date,
      weekStart: date,
      lastActivityDate: date,
    },
  });
}

function addBoxer(name: string) {
  store().addBoxer({
    name,
    nickname: "Test",
    weightClass: "ligero",
    fuerza: 45,
    agilidad: 60,
    vitalidad: 45,
    style: "",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
  if (store().tutorial.status === "offered" || store().tutorial.status === "active") {
    store().skipTutorial();
  }
}

function fillRoster() {
  while (!store().rosterFull()) addBoxer(`Boxeador ${store().roster().length + 1}`);
}

const gymMail = (id: string) =>
  store().mailbox.items.find((m): m is ScoutMail => m.id === id && m.kind === "ojeador")!;

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/boxeadores" element={<BoxersPage />} />
          <Route path="/ojeador" element={<OjeadorPage />} />
          <Route path="/boxeadores/:id/perfil" element={<div data-testid="boxer-profile" />} />
          <Route path="/correo/:id" element={<MailDetailPage />} />
          <Route path="/tienda" element={<div data-testid="shop-page" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("búsqueda en tu gym (store)", () => {
  beforeEach(() => seed());

  it("es gratis, deja el informe en el correo y espera unos días de juego", () => {
    addBoxer("Uno");
    const cash = store().gymState.cash;
    const res = store().searchGymBoxer();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(store().gymState.cash).toBe(cash);
    const mail = gymMail(res.mailId);
    expect(mail.report.source).toBe("gym");
    expect(mail.report.prospect.style).toBe("");
    expect(store().searchGymBoxer().ok).toBe(false);
    passDays(GYM_SEARCH_COOLDOWN_DAYS);
    expect(store().searchGymBoxer().ok).toBe(true);
  });

  it("fichar crea el boxeador sin estilo y con su potencial", () => {
    addBoxer("Uno");
    const res = store().searchGymBoxer();
    if (!res.ok) throw new Error(res.reason);
    const signed = store().signProspect(res.mailId);
    expect(signed.ok).toBe(true);
    if (!signed.ok) return;
    expect(signed.boxer.style).toBe("");
    expect(signed.boxer.potential).toBe(gymMail(res.mailId).report.prospect.potential);
  });

  it("con la plantilla llena busca igual pero no deja fichar", () => {
    fillRoster();
    const res = store().searchGymBoxer();
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const signed = store().signProspect(res.mailId);
    expect(signed.ok).toBe(false);
    if (!signed.ok) expect(signed.reason).toMatch(/cupos/);
  });

  it("los ojeadores salen aunque no quede cupo", () => {
    fillRoster();
    expect(store().hireScout({ scoutId: "barrio", weightClass: null }).ok).toBe(true);
    passDays(getScout("barrio")!.days);
    expect(store().mailbox.items.some((m) => m.kind === "ojeador" && m.status === "abierto")).toBe(true);
  });

  it("la búsqueda gratis del domingo no exige cupo libre", () => {
    seed("2026-03-01");
    fillRoster();
    expect(store().freeScoutSearch().ok).toBe(true);
  });
});

describe("búsqueda en tu gym (pantalla)", () => {
  it("muestra el nivel del gym, busca y se ve el prospecto con Fichar → Ver boxeador", async () => {
    seed(PLAIN_DAY, 2);
    addBoxer("Uno");
    const user = userEvent.setup();
    renderAt("/boxeadores");
    expect(screen.getByTestId("gym-search-holiday")).toHaveTextContent(/Hoy no es feriado/);
    expect(screen.getByTestId("gym-search-quality")).toHaveTextContent(/Gym nivel 2/);
    await user.click(screen.getByTestId("gym-search-button"));
    expect(screen.getByTestId("gym-search-result")).toBeInTheDocument();
    expect(screen.getByTestId("prospect-potential")).toBeInTheDocument();
    expect(screen.getByTestId("gym-search-button")).toBeDisabled();
    expect(screen.getByTestId("gym-search-button")).toHaveTextContent(/Disponible en 3 días/);
    await user.click(screen.getByTestId("prospect-sign"));
    await user.click(screen.getByTestId("prospect-to-boxer"));
    expect(screen.getByTestId("boxer-profile")).toBeInTheDocument();
  });

  it("en un feriado dice qué feriado es y promete calidad buena a excelente", () => {
    seed(CHRISTMAS);
    addBoxer("Uno");
    renderAt("/boxeadores");
    const banner = screen.getByTestId("gym-search-holiday");
    expect(banner).toHaveAttribute("data-holiday", "navidad");
    expect(banner).toHaveTextContent(/Navidad del Ring/);
    expect(banner).toHaveTextContent(/bueno a excelente/);
  });

  it("sin cupo avisa y deshabilita Fichar con la razón", async () => {
    seed();
    fillRoster();
    const user = userEvent.setup();
    renderAt("/boxeadores");
    expect(screen.getByTestId("gym-search-full")).toHaveTextContent(/puedes buscar igual/);
    await user.click(screen.getByTestId("gym-search-button"));
    expect(screen.getByTestId("prospect-sign")).toBeDisabled();
    expect(screen.getByTestId("prospect-sign")).toHaveTextContent(/sin cupo libre/);
    expect(screen.getByTestId("prospect-full")).toHaveTextContent(/No quedan cupos/);
  });

  it("el informe en el correo viene de tu gym", () => {
    seed();
    addBoxer("Uno");
    const res = store().searchGymBoxer();
    if (!res.ok) throw new Error(res.reason);
    renderAt(mailPath(res.mailId));
    expect(screen.getByTestId("mail-subject")).toHaveTextContent(/Búsqueda en tu gym/);
    expect(screen.getByTestId("mail-to-boxers")).toBeInTheDocument();
  });

  it("el ojeador con plantilla llena avisa que se puede mandar igual", () => {
    seed();
    fillRoster();
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-roster-full")).toBeInTheDocument();
    expect(screen.getByTestId("scout-send-barrio")).toBeEnabled();
  });
});
