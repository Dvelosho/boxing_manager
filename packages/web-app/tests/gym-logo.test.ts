import { describe, expect, it } from "vitest";
import {
  LOGO_PALETTES,
  LOGO_SILHOUETTES,
  LOGO_TRANSFORM,
  applyPalette,
  emptyGymLogo,
  layerPositionStyle,
  normalizeGymLogo,
  normalizeGymLogoLayer,
  silhouettesForLayer,
} from "../src/data/gymLogo";

describe("gymLogo data", () => {
  it("expande formas, emblemas, patrones y acentos de boxeo", () => {
    const layer1 = silhouettesForLayer(1).filter((s) => s.id !== "none");
    const layer2 = silhouettesForLayer(2).filter((s) => s.id !== "none");
    const layer3 = silhouettesForLayer(3).filter((s) => s.id !== "none");
    expect(layer1.length).toBeGreaterThanOrEqual(23);
    expect(layer2.length).toBe(18);
    expect(layer3.length).toBe(18);
    expect(silhouettesForLayer(2)).toHaveLength(19);
    expect(silhouettesForLayer(3)).toHaveLength(19);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "diamond")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "laurel")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "checkers")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "headgear")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "half-circle")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "triangle")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "chessboard")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "lines-h")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "lines-v")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "squircle")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "flame")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "trophy")).toBe(true);
    expect(LOGO_SILHOUETTES.some((s) => s.id === "mouthguard")).toBe(true);
  });

  it("incluye paletas de color reutilizables", () => {
    expect(LOGO_PALETTES.length).toBeGreaterThanOrEqual(6);
    const next = applyPalette(emptyGymLogo(), "rojo-ring");
    expect(next.layers[0]!.color).toBe("#8b1a1a");
    expect(next.layers[1]!.color).toBe("#f0d0a0");
    expect(next.layers[2]!.color).toBe("#ffffff");
    expect(next.layers[0]!.sourceId).toBe("shield");
  });

  it("normalizeGymLogo rellena offset/rotación ausentes (saves antiguos)", () => {
    const legacy = {
      layers: [
        { sourceId: "shield", imageUrl: null, scale: 1.1, color: "#c4a35a" },
        { sourceId: "star", imageUrl: null, scale: 0.8, color: "#eee" },
        { sourceId: "gloves", imageUrl: null, scale: 1, color: "#fff" },
      ],
    };
    const normalized = normalizeGymLogo(legacy);
    for (const layer of normalized.layers) {
      expect(layer.offsetX).toBe(0);
      expect(layer.offsetY).toBe(0);
      expect(layer.rotation).toBe(0);
    }
    expect(normalized.layers[0]!.scale).toBe(1.1);
    expect(normalized.layers[0]!.sourceId).toBe("shield");
    expect(normalized.layers[1]!.sourceId).toBe("star");
  });

  it("normalizeGymLogo preserva transformaciones nuevas y clampa", () => {
    const layer = normalizeGymLogoLayer({
      sourceId: "fist",
      imageUrl: null,
      scale: 9,
      color: "#abc",
      offsetX: 99,
      offsetY: -99,
      rotation: 400,
    });
    expect(layer.scale).toBe(LOGO_TRANSFORM.scaleMax);
    expect(layer.offsetX).toBe(LOGO_TRANSFORM.offsetMax);
    expect(layer.offsetY).toBe(LOGO_TRANSFORM.offsetMin);
    expect(layer.rotation).toBe(LOGO_TRANSFORM.rotationMax);
  });

  it("emptyGymLogo solo trae la base (sin guantes) y transform en cero", () => {
    const empty = emptyGymLogo();
    expect(empty.layers[0]!.sourceId).toBe("shield");
    expect(empty.layers[1]!.sourceId).toBe("none");
    expect(empty.layers[2]!.sourceId).toBe("none");
    expect(empty.layers[1]!.offsetX).toBe(0);
    expect(empty.layers[1]!.rotation).toBe(0);
  });

  it("layerPositionStyle centra en 50% sin offset", () => {
    const style = layerPositionStyle({
      sourceId: "star",
      imageUrl: null,
      scale: 1,
      color: "#fff",
    });
    expect(style.left).toBe("50%");
    expect(style.top).toBe("50%");
    expect(style.transform).toContain("rotate(0deg)");
    expect(style.transform).toContain("scale(1)");
  });

  it("input inválido cae a emptyGymLogo", () => {
    expect(normalizeGymLogo(null).layers[0]!.sourceId).toBe("shield");
    expect(normalizeGymLogo({ layers: [] }).layers[0]!.sourceId).toBe("shield");
  });
});
