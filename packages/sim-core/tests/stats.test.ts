import { describe, expect, it } from "vitest";
import {
  deriveSecondaries,
  getStyleSecondaryMods,
  initFighterState,
} from "../src/stats.js";

const BASE_50 = { fuerza: 50, agilidad: 50, vitalidad: 50 } as const;

describe("deriveSecondaries", () => {
  it("base 50/50/50 without style → expected raw secondaries", () => {
    const s = deriveSecondaries(BASE_50, "");

    expect(s.daño).toBeCloseTo(50 * 0.65 + 50 * 0.15); // 40
    expect(s.defensa).toBeCloseTo(50 * 0.5 + 50 * 0.3); // 40
    expect(s.velocidad).toBeCloseTo(50 * 0.8 + 50 * 0.1); // 45
    expect(s.equilibrio).toBeCloseTo(50 * 0.45 + 50 * 0.25 + 50 * 0.2); // 45
    expect(s.resistencia).toBeCloseTo(50 * 0.6 + 50 * 0.15); // 37.5
    expect(s.energia).toBeCloseTo(50 * 0.5 + 50 * 0.25); // 37.5
  });

  it("Fajador with FUE 70 → daño_sec follows styles.json and beats Estilista", () => {
    const base = { fuerza: 70, agilidad: 50, vitalidad: 50 };
    const raw = deriveSecondaries(base, "");
    const fajador = deriveSecondaries(base, "fajador");
    const estilista = deriveSecondaries(base, "estilista");
    const fajMod = getStyleSecondaryMods("fajador").daño ?? 0;
    const estMod = getStyleSecondaryMods("estilista").daño ?? 0;

    expect(fajador.daño).toBeCloseTo(raw.daño * (1 + fajMod));
    expect(estilista.daño).toBeCloseTo(raw.daño * (1 + estMod));
    expect(fajador.daño).toBeGreaterThan(estilista.daño);
  });
});

describe("initFighterState", () => {
  it("snapshot of initial state is reproducible", () => {
    const a = initFighterState(BASE_50, "fajador", "orthodox", "alta", "boxer-a");
    const b = initFighterState(BASE_50, "fajador", "orthodox", "alta", "boxer-a");

    expect(a).toEqual(b);

    const secondaries = deriveSecondaries(BASE_50, "fajador");
    expect(a.hpMax).toBeCloseTo(120 + 50 * 2.6);
    expect(a.hp).toBe(a.hpMax);
    expect(a.energyMax).toBeCloseTo(80 + secondaries.energia * 0.6);
    expect(a.energy).toBe(a.energyMax);
    expect(a.equilibriumMax).toBeCloseTo(60 + secondaries.equilibrio * 0.8);
    expect(a.equilibrium).toBe(a.equilibriumMax);
    expect(a.stance).toBe("orthodox");
    expect(a.guard).toBe("alta");
    expect(a.style).toBe("fajador");
    expect(a.stats).toEqual(secondaries);
  });
});
