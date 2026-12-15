import { describe, expect, it } from "vitest";
import { createRng } from "../src/rng.js";
import {
  applyScoutFindBonus,
  generateReport,
  listScouts,
  missionId,
  potentialOf,
  scoutFindScore,
  scoutingFindBonus,
  type Prospect,
} from "../src/scouting.js";

const DATE = "2026-06-01";

function bareProspect(overrides: Partial<Prospect> = {}): Prospect {
  return {
    id: "p1",
    name: "Test",
    nickname: "T",
    age: 18,
    weightClass: "ligero",
    fuerza: 40,
    agilidad: 40,
    vitalidad: 40,
    style: "estilista",
    learnedGuards: ["alta"],
    skills: { jab: 30, cross: 28 },
    combosSkill: 5,
    learnedCombos: [],
    heightCm: 170,
    reachCm: 170,
    weightKg: 61,
    complexion: "atletico",
    popularity: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    quality: "normal",
    skillLevel: "basicas",
    scoutId: "barrio",
    ...overrides,
  };
}

describe("scoutingFindBonus", () => {
  it("documenta fórmula y cubre todos los ojeadores", () => {
    expect(scoutingFindBonus.formula.score).toMatch(/level/i);
    expect(scoutingFindBonus.maxStatBonus).toBeLessThanOrEqual(12);
    expect(scoutingFindBonus.maxSkillBonus).toBeLessThanOrEqual(10);
    for (const s of listScouts()) {
      expect(scoutingFindBonus.scouts[s.id]).toBeDefined();
    }
  });

  it("escala el score con nivel y talento", () => {
    const barrio = scoutFindScore("barrio");
    const regional = scoutFindScore("regional");
    const nacional = scoutFindScore("nacional");
    const internacional = scoutFindScore("internacional");
    expect(barrio).toBeLessThan(regional);
    expect(regional).toBeLessThan(nacional);
    expect(nacional).toBeLessThan(internacional);
    expect(barrio).toBeGreaterThanOrEqual(0);
    expect(internacional).toBeLessThanOrEqual(1);
  });

  it("sube stats y skills acotados", () => {
    const rng = createRng(42);
    const base = bareProspect();
    const { prospect, statBonus, skillBonus, score } = applyScoutFindBonus(
      "internacional",
      base,
      rng,
    );
    expect(score).toBeGreaterThan(0.7);
    expect(statBonus).toBeGreaterThan(0);
    expect(skillBonus).toBeGreaterThan(0);
    expect(statBonus).toBeLessThanOrEqual(scoutingFindBonus.maxStatBonus);
    expect(prospect.fuerza).toBe(base.fuerza + statBonus);
    expect(prospect.skills.jab).toBe((base.skills.jab ?? 0) + skillBonus);
    expect(prospect.fuerza).toBeLessThanOrEqual(100);
  });

  it("un ojeador mejor deja prospectos con stats no peores en promedio", () => {
    const samples = 40;
    let sumBarrio = 0;
    let sumIntl = 0;
    for (let i = 0; i < samples; i++) {
      const barrio = generateReport({
        seedKey: "bonus-test",
        missionId: missionId("gym", i),
        scoutId: "barrio",
        weightClass: null,
        date: DATE,
        gymPopularity: 100,
      });
      const intl = generateReport({
        seedKey: "bonus-test",
        missionId: missionId("gym", i + 1000),
        scoutId: "internacional",
        weightClass: null,
        date: DATE,
        gymPopularity: 100,
      });
      sumBarrio += barrio.prospect.fuerza + barrio.prospect.agilidad + barrio.prospect.vitalidad;
      sumIntl += intl.prospect.fuerza + intl.prospect.agilidad + intl.prospect.vitalidad;
    }
    expect(sumIntl / samples).toBeGreaterThan(sumBarrio / samples);
  });

  it("el potencial queda definido y solo puede subir un escalón", () => {
    const rng = createRng(7);
    const bumped = applyScoutFindBonus(
      "internacional",
      bareProspect({ age: 34, potential: "bajo" }),
      rng,
    );
    expect(["bajo", "medio", "alto"]).toContain(potentialOf(bumped.prospect));
    expect(POTENTIAL_RANK(potentialOf(bumped.prospect))).toBeLessThanOrEqual(
      POTENTIAL_RANK("medio"),
    );
  });
});

function POTENTIAL_RANK(p: string): number {
  return p === "bajo" ? 0 : p === "medio" ? 1 : 2;
}
