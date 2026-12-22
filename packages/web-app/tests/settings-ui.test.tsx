import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { SettingsPage } from "../src/components/settings/SettingsPage";
import {
  isMusicEnabled,
  isSoundsEnabled,
} from "../src/utils/audioPrefs";
import { isPixelDemoGraphicsEnabled } from "../src/utils/fightGraphicsPrefs";

const logout = vi.fn(async () => undefined);
const exportSnapshot = vi.fn(() => ({
  version: 1 as const,
  uid: "u1",
  gym: null,
  boxers: [],
  events: [],
  updatedAt: "2026-01-01T00:00:00.000Z",
}));
const importSnapshot = vi.fn(() => ({ ok: true as const }));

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

vi.mock("../src/stores/managerStore", () => ({
  useManagerStore: (
    selector: (s: {
      exportSnapshot: typeof exportSnapshot;
      importSnapshot: typeof importSnapshot;
    }) => unknown,
  ) =>
    selector({
      exportSnapshot,
      importSnapshot,
    }),
}));

vi.mock("../src/lib/saveBackup", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/saveBackup")>(
    "../src/lib/saveBackup",
  );
  return {
    ...actual,
    downloadManagerBackup: vi.fn(),
  };
});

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
    expect(screen.getByTestId("settings-pixel-demo-switch")).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(isPixelDemoGraphicsEnabled()).toBe(false);
    expect(screen.queryByText(/idioma|language|English/i)).not.toBeInTheDocument();
  });

  it("guarda el volumen de música y sonidos", () => {
    renderSettings();
    const music = screen.getByTestId("settings-music-volume-slider");
    const sounds = screen.getByTestId("settings-sounds-volume-slider");
    expect(music).toHaveValue("100");
    expect(sounds).toHaveValue("100");
    fireEvent.change(music, { target: { value: "40" } });
    fireEvent.change(sounds, { target: { value: "25" } });
    expect(window.localStorage.getItem("bm.musicVolume")).toBe("0.4");
    expect(window.localStorage.getItem("bm.soundsVolume")).toBe("0.25");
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

    await user.click(screen.getByTestId("settings-pixel-demo-switch"));
    expect(screen.getByTestId("settings-pixel-demo-switch")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(window.localStorage.getItem("bm.fightPixelDemo")).toBe("1");
    expect(isPixelDemoGraphicsEnabled()).toBe(true);
  });

  it("enlaza al aviso de privacidad", () => {
    renderSettings();
    expect(screen.getByTestId("settings-privacy-link")).toHaveAttribute(
      "href",
      "/aviso-privacidad",
    );
  });

  it("permite volver a ver la intro", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    window.addEventListener("bm-replay-intro", spy);
    renderSettings();
    await user.click(screen.getByTestId("settings-replay-intro"));
    expect(spy).toHaveBeenCalledTimes(1);
    window.removeEventListener("bm-replay-intro", spy);
  });

  it("muestra agradecimientos con crédito a friendlyjoe", () => {
    renderSettings();
    expect(screen.getByRole("heading", { name: "Agradecimientos" })).toBeInTheDocument();
    const link = screen.getByTestId("settings-credits-friendlyjoe");
    expect(link).toHaveAttribute(
      "href",
      "https://freesound.org/people/friendlyjoe/",
    );
    expect(link).toHaveTextContent("friendlyjoe");
  });

  it("Cerrar sesión llama logout", async () => {
    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByTestId("settings-logout"));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it("muestra exportar/importar y exporta la partida", async () => {
    const user = userEvent.setup();
    const { downloadManagerBackup } = await import("../src/lib/saveBackup");
    renderSettings();
    expect(screen.getByTestId("settings-backup")).toBeInTheDocument();
    expect(screen.getByTestId("settings-export")).toHaveTextContent(
      "Exportar partida",
    );
    expect(screen.getByTestId("settings-import")).toHaveTextContent(
      "Importar partida",
    );
    await user.click(screen.getByTestId("settings-export"));
    expect(exportSnapshot).toHaveBeenCalled();
    expect(downloadManagerBackup).toHaveBeenCalled();
    expect(screen.getByTestId("settings-backup-msg")).toHaveTextContent(
      /descargada/i,
    );
  });
});
