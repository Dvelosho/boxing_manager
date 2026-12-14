import { describe, expect, it } from "vitest";
import { damageTakenBySide, faceDamageLevel } from "../src/data/faceDamage";

describe("faceDamageLevel", () => {
  it("el perdedor siempre tiene marcas", () => {
    expect(faceDamageLevel({}, { isLoser: true })).toBe(0.35);
    expect(faceDamageLevel(undefined, { isLoser: true })).toBe(0.35);
  });

  it("el ganador queda limpio", () => {
    expect(faceDamageLevel({ jab: 90 }, { isLoser: false })).toBe(0);
  });

  it("sube la intensidad con más daño", () => {
    expect(faceDamageLevel({ jab: 35 }, { isLoser: true })).toBe(0.35);
    expect(faceDamageLevel({ jab: 60 }, { isLoser: true })).toBe(0.55);
    expect(faceDamageLevel({ jab: 90 }, { isLoser: true })).toBe(0.75);
    expect(faceDamageLevel({ jab: 120 }, { isLoser: true })).toBe(1);
  });
});

describe("damageTakenBySide", () => {
  it("marca al perdedor y limpia al ganador", () => {
    const levels = damageTakenBySide({
      outcome: "win",
      damageByMove: {
        player: { jab: 40 },
        rival: { cross: 70 },
      },
    });
    expect(levels.player).toBe(0);
    expect(levels.rival).toBeGreaterThanOrEqual(0.35);
  });
});
