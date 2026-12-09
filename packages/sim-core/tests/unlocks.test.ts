import { describe, expect, it } from "vitest";
import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "../src/unlocks.js";

describe("isActionUnlocked", () => {
  it("boxeador sin jab en skills → status notLearned", () => {
    const fighter = createFighterProfile({ skills: {} });
    const result = isActionUnlocked("jab", fighter, DEFAULT_SKILL_CONFIG);
    expect(result.status).toBe("notLearned");
    expect(result.unlocked).toBe(false);
    expect(result.reason).toBe("Golpe no aprendido");
  });

  it("boxeador con jab 10 en skills → status learned", () => {
    const fighter = createFighterProfile({ skills: { jab: 10 } });
    const result = isActionUnlocked("jab", fighter, DEFAULT_SKILL_CONFIG);
    expect(result.status).toBe("learned");
    expect(result.unlocked).toBe(true);
    expect(result.currentSkill).toBe(10);
    expect(result.reason).toBeNull();
  });

  it("sin cross no desbloquea overhand aunque tenga FUE 60", () => {
    const fighter = createFighterProfile({
      baseStats: { fuerza: 60, agilidad: 50, vitalidad: 50 },
      skills: {},
    });
    const result = isActionUnlocked("overhand", fighter, DEFAULT_SKILL_CONFIG);
    expect(result.status).toBe("locked");
    expect(result.unlocked).toBe(false);
    expect(result.reason).toMatch(/cross/i);
  });

  it("cross 100 + FUE 60 desbloquea overhand pero aún debe aprenderlo", () => {
    const fighter = createFighterProfile({
      baseStats: { fuerza: 60, agilidad: 50, vitalidad: 50 },
      skills: { cross: 100 },
    });
    const result = isActionUnlocked("overhand", fighter, DEFAULT_SKILL_CONFIG);
    expect(result.status).toBe("notLearned");
    expect(result.unlocked).toBe(false);
    expect(result.reason).toBe("Golpe no aprendido");
  });

  it("overhand aprendido → learned", () => {
    const fighter = createFighterProfile({
      baseStats: { fuerza: 60, agilidad: 50, vitalidad: 50 },
      skills: { cross: 100, overhand: 25 },
    });
    const result = isActionUnlocked("overhand", fighter, DEFAULT_SKILL_CONFIG);
    expect(result.status).toBe("learned");
    expect(result.unlocked).toBe(true);
    expect(result.currentSkill).toBe(25);
  });

  it("cross 99 no alcanza umbral del árbol (≥100)", () => {
    const fighter = createFighterProfile({
      baseStats: { fuerza: 60, agilidad: 50, vitalidad: 50 },
      skills: { cross: 99 },
    });
    const result = isActionUnlocked("overhand", fighter, DEFAULT_SKILL_CONFIG);
    expect(result.status).toBe("locked");
  });
});

describe("createFighterProfile", () => {
  it("inicializa learnedStances en ortodoxa y learnedGuards con el catálogo", () => {
    const fighter = createFighterProfile();
    expect(fighter.learnedStances).toEqual(["orthodox"]);
    expect(fighter.learnedGuards).toEqual(
      expect.arrayContaining(["alta", "media", "baja", "flexible"]),
    );
    expect(fighter.style).toBe("");
    expect(fighter.availableStyles).toEqual([]);
  });

  it("acepta estilo vacío explícito sin inventar estilista", () => {
    const fighter = createFighterProfile({ style: "", skills: { jab: 20 } });
    expect(fighter.style).toBe("");
    expect(fighter.availableStyles).toEqual([]);
  });

  it("con estilo concreto sigue listando availableStyles por defecto", () => {
    const fighter = createFighterProfile({ style: "fajador" });
    expect(fighter.style).toBe("fajador");
    expect(fighter.availableStyles).toEqual(["fajador"]);
  });

  it("permite varios estilos disponibles y uno activo", () => {
    const fighter = createFighterProfile({
      style: "fajador",
      availableStyles: ["estilista", "fajador"],
    });
    expect(fighter.style).toBe("fajador");
    expect(fighter.availableStyles).toEqual(["estilista", "fajador"]);
  });
});
