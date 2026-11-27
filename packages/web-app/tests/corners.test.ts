import { describe, expect, it } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import {
  CORNER_PALETTE,
  FIGHTER_CORNER,
  UI_BACKGROUND,
} from "../src/config/corners";
import {
  contrastRatio,
  eventCorner,
  eventSide,
  paletteFor,
} from "../src/utils/corners";

function ev(
  type: string,
  target: string,
  data: Record<string, unknown> = {},
): GameEvent {
  return { type, tick: 1, target, data, highlight: "none", category: "combat" };
}

describe("color por esquina", () => {
  it("el boxeador A pelea de azul y el B de rojo", () => {
    expect(FIGHTER_CORNER).toEqual({ a: "blue", b: "red" });
  });

  it("un golpe pertenece al atacante, no a quien lo recibe", () => {
    const aGolpea = ev("punch_landed", "fighter2", { attackerId: "fighter1" });
    const bGolpea = ev("punch_landed", "fighter1", { attackerId: "fighter2" });
    expect(eventCorner(aGolpea)).toBe("blue");
    expect(eventCorner(bGolpea)).toBe("red");
  });

  it("sin attackerId el atacante es el rival del objetivo", () => {
    expect(eventCorner(ev("punch_missed", "fighter2"))).toBe("blue");
    expect(eventCorner(ev("punch_blocked", "fighter1"))).toBe("red");
  });

  it("combos y contragolpes siguen al atacante", () => {
    expect(
      eventCorner(ev("combo", "fighter1", { attackerId: "fighter1" })),
    ).toBe("blue");
    expect(
      eventCorner(ev("COUNTER_HIT", "fighter1", { attackerId: "fighter2" })),
    ).toBe("red");
  });

  it("caídas, levantadas y cortes siguen al boxeador afectado", () => {
    expect(eventCorner(ev("KNOCKDOWN", "fighter2"))).toBe("red");
    expect(eventCorner(ev("getup", "fighter1"))).toBe("blue");
    expect(eventCorner(ev("CUT", "fighter2"))).toBe("red");
  });

  it("inicio de round, descanso y resultado son neutrales", () => {
    for (const type of ["round_start", "round_end", "match_end"]) {
      expect(eventCorner(ev(type, "match"))).toBe("neutral");
    }
    expect(eventCorner(ev("KO", "fighter2"))).toBe("neutral");
    expect(eventCorner(ev("TKO", "fighter1"))).toBe("neutral");
    expect(eventCorner(null)).toBe("neutral");
    expect(eventSide(ev("info", "match"))).toBeNull();
  });

  it("respeta ids de boxeador personalizados", () => {
    const ids = { a: "boxer-7", b: "boxer-9" };
    const e = ev("punch_landed", "boxer-9", { attackerId: "boxer-7" });
    expect(eventCorner(e, ids)).toBe("blue");
    expect(eventCorner(e)).toBe("neutral");
  });

  it("azul y rojo se leen sobre el fondo oscuro (WCAG AA ≥ 4.5)", () => {
    for (const corner of ["blue", "red", "neutral"] as const) {
      expect(
        contrastRatio(paletteFor(corner).text, UI_BACKGROUND),
      ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("los colores de las esquinas son distinguibles entre sí", () => {
    expect(CORNER_PALETTE.blue.text).not.toBe(CORNER_PALETTE.red.text);
    expect(CORNER_PALETTE.blue.solid).not.toBe(CORNER_PALETTE.red.solid);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 0);
  });
});
