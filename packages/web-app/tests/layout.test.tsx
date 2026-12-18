import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { emptyTutorialState } from "@boxing-manager/sim-core/tutorial";
import { AppShell } from "../src/components/layout/AppShell";
import { HomePage } from "../src/components/home/HomePage";
import { RoundPreparation } from "../src/components/preparation/RoundPreparation";
import { useManagerStore } from "../src/stores/managerStore";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({
    user: { uid: "u1", email: "t@t.com", displayName: "Tester" },
    loading: false,
    configured: true,
    error: null,
    clearError: vi.fn(),
    loginEmail: vi.fn(),
    registerEmail: vi.fn(),
    loginGoogle: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-renderer" />,
}));

const SIDE_NAV_LABELS = [
  "Inicio",
  "Correo",
  "Boxeadores",
  "Entrenamiento",
  "Finanzas",
  "Tienda",
  "Ojeador",
  "Patrocinadores",
  "Social",
  "Configuración",
];

const BOTTOM_NAV_LABELS = [
  "Inicio",
  "Entrenamiento",
  "Boxeadores",
  "Finanzas",
  "Tienda",
];

function renderShell(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="correo" element={<div>Correo</div>} />
          <Route path="finanzas" element={<div>Finanzas</div>} />
          <Route path="configuracion" element={<div>Configuración</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("App layout mobile-first", () => {
  beforeEach(() => {
    window.localStorage.clear();
    useManagerStore.setState({
      uid: "u1",
      gym: {
        id: "g1",
        name: "Gym Demo",
        city: "Santiago",
        country: "Chile",
        logoUrl: null,
        createdAt: "",
      },
      boxers: [],
      events: [],
      hydrated: true,
      tutorial: emptyTutorialState(),
      scouting: { missions: [], sent: 0, lastFreeSearchOn: null },
    });
  });

  it("renderiza marca, barra inferior, menú lateral completo e inicio", () => {
    renderShell("/");
    const header = screen.getByRole("banner");
    expect(
      within(header).getByRole("img", { name: "Mochero Boxing Manager" }),
    ).toHaveAttribute("data-variant", "horizontal");
    expect(header).not.toHaveTextContent("Gym Demo");
    expect(header).not.toHaveTextContent("Santiago");
    expect(header).not.toHaveTextContent("Tester");
    expect(header).not.toHaveTextContent("t@t.com");
    expect(within(header).getByTestId("header-cash")).toBeInTheDocument();
    expect(within(header).getByRole("button", { name: "Salir" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Inicio" })).toBeInTheDocument();
    expect(screen.getByTestId("menu-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("sidebar-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("menu-drawer")).toBeInTheDocument();
    expect(screen.getByTestId("app-bottom-nav")).toBeInTheDocument();

    const sideNav = screen.getByRole("navigation", { name: "Secciones" });
    for (const label of SIDE_NAV_LABELS) {
      expect(sideNav).toHaveTextContent(label);
    }
    expect(sideNav).not.toHaveTextContent("Gym");
    expect(sideNav).not.toHaveTextContent("Nutrición");

    const sideLabels = [...sideNav.querySelectorAll("a")].map(
      (a) => a.textContent ?? "",
    );
    expect(sideLabels).toHaveLength(SIDE_NAV_LABELS.length);
    expect(sideLabels[0]).toMatch(/Inicio/);
    expect(sideLabels[1]).toMatch(/Correo/);
    expect(sideLabels[2]).toMatch(/Boxeadores/);
    expect(sideLabels[3]).toMatch(/Entrenamiento/);
    expect(sideLabels[4]).toMatch(/Finanzas/);
    expect(sideLabels[5]).toMatch(/Tienda/);
    expect(sideLabels[6]).toMatch(/Ojeador/);
    expect(sideLabels[6]).toMatch(/disponible para buscar/);
    expect(sideLabels[7]).toMatch(/Patrocinadores/);
    expect(sideLabels[8]).toMatch(/Social/);
    expect(sideLabels[9]).toMatch(/Configuración/);
    expect(sideNav).not.toHaveTextContent("Pelea");
    expect(screen.getByTestId("nav-ojeador")).toHaveAttribute("href", "/ojeador");
    expect(screen.getByTestId("nav-ojeador-status")).toHaveTextContent(
      /disponible para buscar/i,
    );

    const bottomNav = screen.getByRole("navigation", { name: "Principal" });
    expect(bottomNav).toHaveAttribute("data-testid", "app-bottom-nav");
    const bottomLabels = [...bottomNav.querySelectorAll("a")].map(
      (a) => a.textContent ?? "",
    );
    expect(bottomLabels).toHaveLength(BOTTOM_NAV_LABELS.length);
    expect(bottomLabels[0]).toMatch(/Inicio/);
    expect(bottomLabels[1]).toMatch(/Entrenamiento/);
    expect(bottomLabels[2]).toMatch(/Boxeadores/);
    expect(bottomLabels[3]).toMatch(/Finanzas/);
    expect(bottomLabels[4]).toMatch(/Tienda/);
    expect(bottomNav).not.toHaveTextContent("Pelea");
    expect(bottomNav.querySelector('a[href^="/evento"]')).toBeNull();
    expect(bottomNav).not.toHaveTextContent("Correo");
    expect(bottomNav).not.toHaveTextContent("Ojeador");
    expect(bottomNav).not.toHaveTextContent("Patrocinadores");
    expect(bottomNav).not.toHaveTextContent("Social");
    expect(bottomNav).not.toHaveTextContent("Configuración");
  });

  it("abre y cierra el drawer móvil", async () => {
    const user = userEvent.setup();
    renderShell("/");
    const toggle = screen.getByTestId("menu-toggle");
    expect(screen.getByTestId("menu-drawer")).not.toHaveClass("is-open");
    expect(screen.queryByTestId("menu-backdrop")).not.toBeInTheDocument();

    await user.click(toggle);
    expect(screen.getByTestId("menu-drawer")).toHaveClass("is-open");
    expect(screen.getByTestId("menu-backdrop")).toBeInTheDocument();
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await user.click(screen.getByTestId("menu-backdrop"));
    expect(screen.getByTestId("menu-drawer")).not.toHaveClass("is-open");
    expect(screen.queryByTestId("menu-backdrop")).not.toBeInTheDocument();
  });

  it("navegar desde el menú cierra el drawer", async () => {
    const user = userEvent.setup();
    renderShell("/");
    await user.click(screen.getByTestId("menu-toggle"));
    expect(screen.getByTestId("menu-drawer")).toHaveClass("is-open");

    const sideNav = screen.getByRole("navigation", { name: "Secciones" });
    await user.click(within(sideNav).getByRole("link", { name: /Finanzas/i }));
    expect(screen.getByTestId("menu-drawer")).not.toHaveClass("is-open");
    expect(
      within(document.querySelector("main")!).getByText("Finanzas"),
    ).toBeInTheDocument();
  });

  it("colapsa y muestra el sidebar de escritorio", async () => {
    const user = userEvent.setup();
    renderShell("/");
    const shell = screen.getByTestId("app-shell");
    const toggle = screen.getByTestId("sidebar-toggle");

    expect(shell).not.toHaveClass("sidebar-collapsed");
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await user.click(toggle);
    expect(shell).toHaveClass("sidebar-collapsed");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-label", "Mostrar menú lateral");
    expect(window.localStorage.getItem("bm-sidebar-collapsed")).toBe("1");

    await user.click(toggle);
    expect(shell).not.toHaveClass("sidebar-collapsed");
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(window.localStorage.getItem("bm-sidebar-collapsed")).toBe("0");
  });

  it("durante tutorial offered solo deja Inicio, Correo y el perfil del boxeador", () => {
    useManagerStore.setState({
      tutorial: {
        ...emptyTutorialState(),
        status: "offered",
        phase: "offered",
        boxerId: "b1",
      },
    });
    renderShell("/");

    const sideNav = screen.getByRole("navigation", { name: "Secciones" });
    expect(within(sideNav).getByRole("link", { name: /Inicio/i })).toBeInTheDocument();
    expect(screen.getByTestId("mail-link")).toBeInTheDocument();
    expect(within(sideNav).getByRole("link", { name: /Boxeadores/i })).toHaveAttribute(
      "href",
      "/boxeadores/b1/perfil",
    );
    expect(
      within(sideNav).getByRole("link", { name: /Configuración/i }),
    ).toHaveAttribute("href", "/configuracion");
    expect(screen.queryByTestId("nav-locked-B")).not.toBeInTheDocument();
    expect(screen.queryByTestId("nav-locked-A")).not.toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-S")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-E")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-F")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-T")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-O")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-R")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-header-mail-tip")).toBeInTheDocument();

    const bottomNav = screen.getByRole("navigation", { name: "Principal" });
    expect(within(bottomNav).getByRole("link", { name: /Inicio/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole("link", { name: /Boxeadores/i })).toHaveAttribute(
      "href",
      "/boxeadores/b1/perfil",
    );
    expect(within(bottomNav).queryByRole("link", { name: /Configuración/i })).toBeNull();
    expect(screen.queryByTestId("nav-bottom-locked-B")).not.toBeInTheDocument();
    expect(screen.getByTestId("nav-bottom-locked-E")).toBeInTheDocument();
    expect(screen.getByTestId("nav-bottom-locked-F")).toBeInTheDocument();
    expect(screen.getByTestId("nav-bottom-locked-T")).toBeInTheDocument();
  });

  it("en fase train1 desbloquea Boxeadores y Entrenamiento", () => {
    useManagerStore.setState({
      tutorial: {
        ...emptyTutorialState(),
        status: "active",
        phase: "train1",
        boxerId: "b1",
        nutritionLocked: true,
      },
    });
    renderShell("/");

    const sideNav = screen.getByRole("navigation", { name: "Secciones" });
    expect(within(sideNav).getByRole("link", { name: /Boxeadores/i })).toBeInTheDocument();
    expect(within(sideNav).getByRole("link", { name: /Entrenamiento/i })).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-F")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-T")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-O")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-R")).toBeInTheDocument();

    const bottomNav = screen.getByRole("navigation", { name: "Principal" });
    expect(within(bottomNav).getByRole("link", { name: /Boxeadores/i })).toBeInTheDocument();
    expect(within(bottomNav).getByRole("link", { name: /Entrenamiento/i })).toBeInTheDocument();
    expect(screen.getByTestId("nav-bottom-locked-F")).toBeInTheDocument();
    expect(screen.getByTestId("nav-bottom-locked-T")).toBeInTheDocument();
  });

  it("en fase fight2 vuelve a bloquear Entrenamiento y el resto", () => {
    useManagerStore.setState({
      tutorial: {
        ...emptyTutorialState(),
        status: "active",
        phase: "fight2",
        boxerId: "b1",
        fightIds: ["ev1", "ev2"],
      },
    });
    renderShell("/");
    expect(screen.getByTestId("nav-locked-E")).toBeInTheDocument();
    expect(screen.getByTestId("nav-bottom-locked-E")).toBeInTheDocument();
    expect(screen.queryByTestId("nav-locked-A")).not.toBeInTheDocument();
    expect(
      within(screen.getByRole("navigation", { name: "Secciones" })).getByRole(
        "link",
        { name: /Configuración/i },
      ),
    ).toHaveAttribute("href", "/configuracion");
    expect(screen.getByTestId("home-train")).toHaveAttribute("data-locked", "true");
    expect(screen.getByTestId("home-scout")).toHaveAttribute("data-locked", "true");
    expect(screen.getByTestId("home-events")).not.toHaveAttribute(
      "data-locked",
      "true",
    );
  });

  it("redirige rutas bloqueadas del tutorial a Inicio", () => {
    useManagerStore.setState({
      tutorial: {
        ...emptyTutorialState(),
        status: "active",
        phase: "fight1",
        boxerId: "b1",
        fightIds: ["ev1"],
      },
    });
    renderShell("/finanzas");
    expect(screen.getByRole("heading", { name: "Inicio" })).toBeInTheDocument();
  });

  it("al terminar el tutorial se libera todo el menú", () => {
    useManagerStore.setState({
      tutorial: {
        ...emptyTutorialState(),
        status: "completed",
        phase: "done",
        boxerId: "b1",
      },
    });
    renderShell("/");
    expect(screen.queryByTestId(/^nav-locked-/)).toBeNull();
    expect(screen.queryByTestId(/^nav-bottom-locked-/)).toBeNull();
    const sideNav = screen.getByRole("navigation", { name: "Secciones" });
    expect(within(sideNav).getByRole("link", { name: /Boxeadores/i })).toHaveAttribute(
      "href",
      "/boxeadores",
    );
  });

  it("barra superior muestra dinero (verde) y fama del gym (dorada) debajo", () => {
    useManagerStore.setState((s) => ({
      gymState: { ...s.gymState, cash: 1500, popularity: 12.4 },
    }));
    renderShell("/");
    const header = screen.getByRole("banner");
    const cash = within(header).getByTestId("header-cash");
    const fame = within(header).getByTestId("header-fame");
    expect(cash).toHaveTextContent("$1.500");
    expect(cash.className).toMatch(/text-emerald-400/);
    expect(fame).toHaveAttribute("aria-label", "Fama 12");
    expect(fame).toHaveAttribute("title", "Fama");
    expect(fame).toHaveTextContent("F");
    expect(fame).toHaveTextContent("12");
    expect(fame.textContent).not.toMatch(/Fama/);
    expect(fame.className).toMatch(/text-fame/);
    expect(
      cash.compareDocumentPosition(fame) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(header).getByRole("button", { name: "Salir" })).toBeInTheDocument();
    expect(within(header).getByTestId("menu-toggle")).toBeInTheDocument();
  });

  it("botón confirmar prep tiene touch target ≥44px", () => {
    render(<RoundPreparation />);
    expect(screen.getByTestId("round-preparation")).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Confirmar pelea/i });
    expect(btn.className).toMatch(/min-h-\[64px\]|h-16/);
  });
});
