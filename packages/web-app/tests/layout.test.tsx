import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { App } from "../src/App";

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

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-renderer" />,
}));

describe("App layout mobile-first", () => {
  it("renderiza marca, nav español y preparación", () => {
    render(<App />);
    expect(screen.getByText("Boxing Manager")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Principal" })).toBeInTheDocument();
    expect(screen.getByText("Pelea")).toBeInTheDocument();
    expect(screen.getByText("Entrenar")).toBeInTheDocument();
    expect(screen.getByText("Perfil")).toBeInTheDocument();
    expect(screen.getByText("Ajustes")).toBeInTheDocument();
    expect(screen.getByTestId("round-preparation")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Confirmar pelea/i })).toBeInTheDocument();
  });

  it("botón confirmar tiene touch target ≥44px (clase h-16 / min-h)", () => {
    render(<App />);
    const btn = screen.getByRole("button", { name: /Confirmar pelea/i });
    expect(btn.className).toMatch(/min-h-\[64px\]|h-16/);
  });
});
