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

vi.mock("../src/hooks/useStorage", () => ({
  useStorage: () => ({
    ready: true,
    error: null,
    fighters: [],
    settings: {
      id: "settings",
      reduceVibration: false,
      reduceMotion: false,
      locale: "es",
      updatedAt: "",
    },
    refresh: vi.fn(),
    updateSettings: vi.fn(),
    backup: vi.fn(),
    restore: vi.fn(),
  }),
}));

const NAV_LABELS = [
  "Inicio",
  "Correo",
  "Boxeadores",
  "Entrenamiento",
  "Pelea",
  "Finanzas",
  "Tienda",
  "Ojeador",
  "Patrocinadores",
];

function renderShell(path = "/") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="correo" element={<div>Correo</div>} />
          <Route path="finanzas" element={<div>Finanzas</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("App layout mobile-first", () => {
  beforeEach(() => {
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
    });
  });

  it("renderiza marca, menú lateral español e inicio", () => {
    renderShell("/");
    expect(screen.getByText("Boxing Manager")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Inicio" })).toBeInTheDocument();
    expect(screen.getByTestId("menu-toggle")).toBeInTheDocument();
    expect(screen.getByTestId("menu-drawer")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Principal" });
    for (const label of NAV_LABELS) {
      expect(nav).toHaveTextContent(label);
    }
    expect(nav).not.toHaveTextContent("Gym");
    expect(nav).not.toHaveTextContent("Nutrición");

    const labels = [...nav.querySelectorAll("a")].map((a) => a.textContent ?? "");
    expect(labels).toHaveLength(NAV_LABELS.length);
    expect(labels[0]).toMatch(/Inicio/);
    expect(labels[1]).toMatch(/Correo/);
    expect(labels[2]).toMatch(/Boxeadores/);
    expect(labels[3]).toMatch(/Entrenamiento/);
    expect(labels[4]).toMatch(/Pelea/);
    expect(labels[5]).toMatch(/Finanzas/);
    expect(labels[6]).toMatch(/Tienda/);
    expect(labels[7]).toMatch(/Ojeador/);
    expect(labels[8]).toMatch(/Patrocinadores/);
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

    const nav = screen.getByRole("navigation", { name: "Principal" });
    await user.click(within(nav).getByRole("link", { name: /Finanzas/i }));
    expect(screen.getByTestId("menu-drawer")).not.toHaveClass("is-open");
    expect(
      within(document.querySelector("main")!).getByText("Finanzas"),
    ).toBeInTheDocument();
  });

  it("durante tutorial offered bloquea secciones excepto Inicio y Correo", () => {
    useManagerStore.setState({
      tutorial: {
        ...emptyTutorialState(),
        status: "offered",
        phase: "offered",
        boxerId: "b1",
      },
    });
    renderShell("/");

    expect(screen.getByRole("link", { name: /Inicio/i })).toBeInTheDocument();
    expect(screen.getByTestId("mail-link")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-B")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-E")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-P")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-F")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-T")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-O")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-R")).toBeInTheDocument();
    expect(screen.getByTestId("tutorial-header-mail-tip")).toBeInTheDocument();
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

    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(within(nav).getByRole("link", { name: /Boxeadores/i })).toBeInTheDocument();
    expect(within(nav).getByRole("link", { name: /Entrenamiento/i })).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-F")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-T")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-P")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-O")).toBeInTheDocument();
    expect(screen.getByTestId("nav-locked-R")).toBeInTheDocument();
  });

  it("botón confirmar prep tiene touch target ≥44px", () => {
    render(<RoundPreparation />);
    expect(screen.getByTestId("round-preparation")).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Confirmar pelea/i });
    expect(btn.className).toMatch(/min-h-\[64px\]|h-16/);
  });
});
