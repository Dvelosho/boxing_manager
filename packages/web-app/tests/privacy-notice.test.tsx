import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PrivacyNoticePage } from "../src/components/legal/PrivacyNoticePage";
import { LoginPage } from "../src/components/auth/LoginPage";
import { RegisterPage } from "../src/components/auth/RegisterPage";
import { SettingsPage } from "../src/components/settings/SettingsPage";

const authState = vi.hoisted(() => ({
  user: null as null | { uid: string; email: string; displayName: string },
  loading: false,
  configured: true,
  error: null as string | null,
  loginEmail: vi.fn(),
  registerEmail: vi.fn(),
  loginGoogle: vi.fn(),
  logout: vi.fn(),
  clearError: vi.fn(),
}));

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => authState,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("../src/stores/managerStore", () => ({
  useManagerStore: (
    selector: (s: {
      exportSnapshot: () => null;
      importSnapshot: () => { ok: true };
    }) => unknown,
  ) =>
    selector({
      exportSnapshot: () => null,
      importSnapshot: () => ({ ok: true as const }),
    }),
}));

describe("Aviso de privacidad", () => {
  beforeEach(() => {
    authState.user = null;
    authState.loading = false;
  });

  it("página pública muestra el aviso y datos de la beta", () => {
    render(
      <MemoryRouter>
        <PrivacyNoticePage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("privacy-notice-page")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Aviso de privacidad/i }),
    ).toBeInTheDocument();
    const body = screen.getByTestId("privacy-notice-page").textContent ?? "";
    expect(body).toMatch(/Firebase Auth/i);
    expect(body).toMatch(/Firestore/i);
    expect(body).toMatch(/likes diarios/i);
    expect(body).toMatch(/velada diaria/i);
    expect(body).toMatch(/reportas un/i);
    expect(screen.getByTestId("privacy-back-login")).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("logueado enlaza a Configuración", () => {
    authState.user = { uid: "u1", email: "t@t.com", displayName: "T" };
    render(
      <MemoryRouter>
        <PrivacyNoticePage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("privacy-to-settings")).toHaveAttribute(
      "href",
      "/configuracion",
    );
    expect(screen.queryByTestId("privacy-back-login")).not.toBeInTheDocument();
  });

  it("login y registro enlazan al aviso", () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("privacy-link")).toHaveAttribute(
      "href",
      "/aviso-privacidad",
    );

    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
    expect(screen.getAllByTestId("privacy-link").at(-1)).toHaveAttribute(
      "href",
      "/aviso-privacidad",
    );
  });

  it("Configuración enlaza al aviso", () => {
    authState.user = { uid: "u1", email: "t@t.com", displayName: "T" };
    render(
      <MemoryRouter>
        <SettingsPage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("settings-privacy")).toBeInTheDocument();
    expect(screen.getByTestId("settings-privacy-link")).toHaveAttribute(
      "href",
      "/aviso-privacidad",
    );
  });
});
