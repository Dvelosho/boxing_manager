import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LoginPage } from "../src/components/auth/LoginPage";
import { RegisterPage } from "../src/components/auth/RegisterPage";
import { HomePage } from "../src/components/home/HomePage";
import { TrainingPage } from "../src/components/training/TrainingPage";
import { useManagerStore } from "../src/stores/managerStore";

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

vi.mock("../src/lib/firebase", () => ({
  isFirebaseConfigured: () => true,
  getFirebaseAuth: () => ({}),
  getFirebaseApp: () => ({}),
  googleProvider: {},
}));

describe("Auth screens", () => {
  beforeEach(() => {
    authState.user = null;
    authState.loading = false;
    authState.error = null;
  });

  it("login muestra email, Google y enlace a registro", () => {
    render(
      <MemoryRouter>
        <LoginPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /Iniciar sesión/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Correo/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continuar con Google/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Regístrate/i })).toBeInTheDocument();
    expect(screen.getByTestId("privacy-link")).toHaveAttribute(
      "href",
      "/aviso-privacidad",
    );
  });

  it("register muestra campos de cuenta, confirmar contraseña y Google", async () => {
    const user = await import("@testing-library/user-event").then((m) =>
      m.default.setup(),
    );
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /Crear cuenta/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de manager/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Contraseña$/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Confirmar contraseña/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^Registrarme$/i })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Registrarme con Google/i }),
    ).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Contraseña$/i), "secret1");
    await user.type(screen.getByLabelText(/Confirmar contraseña/i), "secret2");
    await user.click(screen.getByRole("button", { name: /^Registrarme$/i }));
    expect(screen.getByRole("alert")).toHaveTextContent(/no coinciden/i);
    expect(authState.registerEmail).not.toHaveBeenCalled();
  });
});

describe("Home + entrenamiento placeholders", () => {
  beforeEach(() => {
    useManagerStore.setState({
      uid: "test-uid",
      gym: {
        id: "gym-1",
        name: "Gimnasio Test",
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

  it("home muestra noticias del juego", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    const news = screen.getByTestId("home-news");
    expect(news).toBeInTheDocument();
    expect(news).toHaveTextContent(/Sin novedades|sin leer|Ojeador|Pelea|Torneo/i);
  });

  it("entrenamiento sin boxeadores pide crear uno", () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<TrainingPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("training-empty")).toBeInTheDocument();
    expect(screen.getByText(/crea un boxeador/i)).toBeInTheDocument();
  });
});
