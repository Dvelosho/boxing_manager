import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, afterEach } from "vitest";
import { getStyleActionMods } from "@boxing-manager/sim-core";
import { starterCombos } from "@boxing-manager/sim-core/combos";
import { deriveSecondaries } from "@boxing-manager/sim-core/stats";
import { createFighterProfile } from "@boxing-manager/sim-core/unlocks";
import { BoxerProfilePage } from "../src/components/boxers/BoxerProfilePage";
import { toPrepCard } from "../src/components/event/EventPrepPage";
import {
  availableStylesFor,
  hasBoxingStyle,
  NO_BOXER_STYLE,
  resolveStoredStyle,
  styleDisplayLabel,
} from "../src/data/boxerCreate";
import { radarStats } from "../src/data/boxerStats";
import { withTrainingDefaults } from "../src/data/boxerTraining";
import { boutFighter, defaultPlans } from "../src/data/fightSetup";
import { useManagerStore } from "../src/stores/managerStore";
import type { ManagerBoxer } from "../src/data/types";

const START = "2026-03-02";

function baseBoxer(over: Partial<ManagerBoxer> = {}): ManagerBoxer {
  return withTrainingDefaults(
    {
      id: "b1",
      name: "Novato",
      nickname: "",
      weightClass: "ligero",
      fuerza: 50,
      agilidad: 50,
      vitalidad: 50,
      style: NO_BOXER_STYLE,
      learnedGuards: ["alta"],
      skills: { jab: 20, cross: 20 },
      wins: 0,
      losses: 0,
      draws: 0,
      isRival: false,
      createdAt: `${START}T00:00:00.000Z`,
      age: 18,
      ...over,
    },
    START,
  );
}

describe("boxeador sin estilo", () => {
  afterEach(() => {
    localStorage.clear();
    useManagerStore.getState().clear();
  });

  it("labels y helpers tratan vacío como sin estilo", () => {
    expect(styleDisplayLabel("")).toBe("Sin estilo definido");
    expect(styleDisplayLabel("   ")).toBe("Sin estilo definido");
    expect(styleDisplayLabel(undefined)).toBe("Sin estilo definido");
    expect(styleDisplayLabel("fajador")).toBe("Fajador");
    expect(hasBoxingStyle("")).toBe(false);
    expect(hasBoxingStyle("estilista")).toBe(true);
    expect(availableStylesFor("")).toEqual([]);
    expect(availableStylesFor("movil")).toEqual(["movil"]);
  });

  it("resolveStoredStyle conserva vacío y solo rellena campo ausente", () => {
    expect(resolveStoredStyle("")).toBe("");
    expect(resolveStoredStyle("fajador")).toBe("fajador");
    expect(resolveStoredStyle(undefined)).toBe("estilista");
  });

  it("addBoxer sin style → estilo vacío; con style lo conserva", () => {
    useManagerStore.getState().loadForUid("uid-sin-estilo");
    useManagerStore.setState({ gameDate: START });
    useManagerStore.getState().setGym({
      name: "Gym Test",
      city: "Santiago",
      country: "Chile",
    });

    const nuevo = useManagerStore.getState().addBoxer({
      name: "Sin Estilo",
      nickname: "",
      weightClass: "ligero",
      fuerza: 40,
      agilidad: 40,
      vitalidad: 40,
      style: "",
      learnedGuards: ["alta"],
      skills: { jab: 20 },
    });
    expect(nuevo.style).toBe("");

    const conEstilo = useManagerStore.getState().addBoxer({
      name: "Con Estilo",
      nickname: "",
      weightClass: "ligero",
      fuerza: 40,
      agilidad: 40,
      vitalidad: 40,
      style: "fajador",
      learnedGuards: ["alta"],
      skills: { jab: 20 },
    });
    expect(conEstilo.style).toBe("fajador");
  });

  it("withTrainingDefaults no convierte style vacío en estilista", () => {
    const kept = withTrainingDefaults(
      {
        id: "legacy-empty",
        name: "Vacío",
        nickname: "",
        weightClass: "ligero",
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        style: "",
        learnedGuards: ["alta"],
        skills: { jab: 20 },
        wins: 0,
        losses: 0,
        draws: 0,
        isRival: false,
        createdAt: `${START}T00:00:00.000Z`,
      },
      START,
    );
    expect(kept.style).toBe("");

    const missing = withTrainingDefaults(
      {
        id: "legacy-missing",
        name: "Viejo",
        nickname: "",
        weightClass: "ligero",
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        // style omitted → legacy default
        learnedGuards: ["alta"],
        skills: { jab: 20 },
        wins: 0,
        losses: 0,
        draws: 0,
        isRival: false,
        createdAt: `${START}T00:00:00.000Z`,
      } as unknown as Parameters<typeof withTrainingDefaults>[0],
      START,
    );
    expect(missing.style).toBe("estilista");
  });

  it("radar y pelea usan estilo vacío sin mods de estilo", () => {
    const boxer = baseBoxer({ style: "" });
    const radar = radarStats(boxer);
    const raw = deriveSecondaries(
      { fuerza: 50, agilidad: 50, vitalidad: 50 },
      "",
    );
    for (const axis of radar) {
      expect(axis.value).toBeCloseTo(raw[axis.key]);
      expect(axis.formula).not.toMatch(/estilista|fajador/i);
    }

    const plans = defaultPlans(boxer, 3);
    expect(plans).toHaveLength(3);
    const fighter = boutFighter(boxer, plans);
    expect(fighter.style).toBe("");

    const card = toPrepCard(boxer);
    expect(card.style).toBe("");
    expect(card.availableStyles).toEqual([]);
  });

  it("createFighterProfile y action mods: vacío = sin modificadores", () => {
    const profile = createFighterProfile({ style: "", skills: { jab: 20 } });
    expect(profile.style).toBe("");
    expect(profile.availableStyles).toEqual([]);
    expect(getStyleActionMods("", "jab")).toEqual({});
    expect(getStyleActionMods("", "hook")).toEqual({});
  });

  it("starterCombos sin estilo solo concede combos comunes", () => {
    const skills = { jab: 40, cross: 40, hook: 40, liver_shot: 40 };
    const none = starterCombos(skills, 80, "");
    const faj = starterCombos(skills, 80, "fajador");
    expect(none).not.toContain("fajador_higado_gancho");
    expect(faj).toContain("fajador_higado_gancho");
  });

  it("perfil muestra Sin estilo definido", () => {
    useManagerStore.getState().loadForUid("uid-profile-sin-estilo");
    useManagerStore.setState({ gameDate: START });
    useManagerStore.getState().setGym({
      name: "Gym Norte",
      city: "Santiago",
      country: "Chile",
    });
    const boxer = useManagerStore.getState().addBoxer({
      name: "Leo Sin Estilo",
      nickname: "",
      weightClass: "ligero",
      fuerza: 50,
      agilidad: 50,
      vitalidad: 50,
      style: "",
      learnedGuards: ["alta"],
      skills: { jab: 20 },
    });
    render(
      <MemoryRouter initialEntries={[`/boxeadores/${boxer.id}/perfil`]}>
        <Routes>
          <Route path="/boxeadores/:id/perfil" element={<BoxerProfilePage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("profile-style")).toHaveTextContent(
      "Sin estilo definido",
    );
  });
});
