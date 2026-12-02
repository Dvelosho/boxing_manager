import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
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
    });
  });

  it("renderiza marca, nav español e inicio", () => {
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Boxing Manager")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Inicio" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Principal" });
    expect(nav).toHaveTextContent("Inicio");
    expect(nav).toHaveTextContent("Entrenamiento");
    expect(nav).toHaveTextContent("Boxeadores");
    expect(nav).toHaveTextContent("Finanzas");
    expect(nav).toHaveTextContent("Tienda");
    expect(nav).toHaveTextContent("Pelea");
    expect(nav).not.toHaveTextContent("Gym");
    expect(nav).not.toHaveTextContent("Nutrición");
    const labels = [...nav.querySelectorAll("a")].map((a) => a.textContent);
    expect(labels[0]).toMatch(/Inicio/);
    expect(labels[1]).toMatch(/Entrenamiento/);
    expect(labels[2]).toMatch(/Boxeadores/);
    expect(labels[3]).toMatch(/Finanzas/);
    expect(labels[4]).toMatch(/Tienda/);
  });

  it("botón confirmar prep tiene touch target ≥44px", () => {
    render(<RoundPreparation />);
    expect(screen.getByTestId("round-preparation")).toBeInTheDocument();
    const btn = screen.getByRole("button", { name: /Confirmar pelea/i });
    expect(btn.className).toMatch(/min-h-\[64px\]|h-16/);
  });
});
