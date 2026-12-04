import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { SettingsPage } from "../src/components/settings/SettingsPage";
import {
  isMusicEnabled,
  isSoundsEnabled,
} from "../src/utils/audioPrefs";

const logout = vi.fn(async () => undefined);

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
    logout,
  }),
}));

function renderSettings() {
  return render(
    <MemoryRouter>
      <SettingsPage />
    </MemoryRouter>,
  );
}

describe("Configuración", () => {
  beforeEach(() => {
    window.localStorage.clear();
    logout.mockClear();
  });

  it("muestra toggles Música y Sonidos activos por defecto", () => {
    renderSettings();
    expect(screen.getByRole("heading", { name: "Configuración" })).toBeInTheDocument();
    expect(screen.getByTestId("settings-page")).toBeInTheDocument();

    const music = screen.getByTestId("settings-music-switch");
    const sounds = screen.getByTestId("settings-sounds-switch");
    expect(music).toHaveAttribute("aria-checked", "true");
    expect(sounds).toHaveAttribute("aria-checked", "true");
    expect(isMusicEnabled()).toBe(true);
    expect(isSoundsEnabled()).toBe(true);
    expect(screen.queryByText(/idioma|language|English/i)).not.toBeInTheDocument();
  });

  it("persiste preferencias de Música y Sonidos en localStorage", async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByTestId("settings-music-switch"));
    expect(screen.getByTestId("settings-music-switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(window.localStorage.getItem("bm.musicEnabled")).toBe("0");
    expect(isMusicEnabled()).toBe(false);

    await user.click(screen.getByTestId("settings-sounds-switch"));
    expect(screen.getByTestId("settings-sounds-switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(window.localStorage.getItem("bm.soundsEnabled")).toBe("0");
    expect(isSoundsEnabled()).toBe(false);

    await user.click(screen.getByTestId("settings-music-switch"));
    expect(window.localStorage.getItem("bm.musicEnabled")).toBe("1");
    expect(isMusicEnabled()).toBe(true);
  });

  it("Cerrar sesión llama logout", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByTestId("settings-logout"));
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
