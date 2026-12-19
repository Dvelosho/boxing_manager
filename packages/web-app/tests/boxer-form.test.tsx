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
  TUTORIAL_PRIMARY_BASE,
  TUTORIAL_PRIMARY_MAX,
  TUTORIAL_PRIMARY_POOL,
  TUTORIAL_CREATE_STAT_RULES,
  DEFAULT_CREATE_STAT_RULES,
  clampCreateStat,
  createStatRules,
  validateCreateStats,
  canSelectSouthpaw,
  createSelectableStances,
  defaultCreateSkills,
  tutorialCreateSkills,
} from "../src/data/boxerCreate";
import { FACE_TEMPLATES, normalizeFaceSpec } from "../src/data/boxerFaces";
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
          <Route
            path="/boxeadores/:id/perfil"
            element={<div data-testid="profile-stub">perfil</div>}
          />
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
    useManagerStore.setState({
      onboarding: { demoFightDone: true, logoDone: true },
    });
    window.localStorage.setItem("bm.introSeen.uid-boxer", "1");
  });

  it("muestra editor de cara con plantillas, sin estilo ni complexión, y categoría welter fija", async () => {
    const user = userEvent.setup();
    renderForm();

    expect(screen.getByTestId("boxer-face-editor")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-face-portrait")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-face-random")).toHaveTextContent(/Aleatorio/i);
    expect(
      within(screen.getByTestId("face-template-grid")).getAllByRole("button"),
    ).toHaveLength(FACE_TEMPLATES.length);
    expect(screen.getByTestId("face-templates-toggle")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(screen.getByTestId("face-part-skin")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-hair")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-hairColor")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-eyes")).toBeInTheDocument();
    expect(screen.getByTestId("face-part-accessory")).toBeInTheDocument();
    expect(screen.queryByTestId("face-part-nose")).not.toBeInTheDocument();
    expect(screen.queryByTestId("face-part-skin-panel")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("face-part-skin-toggle"));
    expect(screen.getByTestId("face-part-skin-panel")).toBeInTheDocument();
    expect(screen.queryByTestId("face-templates-panel")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Estilo$/i)).not.toBeInTheDocument();
    expect(screen.queryByTestId("boxer-complexion")).not.toBeInTheDocument();
    expect(screen.getByTestId("boxer-fixed-class")).toHaveTextContent(/Welter/);
    expect(screen.getByTestId("weight-range")).toHaveTextContent(/hasta 67 kg/);
    expect(screen.queryByLabelText(/Categoría/i)).not.toBeInTheDocument();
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
    const boxer = useManagerStore.getState().roster()[0]!;
    const toProfile = screen.getByTestId("boxer-create-to-profile");
    expect(toProfile).toHaveTextContent("Ver boxeador");
    expect(toProfile).toHaveAttribute("href", `/boxeadores/${boxer.id}/perfil`);

    expect(boxer.weightClass).toBe("welter");
    expect(boxer.age).toBe(20);
    expect(boxer.heightCm).toBe(175);
    expect(boxer.learnedGuards).toEqual([...TUTORIAL_LEARNED_GUARDS]);
    expect(boxer.learnedStances).toEqual([...CREATE_DEFAULT_STANCES]);
    expect(boxer.face).toBeTruthy();
    expect(normalizeFaceSpec(boxer.face)).toEqual(boxer.face);
    expect(Object.keys(boxer.skills).sort()).toEqual(
      Object.keys(tutorialCreateSkills()).sort(),
    );
    expect(boxer.skills.jab).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.cross).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.hook).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.uppercut).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.esquiva).toBe(NOVICE_MOVE_SKILL);
    expect(boxer.skills.footwork_out).toBeUndefined();
    expect(useManagerStore.getState().tutorial.chosenMoves.sort()).toEqual(
      CREATE_MOVES.map((m) => m.id).sort(),
    );

    await user.click(toProfile);
    expect(screen.getByTestId("profile-stub")).toBeInTheDocument();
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

    await user.click(screen.getByTestId("face-template-t-leyenda"));
    expect(screen.getByTestId("face-template-t-leyenda")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const afterTemplate = screen
      .getByTestId("boxer-face-portrait")
      .getAttribute("data-face-id");
    expect(afterTemplate).toContain("barba-completa");

    await user.click(screen.getByTestId("face-part-accessory-toggle"));
    await user.click(screen.getByTestId("face-option-accessory-cinta"));
    await user.click(screen.getByTestId("face-part-eyes-toggle"));
    await user.click(screen.getByTestId("face-option-eyes-ojos-verde"));
    const afterPart = screen.getByTestId("boxer-face-portrait").getAttribute("data-face-id");
    expect(afterPart).toContain("cinta");
    expect(afterPart).toContain("ojos-verde");
    expect(afterPart).toContain("barba-completa");
    expect(screen.getByTestId("face-templates-toggle")).toHaveTextContent(
      /Leyenda/i,
    );

    await user.click(screen.getByTestId("face-templates-toggle"));
    await user.click(screen.getByTestId("face-template-filter-joven"));
    expect(screen.queryByTestId("face-template-t-leyenda")).not.toBeInTheDocument();
    expect(screen.getByTestId("face-template-t-novato")).toBeInTheDocument();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Cara Nueva");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const saved = useManagerStore.getState().roster()[0]!.face!;
    expect(saved.template).toBe("t-leyenda");
    expect(saved.accessory).toBe("cinta");
    expect(saved.eyes).toBe("ojos-verde");
  });

  it("primer=1 parte en 15 por estadística con 60 puntos y tope por stat", async () => {
    const user = userEvent.setup();
    renderForm("/boxeadores/nuevo?primer=1");
    await user.click(screen.getByTestId("tutorial-boxer-create-popup-ok"));

    for (const label of ["Fuerza", "Agilidad", "Vitalidad"]) {
      expect(screen.getByTestId(`stat-value-${label}`)).toHaveTextContent(
        String(TUTORIAL_PRIMARY_BASE),
      );
    }
    expect(screen.getByTestId("attr-points-remaining")).toHaveTextContent(
      String(TUTORIAL_PRIMARY_POOL),
    );
    expect(screen.getByTestId("stat-dec-Fuerza")).toBeDisabled();

    const incFue = screen.getByTestId("stat-inc-Fuerza");
    for (let i = 0; i < TUTORIAL_PRIMARY_POOL; i += 1) {
      await user.click(incFue);
    }
    expect(screen.getByTestId("stat-value-Fuerza")).toHaveTextContent(
      String(TUTORIAL_PRIMARY_MAX),
    );
    expect(incFue).toBeDisabled();
    const leftover =
      TUTORIAL_PRIMARY_POOL - (TUTORIAL_PRIMARY_MAX - TUTORIAL_PRIMARY_BASE);
    expect(screen.getByTestId("attr-points-remaining")).toHaveTextContent(
      String(leftover),
    );

    const incAgi = screen.getByTestId("stat-inc-Agilidad");
    for (let i = 0; i < leftover + 3; i += 1) {
      await user.click(incAgi);
    }
    expect(screen.getByTestId("stat-value-Agilidad")).toHaveTextContent(
      String(TUTORIAL_PRIMARY_BASE + leftover),
    );
    expect(screen.getByTestId("attr-points-remaining")).toHaveTextContent("0");
    expect(screen.getByTestId("stat-inc-Vitalidad")).toBeDisabled();

    await user.type(screen.getByLabelText(/^Nombre$/i), "Primer Novato");
    await user.click(screen.getByRole("button", { name: /^Crear$/i }));
    await waitFor(() => {
      expect(screen.getByTestId("boxer-create-done")).toBeInTheDocument();
    });
    const boxer = useManagerStore.getState().roster()[0]!;
    expect(boxer.fuerza).toBe(TUTORIAL_PRIMARY_MAX);
    expect(boxer.agilidad).toBe(TUTORIAL_PRIMARY_BASE + leftover);
    expect(boxer.vitalidad).toBe(TUTORIAL_PRIMARY_BASE);
    expect(boxer.fuerza + boxer.agilidad + boxer.vitalidad).toBe(
      TUTORIAL_PRIMARY_BASE * 3 + TUTORIAL_PRIMARY_POOL,
    );
  });

  it("reglas de stats: tutorial 15+60, resto mantiene base/pool actuales", () => {
    expect(TUTORIAL_PRIMARY_BASE).toBe(15);
    expect(TUTORIAL_PRIMARY_POOL).toBe(60);
    expect(createStatRules(true)).toEqual(TUTORIAL_CREATE_STAT_RULES);
    expect(createStatRules(false)).toEqual({
      base: PRIMARY_BASE,
      pool: PRIMARY_POOL,
      max: PRIMARY_MAX,
    });
    const t = TUTORIAL_CREATE_STAT_RULES;
    expect(clampCreateStat(200, [t.base, t.base], t)).toBe(t.max);
    expect(clampCreateStat(0, [t.base, t.base], t)).toBe(t.base);
    expect(clampCreateStat(60, [t.base + 30, t.base + 25], t)).toBe(t.base + 5);
    expect(
      validateCreateStats({ fuerza: 15, agilidad: 15, vitalidad: 15 }, t),
    ).toBeNull();
    expect(
      validateCreateStats({ fuerza: 35, agilidad: 35, vitalidad: 35 }, t),
    ).toBeNull();
    expect(
      validateCreateStats({ fuerza: 14, agilidad: 15, vitalidad: 15 }, t),
    ).toMatch(/parte en 15/);
    expect(
      validateCreateStats({ fuerza: t.max + 1, agilidad: 15, vitalidad: 15 }, t),
    ).toMatch(/pasar de/);
    expect(
      validateCreateStats({ fuerza: 45, agilidad: 45, vitalidad: 16 }, t),
    ).toMatch(/pool de 60/);
    const d = DEFAULT_CREATE_STAT_RULES;
    expect(
      validateCreateStats({ fuerza: 15, agilidad: 15, vitalidad: 15 }, d),
    ).toMatch(/parte en 35/);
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
