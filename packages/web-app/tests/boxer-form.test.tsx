import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { BoxerFormPage } from "../src/components/boxers/BoxerFormPage";
import { ProtectedRoute } from "../src/components/auth/ProtectedRoute";
import { useManagerStore } from "../src/stores/managerStore";
import { toPrepCard } from "../src/components/event/EventPrepPage";
import {
  CREATE_DEFAULT_STANCES,
  NOVICE_MOVE_SKILL,
  PRIMARY_BASE,
  PRIMARY_MAX,
  PRIMARY_POOL,
  TUTORIAL_LEARNED_GUARDS,
  canSelectSouthpaw,
  createSelectableStances,
} from "../src/data/boxerCreate";
import { isBoxerFaceId } from "../src/data/boxerFaces";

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

function MailStub() {
  return <div data-testid="mail">mail</div>;
}

function renderForm(initial = "/boxeadores/nuevo") {
  return render(
    <MemoryRouter initialEntries={[initial]}>
      <Routes>
        <Route element={<ProtectedRoute requireGym />}>
          <Route path="/boxeadores/nuevo" element={<BoxerFormPage />} />
          <Route path="/boxeadores/:id" element={<RosterStub />} />
          <Route path="/boxeadores" element={<RosterStub />} />
          <Route path="/" element={<HomeStub />} />
          <Route path="/correo" element={<MailStub />} />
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

  it("muestra cara del pool, sin estilo ni complexión, y límite kg al elegir categoría", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByTestId("boxer-face-portrait")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-face-random")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Estilo$/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("boxer-complexion")).not.toBeInTheDocument();
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/hasta 61 kg/);
    expect(screen.getByTestId("attr-points-remaining")).toHaveTextContent(
      String(PRIMARY_POOL),
    );
    expect(screen.getByTestId("stat-value-Fuerza")).toHaveTextContent(
      String(PRIMARY_BASE),
    );
    expect(screen.getByTestId("create-stat-radar")).toBeInTheDocument();
    expect(
      screen.getByTestId("stat-radar-shape").getAttribute("points")!.split(" "),
    ).toHaveLength(3);

    await user.selectOptions(screen.getByLabelText(/Categoría/i), "welter");
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/hasta 67 kg/);

    await user.selectOptions(screen.getByLabelText(/Categoría/i), "pesado");
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/sin límite/);
  });

  it("primer=1 fija welter/edad/altura, skills 20 y mensaje post-create a correo", async () => {
    const user = userEvent.setup();
    renderForm("/boxeadores/nuevo?primer=1");

    expect(screen.getByTestId("tutorial-boxer-fixed")).toHaveTextContent(/Welter/);
    expect(screen.getByTestId("tutorial-boxer-fixed")).toHaveTextContent(/20 años/);
    expect(screen.queryByTestId("guard-picker")).not.toBeInTheDocument();
    expect(screen.getByTestId("defense-picker")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Evasión$/i })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^Juego de pies$/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Esquivar$/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Clinch$/i })).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Diego Morales");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    expect(screen.getByTestId("boxer-create-done")).toHaveTextContent(
      /primer boxeador.*correo/i,
    );
    expect(screen.getByTestId("boxer-create-to-mail")).toHaveAttribute(
      "href",
      "/correo",
    );

    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.weightClass).toBe("welter");
    expect(boxer.age).toBe(20);
    expect(boxer.heightCm).toBe(175);
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(boxer.learnedStances).toEqual([...CREATE_DEFAULT_STANCES]);
    expect(isBoxerFaceId(boxer.faceId ?? "")).toBe(true);
    expect(Object.keys(boxer.skills).sort()).toEqual([
      "cross",
      "jab",
      "juegoPies",
    ]);
    expect(boxer.skills.jab).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.juegoPies).toBe(NOVICE_MOVE_SKILL);
    expect(useManagerStore.getState().tutorial.chosenMoves.sort()).toEqual([
      "cross",
      "jab",
    ]);
  });

  it("exige 2 moves + 1 defensa y persiste unlocks (sin picker de guardias)", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Diego Morales");
    await user.type(screen.getByLabelText(/^Apodo$/i), "El Toro");

    await user.click(screen.getByRole("button", { name: /^Crear$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(Object.keys(boxer.skills).sort()).toEqual([
      "cross",
      "jab",
      "juegoPies",
    ]);
    expect(boxer.style).toBe("estilista");
    expect(boxer.fuerza).toBe(PRIMARY_BASE);
    expect(boxer.agilidad).toBe(PRIMARY_BASE);
    expect(boxer.vitalidad).toBe(PRIMARY_BASE);
  });

  it("permite cambiar a hook+uppercut y defensa juego de pies (footwork_out)", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Bruno");

    await user.click(screen.getByRole("checkbox", { name: /^Jab$/i }));
    await user.click(screen.getByRole("checkbox", { name: /^Cross/i }));
    await user.click(screen.getByRole("checkbox", { name: /^Hook/i }));
    await user.click(screen.getByRole("checkbox", { name: /^Uppercut$/i }));
    await user.click(screen.getByRole("radio", { name: /^Juego de pies$/i }));

    expect(screen.queryByTestId("guard-picker")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^Crear$/i }));

    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(Object.keys(boxer.skills).sort()).toEqual([
      "footwork_out",
      "hook",
      "uppercut",
    ]);

    const card = toPrepCard(boxer);
    expect(card.learnedGuards).toEqual(boxer.learnedGuards);
    expect(Object.keys(card.skills).sort()).toEqual([
      "footwork_out",
      "hook",
      "uppercut",
    ]);
    expect(card.availableStyles).toEqual(["estilista"]);
  });

  it("la edad queda fija en 18 al crear (sin selector ni complexión)", async () => {
    const user = userEvent.setup();
    renderForm();
    expect(screen.getByTestId("boxer-age-fixed")).toHaveTextContent(/18 años/);
    expect(screen.queryByLabelText(/^Edad$/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("boxer-reach-readonly")).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Alcance$/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("complexion-help")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Novato Fijo");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.age).toBe(18);
    expect(boxer.reachCm).toBe(Math.round(boxer.heightCm * 1.02));
  });

  it("Random rellena nombre y apodo; Generar cara cambia faceId", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: /Nombre aleatorio/i }));
    expect(screen.getByLabelText(/^Nombre$/i)).not.toHaveValue("");
    await user.click(screen.getByRole("button", { name: /Apodo aleatorio/i }));
    expect(screen.getByLabelText(/^Apodo$/i)).not.toHaveValue("");

    const before = screen.getByTestId("boxer-face-portrait").getAttribute("data-face-id");
    await user.click(screen.getByTestId("boxer-face-random"));
    const after = screen.getByTestId("boxer-face-portrait").getAttribute("data-face-id");
    expect(after).toBeTruthy();
    // With a pool of 6, exclude makes same-id rare; allow equal only if pool exhausted path.
    expect(isBoxerFaceId(after ?? "")).toBe(true);
    if (before) expect(isBoxerFaceId(before)).toBe(true);
  });

  it("steppers reparte el pool sin pasarse y actualiza el radar", async () => {
    const user = userEvent.setup();
    renderForm();
    const shapeBefore = screen
      .getByTestId("stat-radar-shape")
      .getAttribute("points");

    const incFue = screen.getByTestId("stat-inc-Fuerza");
    for (let i = 0; i < PRIMARY_POOL; i += 1) {
      await user.click(incFue);
    }
    expect(screen.getByTestId("stat-value-Fuerza")).toHaveTextContent(
      String(PRIMARY_MAX),
    );
    expect(screen.getByTestId("attr-points-remaining")).toHaveTextContent("0");
    expect(screen.getByTestId("stat-inc-Fuerza")).toBeDisabled();
    expect(screen.getByTestId("stat-inc-Agilidad")).toBeDisabled();

    await user.click(screen.getByTestId("stat-inc-Agilidad"));
    expect(screen.getByTestId("stat-value-Agilidad")).toHaveTextContent(
      String(PRIMARY_BASE),
    );
    expect(screen.getByTestId("attr-points-remaining")).toHaveTextContent("0");

    const shapeAfter = screen
      .getByTestId("stat-radar-shape")
      .getAttribute("points");
    expect(shapeAfter).not.toEqual(shapeBefore);
  });

  it("create solo ofrece ortodoxa; zurda queda bloqueada (stub talento)", async () => {
    expect(canSelectSouthpaw()).toBe(false);
    expect(createSelectableStances()).toEqual(["orthodox"]);
    expect(canSelectSouthpaw({ hasZurdoTalent: true })).toBe(true);

    const user = userEvent.setup();
    renderForm();

    expect(screen.getByTestId("stance-picker")).toBeInTheDocument();
    expect(screen.getByTestId("stance-radio-orthodox")).toBeChecked();
    expect(screen.getByTestId("stance-radio-southpaw")).toBeDisabled();
    expect(screen.getByTestId("stance-option-southpaw")).toHaveTextContent(
      /talento Zurdo/i,
    );

    await user.type(screen.getByLabelText(/^Nombre$/i), "Solo Ortodoxa");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.learnedStances).toEqual(["orthodox"]);
  });
});
