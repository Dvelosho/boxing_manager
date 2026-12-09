import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { getScout, scoutingConfig } from "@boxing-manager/sim-core/scouting";
import type { ScoutMail } from "@boxing-manager/sim-core/mail";
import { AppShell } from "../src/components/layout/AppShell";
import { BoxersPage } from "../src/components/boxers/BoxersPage";
import { HomePage } from "../src/components/home/HomePage";
import { MailDetailPage } from "../src/components/mail/MailDetailPage";
import { MailPage } from "../src/components/mail/MailPage";
import { OjeadorPage } from "../src/components/scout/OjeadorPage";
import { mailPath } from "../src/data/mailLabels";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "u-s", email: "t@t.com" }, logout: vi.fn() }),
}));

const store = () => useManagerStore.getState();
const START = "2026-03-02";
const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));

function seed(cash = 5000, popularity = 5) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-scout-ui");
  store().setGym({ name: "Gym", city: "Santiago", country: "Chile" });
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...store().gymState,
      cash,
      popularity,
      weekBalanceStart: cash,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
    },
  });
}

function addBoxer(name = "Sofía Vega") {
  const boxer = store().addBoxer({
    name,
    nickname: "La Flecha",
    weightClass: "ligero",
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

function reportMail(): ScoutMail {
  store().roster()[0] ?? addBoxer();
  store().hireScout({ scoutId: "barrio", weightClass: "ligero" });
  passDays(getScout("barrio")!.days);
  return store().mailbox.items.find((m): m is ScoutMail => m.kind === "ojeador")!;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="/ojeador" element={<OjeadorPage />} />
          <Route path="/boxeadores" element={<BoxersPage />} />
          <Route path="/boxeadores/:id" element={<div data-testid="boxer-form" />} />
          <Route
            path="/boxeadores/:id/perfil"
            element={<div data-testid="boxer-profile" />}
          />
          <Route path="/correo" element={<MailPage />} />
          <Route path="/correo/:id" element={<MailDetailPage />} />
          <Route path="/tienda" element={<div data-testid="shop-page" />} />
          <Route path="/gym" element={<div data-testid="gym-page" />} />
          <Route path="/finanzas" element={<div data-testid="gym-page" />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("pantalla del ojeador", () => {
  beforeEach(() => seed());

  it("muestra caja, fama y cupos, y los ojeadores con tarifa y días", () => {
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-cash")).toHaveTextContent("$5.000");
    expect(screen.getByTestId("scout-fame")).toHaveTextContent("5");
    expect(screen.getByTestId("scout-barrio")).toHaveTextContent(/\$150/);
    expect(screen.getByTestId("scout-barrio")).toHaveTextContent(/3 días/);
    expect(screen.getByTestId("scout-send-barrio")).toBeEnabled();
  });

  it("los ojeadores mejores están bloqueados por fama y dicen cuánta falta", () => {
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-regional")).toHaveAttribute("data-locked", "true");
    expect(screen.getByTestId("scout-lock-regional")).toHaveTextContent(/fama 20/);
    expect(screen.queryByTestId("scout-send-regional")).toBeNull();
  });

  it("enviar cobra la tarifa y deja la búsqueda en marcha", async () => {
    const user = userEvent.setup();
    renderAt("/ojeador");
    await user.selectOptions(screen.getByTestId("scout-class"), "welter");
    await user.click(screen.getByTestId("scout-send-barrio"));
    expect(screen.getByTestId("scout-notice")).toHaveTextContent(/Vuelve el/);
    expect(screen.getByTestId("scout-cash")).toHaveTextContent("$4.850");
    const mission = screen.getByTestId("scout-mission");
    expect(mission).toHaveTextContent(/Welter/);
    expect(mission).toHaveTextContent(/Vuelve en 3 días/);
    expect(store().scouting.missions[0]!.weightClass).toBe("welter");
  });

  it("sin dinero no deja enviar y dice cuánto falta", () => {
    seed(100);
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-send-barrio")).toBeDisabled();
    expect(screen.getByTestId("scout-poor-barrio")).toHaveTextContent(/\$50/);
  });

  it("con todos los ojeadores fuera avisa y bloquea el botón", async () => {
    const user = userEvent.setup();
    renderAt("/ojeador");
    await user.click(screen.getByTestId("scout-send-barrio"));
    await user.click(screen.getByTestId("scout-send-barrio"));
    expect(screen.getByTestId("scout-busy")).toBeInTheDocument();
    expect(screen.getByTestId("scout-send-barrio")).toBeDisabled();
  });

  it("hay accesos desde Boxeadores y desde el Inicio", async () => {
    const user = userEvent.setup();
    renderAt("/boxeadores");
    expect(screen.getByTestId("tab-ojeador")).toBeInTheDocument();
    expect(screen.getByTestId("tab-ojeador-status")).toHaveTextContent(
      /disponible para buscar/i,
    );
    expect(screen.queryByTestId("boxers-to-shop")).toBeNull();
    expect(screen.queryByTestId("boxers-to-shop-slot")).toBeNull();
    await user.click(screen.getByTestId("tab-ojeador"));
    expect(screen.getByTestId("scout-page")).toBeInTheDocument();
  });

  it("en la plantilla no aparece el botón Editar ni comprar cupo", () => {
    addBoxer();
    renderAt("/boxeadores");
    expect(screen.queryByRole("link", { name: /^Editar$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /comprar cupo/i })).not.toBeInTheDocument();
    expect(screen.getByTestId("roster-empty-slot")).toBeInTheDocument();
    expect(screen.getByTestId("roster-empty-to-scout")).toHaveAttribute("href", "/ojeador");
  });

  it("muestra tarjeta vacía de ojeador cuando hay cupo de búsqueda", () => {
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-empty-slot")).toBeInTheDocument();
  });

  it("al enviar ojeador, la nav de Boxeadores pasa a en búsqueda", async () => {
    const user = userEvent.setup();
    const first = renderAt("/ojeador");
    await user.click(screen.getByTestId("scout-send-barrio"));
    expect(screen.queryByTestId("scout-empty-slot")).toBeNull();
    first.unmount();
    renderAt("/boxeadores");
    expect(screen.getByTestId("tab-ojeador-status")).toHaveTextContent(/en búsqueda/i);
  });

  it("el Inicio avisa del prospecto por fichar", () => {
    reportMail();
    renderAt("/");
    expect(screen.getByTestId("home-scout")).toHaveTextContent(/1 prospecto por fichar/);
  });
});

describe("techo de calidad por fama del gym", () => {
  const tiers = scoutingConfig.qualityCap;

  it("con poca fama muestra la calidad máxima de hoy y cuánta fama falta para la siguiente", () => {
    seed(5000, 5);
    renderAt("/ojeador");
    const current = screen.getByTestId("scout-cap-current");
    expect(current).toHaveTextContent("Normal");
    expect(current).toHaveTextContent(`stats hasta ${tiers[0]!.maxStatTotal}`);
    const next = screen.getByTestId("scout-cap-next");
    expect(next).toHaveTextContent(`Destacado · stats hasta ${tiers[1]!.maxStatTotal}`);
    expect(next).toHaveTextContent(`fama ${tiers[1]!.popularity}`);
    expect(screen.getByTestId("scout-cap-missing")).toHaveTextContent(`Te faltan ${tiers[1]!.popularity - 5} de fama`);
    expect(within(next).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "5");
    expect(screen.getByTestId("scout-cap-tier-0")).toHaveAttribute("data-state", "actual");
    expect(screen.getByTestId(`scout-cap-tier-${tiers.at(-1)!.popularity}`)).toHaveAttribute("data-state", "bloqueado");
    expect(screen.getByTestId(`scout-cap-tier-${tiers.at(-1)!.popularity}`)).toHaveTextContent(
      `Fama ${tiers.at(-1)!.popularity}`,
    );
  });

  it("con fama intermedia abre la joya parcial y muestra los decimales que faltan", () => {
    const joya = tiers.find((t) => t.quality === "joya")!;
    const after = tiers[tiers.indexOf(joya) + 1]!;
    seed(5000, joya.popularity + 2.5);
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-fame")).toHaveTextContent(String(joya.popularity + 2.5).replace(".", ","));
    expect(screen.getByTestId("scout-cap-current")).toHaveTextContent(`Joya · stats hasta ${joya.maxStatTotal}`);
    expect(screen.getByTestId("scout-cap-missing")).toHaveTextContent(
      `Te faltan ${String(after.popularity - joya.popularity - 2.5).replace(".", ",")} de fama`,
    );
    expect(screen.getByTestId(`scout-cap-tier-${joya.popularity}`)).toHaveAttribute("data-state", "actual");
    expect(screen.getByTestId("scout-cap-tier-0")).toHaveAttribute("data-state", "abierto");
  });

  it("con la fama máxima dice que ya abre los mejores prospectos", () => {
    seed(5000, 100);
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-cap-current")).toHaveTextContent(`Joya · stats hasta ${tiers.at(-1)!.maxStatTotal}`);
    expect(screen.getByTestId("scout-cap-next")).toHaveTextContent(/ya abre los mejores prospectos/);
    expect(screen.queryByTestId("scout-cap-missing")).toBeNull();
    expect(screen.getByTestId("scout-cap")).toHaveTextContent(/los mejores talentos quieren firmar/);
  });

  it("cada ojeador dice el mejor prospecto que puede traer con la fama de hoy", () => {
    seed(5000, 5);
    const first = renderAt("/ojeador");
    expect(screen.getByTestId("scout-best-barrio")).toHaveTextContent("Normal");
    expect(screen.queryByTestId("scout-best-internacional")).toBeNull();
    first.unmount();
    seed(5000, 100);
    renderAt("/ojeador");
    expect(screen.getByTestId("scout-best-barrio")).toHaveTextContent("Destacado");
    expect(screen.getByTestId("scout-best-internacional")).toHaveTextContent("Joya");
  });
});

describe("informe del ojeador en el Correo", () => {
  beforeEach(() => seed());

  it("aparece en la lista y se abre con la descripción y rangos, sin datos ocultos", () => {
    const mail = reportMail();
    const { prospect: p, ranges } = mail.report;
    expect(mail.report.description).toMatch(/prospecto/i);
    expect(mail.report.description).not.toMatch(/chico/i);
    const view = renderAt("/correo");
    const item = screen.getByTestId("mail-item-ojeador");
    expect(item).toHaveTextContent(/Ojeador de barrio/);
    expect(item).toHaveTextContent(/encontré un prospecto/i);
    expect(item).toHaveTextContent(mail.report.description);
    expect(item).not.toHaveTextContent(p.name);
    expect(item).not.toHaveTextContent(/chico/i);
    view.unmount();

    renderAt(mailPath(mail.id));
    expect(screen.getByTestId("mail-subject")).toHaveTextContent(
      /Informe del ojeador: encontré un prospecto/i,
    );
    expect(screen.getByTestId("scout-description")).toHaveTextContent(mail.report.description);
    expect(screen.getByTestId("range-fuerza-text")).toHaveTextContent(`${ranges.fuerza[0]}–${ranges.fuerza[1]}`);
    expect(screen.getByTestId("range-habilidad-text")).toBeInTheDocument();
    expect(screen.getByTestId("prospect-class")).toHaveTextContent("Ligero");
    expect(screen.getByTestId("prospect-hidden")).toBeInTheDocument();
    const page = screen.getByTestId("mail-detail");
    expect(page).not.toHaveTextContent(p.name);
    for (const guard of p.learnedGuards) {
      expect(within(page).queryByText(new RegExp(`Guardia ${guard}`, "i"))).toBeNull();
    }
    expect(screen.queryByTestId("prospect-sheet")).toBeNull();
  });

  it("al fichar se revela la ficha completa con los números exactos", async () => {
    const user = userEvent.setup();
    const mail = reportMail();
    const p = mail.report.prospect;
    renderAt(mailPath(mail.id));
    await user.click(screen.getByTestId("prospect-sign"));
    const sheet = screen.getByTestId("prospect-sheet");
    expect(sheet).toHaveTextContent(p.name);
    expect(sheet).toHaveTextContent(String(p.fuerza));
    expect(screen.getByTestId("prospect-signed")).toBeInTheDocument();
    expect(screen.getByTestId("prospect-to-boxer")).toHaveAttribute(
      "href",
      `/boxeadores/${p.id}/perfil`,
    );
    expect(screen.queryByTestId("prospect-sign")).toBeNull();
    expect(store().roster().some((b) => b.id === p.id)).toBe(true);
    await user.click(screen.getByTestId("prospect-to-boxer"));
    expect(screen.getByTestId("boxer-profile")).toBeInTheDocument();
  });

  it("sin cupo no deja fichar y manda a comprar uno", async () => {
    const user = userEvent.setup();
    const mail = reportMail();
    while (!store().rosterFull()) addBoxer(`Boxeador ${store().roster().length}`);
    renderAt(mailPath(mail.id));
    expect(screen.getByTestId("prospect-sign")).toBeDisabled();
    expect(screen.getByTestId("prospect-full")).toHaveTextContent(/No quedan cupos/);
    await user.click(within(screen.getByTestId("prospect-full")).getByRole("link"));
    expect(screen.getByTestId("shop-page")).toBeInTheDocument();
  });

  it("un informe vencido dice que llegaste tarde", () => {
    const mail = reportMail();
    const b = store().roster()[0]!;
    for (let i = 0; i < 4; i++) passDays(7);
    renderAt(mailPath(mail.id));
    expect(screen.getByTestId("prospect-lost")).toHaveTextContent(
      /el prospecto firmó con otro gym/i,
    );
    expect(screen.getByTestId("prospect-lost")).not.toHaveTextContent(/chico/i);
    expect(screen.queryByTestId("prospect-sign")).toBeNull();
  });
});
