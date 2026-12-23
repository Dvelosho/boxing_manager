import { describe, expect, it } from "vitest";
import { distanceLabel, distanceRangeLabel } from "../src/data/distanceLabels";

describe("etiquetas de distancia", () => {
  it("nombra el rango de cada movimiento", () => {
    expect(distanceRangeLabel(["mid", "long"])).toBe("Media · Lejos");
    expect(distanceRangeLabel(["close", "mid"])).toBe("Cerca · Media");
    expect(distanceRangeLabel(["close"])).toBe("Cerca");
    expect(distanceRangeLabel(["close", "mid", "long"])).toBe("Todas");
    expect(distanceRangeLabel([])).toBe("Todas");
    expect(distanceLabel("close")).toBe("Cerca");
    expect(distanceLabel("long")).toBe("Lejos");
    expect(distanceLabel(undefined)).toBe("Media");
  });
});
