import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { BoxerFormPage } from "../src/components/boxers/BoxerFormPage";
import { ProtectedRoute } from "../src/components/auth/ProtectedRoute";
import { useManagerStore } from "../src/stores/managerStore";
import { toPrepCard } from "../src/components/event/EventPrepPage";
import {
  TUTORIAL_LEARNED_GUARDS,
  TUTORIAL_LEARNED_STANCES,
} from "../src/data/boxerCreate";

const authState = vi.hoisted(() => ({
  user: { uid: "uid-boxer", email: "a@b.c", displayName: "Mgr" } as {
    uid: string;
    email: string;
    displayName: string;
  } | null,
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

function RosterStub() {
  const roster = useManagerStore((s) => s.roster());
  return (
    <div data-testid="roster">
      {roster.map((b) => (
        <div key={b.id}>
          {b.name}|{b.learnedGuards.join(",")}|{Object.keys(b.skills).join(",")}
        </div>
      ))}
    </div>
  );
}

function HomeStub() {
  return <div data-testid="home">home</div>;
}

function renderForm(initial = "/boxeadores/nuevo") {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route element={<ProtectedRoute requireGym />}>
          <Route path="/boxeadores/nuevo" element={<BoxerFormPage />} />
          <Route path="/boxeadores" element={<RosterStub />} />
          <Route path="/" element={<HomeStub />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("BoxerFormPage create redesign", () => {
  beforeEach(() => {
    localStorage.clear();
    useManagerStore.getState().clear();
    authState.user = { uid: "uid-boxer", email: "a@b.c", displayName: "Mgr" };
    useManagerStore.getState().loadForUid("uid-boxer");
    useManagerStore.getState().setGym({
      name: "Ring Test",
      city: "Santiago",
      country: "Chile",
    });
  });

  it("muestra placeholder, sin estilo, y límite kg al elegir categoría", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByTestId("boxer-portrait-placeholder")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Estilo$/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/hasta 61 kg/);

    await user.selectOptions(screen.getByLabelText(/Categoría/i), "welter");
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/hasta 67 kg/);

    await user.selectOptions(screen.getByLabelText(/Categoría/i), "pesado");
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/sin límite/);
  });

  it("primer=1 fija welter/edad/altura y 4 guardias tutorial", async () => {
    const user = userEvent.setup();
    renderForm("/boxeadores/nuevo?primer=1");

    expect(screen.getByTestId("tutorial-boxer-fixed")).toHaveTextContent(/Welter/);
    expect(screen.getByTestId("tutorial-boxer-fixed")).toHaveTextContent(/20 años/);
    expect(screen.queryByTestId("guard-picker")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Diego Morales");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("home")).toBeInTheDocument();
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.weightClass).toBe("welter");
    expect(boxer.age).toBe(20);
    expect(boxer.heightCm).toBe(175);
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(boxer.learnedStances).toEqual([...TUTORIAL_LEARNED_STANCES]);
    expect(Object.keys(boxer.skills).sort()).toEqual(["cross", "jab"]);
    expect(useManagerStore.getState().tutorial.chosenMoves.sort()).toEqual([
      "cross",
      "jab",
    ]);
  });

  it("exige 2 moves y persiste unlocks (sin picker de guardias)", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Diego Morales");
    await user.type(screen.getByLabelText(/^Apodo$/i), "El Toro");

    await user.click(screen.getByRole("button", { name: /^Crear$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("roster")).toHaveTextContent("Diego Morales");
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(Object.keys(boxer.skills).sort()).toEqual(["cross", "jab"]);
    expect(boxer.style).toBe("estilista");
  });

  it("permite cambiar a hook+uppercut", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Bruno");

    await user.click(screen.getByRole("checkbox", { name: /^Jab$/i }));
    await user.click(screen.getByRole("checkbox", { name: /^Cross/i }));
    await user.click(screen.getByRole("checkbox", { name: /^Hook/i }));
    await user.click(screen.getByRole("checkbox", { name: /^Uppercut$/i }));

    expect(screen.queryByTestId("guard-picker")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Crear$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("roster")).toHaveTextContent("Bruno");
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(Object.keys(boxer.skills).sort()).toEqual(["hook", "uppercut"]);

    const card = toPrepCard(boxer);
    expect(card.learnedGuards).toEqual(boxer.learnedGuards);
    expect(Object.keys(card.skills).sort()).toEqual(["hook", "uppercut"]);
    expect(card.availableStyles).toEqual(["estilista"]);
  });

  it("la edad queda fija en 18 al crear (sin selector)", async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.getByTestId("boxer-age-fixed")).toHaveTextContent(/18 años/);
    expect(screen.queryByLabelText(/^Edad$/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("boxer-reach-readonly")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Alcance$/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("complexion-help")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Novato Fijo");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("roster")).toHaveTextContent("Novato Fijo");
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.age).toBe(18);
    expect(boxer.reachCm).toBe(Math.round(boxer.heightCm * 1.02));
  });

  it("Random rellena nombre y apodo", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: /Nombre aleatorio/i }));
    expect(screen.getByLabelText(/^Nombre$/i)).not.toHaveValue("");
    await user.click(screen.getByRole("button", { name: /Apodo aleatorio/i }));
    expect(screen.getByLabelText(/^Apodo$/i)).not.toHaveValue("");
  });
});
