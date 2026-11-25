import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LoginPage } from "../src/components/auth/LoginPage";
import { RegisterPage } from "../src/components/auth/RegisterPage";
import { HomePage } from "../src/components/home/HomePage";
import { TrainingPlaceholder } from "../src/components/training/TrainingPlaceholder";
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
  });

  it("register muestra campos de cuenta", () => {
    render(
      <MemoryRouter>
        <RegisterPage />
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: /Crear cuenta/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Nombre de manager/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Registrarme/i })).toBeInTheDocument();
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

  it("home muestra noticias placeholder", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("home-news")).toBeInTheDocument();
    expect(screen.getByText(/placeholder fijo/i)).toBeInTheDocument();
  });

  it("entrenamiento muestra Próximamente", () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<TrainingPlaceholder />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("training-placeholder")).toBeInTheDocument();
    expect(screen.getByText("Próximamente")).toBeInTheDocument();
  });
});
