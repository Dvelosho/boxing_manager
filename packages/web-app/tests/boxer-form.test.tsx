import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { BoxerFormPage } from "../src/components/boxers/BoxerFormPage";
import { ProtectedRoute } from "../src/components/auth/ProtectedRoute";
import { useRoster } from "../src/hooks/useRoster";
import { useManagerStore } from "../src/stores/managerStore";
import { toPrepCard } from "../src/components/event/EventPrepPage";
import {
  CREATE_DEFAULT_STANCES,
  CREATE_MOVES,
  NOVICE_MOVE_SKILL,
  PRIMARY_BASE,
  PRIMARY_MAX,
  PRIMARY_POOL,
  TUTORIAL_LEARNED_GUARDS,
  canSelectSouthpaw,
  createSelectableStances,
  defaultCreateSkills,
} from "../src/data/boxerCreate";
import { normalizeFaceSpec } from "../src/data/boxerFaces";
import { radarStats } from "../src/data/boxerStats";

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
  const roster = useRoster();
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

const EXPECTED_STARTER_SKILLS = Object.keys(defaultCreateSkills()).sort();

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

  it("muestra editor de cara por partes, sin estilo ni complexión, y límite kg al elegir categoría", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByTestId("boxer-face-editor")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-face-portrait")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-face-random")).toHaveTextContent(/Aleatorio/i);
    expect(screen.getByTestId("face-part-skin")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-hair")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-eyes")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-brows")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-nose")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-mouth")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-beard")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-scar")).toBeInTheDocument();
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
    expect(screen.getByTestId("create-derived-readout")).toBeInTheDocument();
    expect(
      within(screen.getByTestId("create-stat-radar"))
        .getByTestId("stat-radar-shape")
        .getAttribute("points")!
        .split(" "),
    ).toHaveLength(3);
    expect(screen.queryByTestId("move-picker")).not.toBeInTheDocument();
    expect(screen.queryByTestId("defense-picker")).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText(/Categoría/i), "welter");
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/hasta 67 kg/);

    await user.selectOptions(screen.getByLabelText(/Categoría/i), "pesado");
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/sin límite/);
  });

  it("primer=1 fija welter/edad/altura, skills fijos 20 y mensaje post-create a correo", async () => {
    const user = userEvent.setup();
    renderForm("/boxeadores/nuevo?primer=1");

    expect(screen.getByTestId("tutorial-boxer-create-tip")).toBeInTheDocument();
    await user.click(screen.getByTestId("tutorial-boxer-create-popup-ok"));
    expect(screen.getByTestId("tutorial-boxer-fixed")).toHaveTextContent(/Welter/);
    expect(screen.getByTestId("tutorial-boxer-fixed")).toHaveTextContent(/20 años/);
    expect(screen.queryByTestId("guard-picker")).not.toBeInTheDocument();
    expect(screen.queryByTestId("move-picker")).not.toBeInTheDocument();
    expect(screen.queryByTestId("defense-picker")).not.toBeInTheDocument();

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
    expect(screen.getByTestId("boxer-create-to-profile")).toBeInTheDocument();

    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.weightClass).toBe("welter");
    expect(boxer.age).toBe(20);
    expect(boxer.heightCm).toBe(175);
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(boxer.learnedStances).toEqual([...CREATE_DEFAULT_STANCES]);
    expect(boxer.face).toBeTruthy();
    expect(normalizeFaceSpec(boxer.face)).toEqual(boxer.face);
    expect(Object.keys(boxer.skills).sort()).toEqual(EXPECTED_STARTER_SKILLS);
    expect(boxer.skills.jab).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.cross).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.hook).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.uppercut).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.esquiva).toBe(NOVICE_MOVE_SKILL);
    expect(useManagerStore.getState().tutorial.chosenMoves.sort()).toEqual(
      CREATE_MOVES.map((m) => m.id).sort(),
    );
  });

  it("persiste 4 golpes + esquiva en 20 sin pickers", async () => {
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
    expect(Object.keys(boxer.skills).sort()).toEqual(EXPECTED_STARTER_SKILLS);
    expect(boxer.style).toBe("");
    expect(boxer.fuerza).toBe(PRIMARY_BASE);
    expect(boxer.agilidad).toBe(PRIMARY_BASE);
    expect(boxer.vitalidad).toBe(PRIMARY_BASE);

    const card = toPrepCard(boxer);
    expect(card.learnedGuards).toEqual(boxer.learnedGuards);
    expect(Object.keys(card.skills).sort()).toEqual(EXPECTED_STARTER_SKILLS);
    expect(card.style).toBe("");
    expect(card.availableStyles).toEqual([]);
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

  it("Random rellena nombre y apodo; Aleatorio / partes cambian la cara", async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole("button", { name: /Nombre aleatorio/i }));
    expect(screen.getByLabelText(/^Nombre$/i)).not.toHaveValue("");
    await user.click(screen.getByRole("button", { name: /Apodo aleatorio/i }));
    expect(screen.getByLabelText(/^Apodo$/i)).not.toHaveValue("");

    const before = screen.getByTestId("boxer-face-portrait").getAttribute("data-face-id");
    await user.click(screen.getByTestId("boxer-face-random"));
    const afterRandom = screen.getByTestId("boxer-face-portrait").getAttribute("data-face-id");
    expect(afterRandom).toBeTruthy();
    expect(before).toBeTruthy();

    const scarOption =
      afterRandom?.includes("cicatriz-frente")
        ? "face-option-scar-cicatriz-mejilla"
        : "face-option-scar-cicatriz-frente";
    const expectedScar = scarOption.includes("mejilla")
      ? "cicatriz-mejilla"
      : "cicatriz-frente";
    await user.click(screen.getByTestId(scarOption));
    const afterPart = screen.getByTestId("boxer-face-portrait").getAttribute("data-face-id");
    expect(afterPart).toContain(expectedScar);
    expect(afterPart).not.toBe(afterRandom);
  });

  it("steppers reparte el pool sin pasarse y actualiza radar + derivados", async () => {
    const user = userEvent.setup();
    renderForm();
    const shapeBefore = within(screen.getByTestId("create-stat-radar"))
      .getByTestId("stat-radar-shape")
      .getAttribute("points");
    const derivedBefore = screen.getByTestId("create-derived-readout").textContent;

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

    const shapeAfter = within(screen.getByTestId("create-stat-radar"))
      .getByTestId("stat-radar-shape")
      .getAttribute("points");
    expect(shapeAfter).not.toEqual(shapeBefore);

    const derivedAfter = screen.getByTestId("create-derived-readout").textContent;
    expect(derivedAfter).not.toEqual(derivedBefore);
    const expected = radarStats({
      fuerza: PRIMARY_MAX,
      agilidad: PRIMARY_BASE,
      vitalidad: PRIMARY_BASE,
      style: "",
    });
    for (const s of expected) {
      expect(screen.getByTestId("create-derived-readout")).toHaveTextContent(
        String(Math.round(s.value)),
      );
    }
  });

  it("create no muestra postura; guarda ortodoxa por defecto (stub zurdo intacto)", async () => {
    expect(canSelectSouthpaw()).toBe(false);
    expect(createSelectableStances()).toEqual(["orthodox"]);
    expect(canSelectSouthpaw({ hasZurdoTalent: true })).toBe(true);

    const user = userEvent.setup();
    renderForm();

    expect(screen.queryByTestId("stance-picker")).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Solo Ortodoxa");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.learnedStances).toEqual(["orthodox"]);
  });
});
