import { describe, expect, it } from "vitest";
import {
  actionLines,
  hitStopMsFor,
  impactIntensity,
  polygonBurst,
  SHAKE_DECAY_MS,
  shakeFromImpact,
  smearForPunch,
  spawnImpactParticles,
} from "../src/render/comicFx";

describe("comicFx — intensidad y tiempos", () => {
  it("el daño alto sube la intensidad y el contragolpe la empuja más", () => {
    const soft = impactIntensity({ damage: 4, counter: false, cueShake: 0 });
    const hard = impactIntensity({ damage: 30, counter: false, cueShake: 0 });
    const counter = impactIntensity({ damage: 30, counter: true, cueShake: 0.35 });
    expect(hard).toBeGreaterThan(soft);
    expect(counter).toBeGreaterThan(hard);
    expect(counter).toBeLessThanOrEqual(1.35);
  });

  it("sin daño válido la intensidad sigue siendo legible", () => {
    expect(impactIntensity({ damage: undefined, counter: false, cueShake: 0 })).toBeGreaterThan(0.3);
  });

  it("hit-stop se apaga con reduced motion y crece con la intensidad", () => {
    expect(hitStopMsFor(1, true)).toBe(0);
    expect(hitStopMsFor(0.5, false)).toBeGreaterThan(0);
    expect(hitStopMsFor(1.2, false)).toBeGreaterThan(hitStopMsFor(0.4, false));
  });

  it("el shake visual cubre golpes normales aunque cue.shake sea 0", () => {
    expect(shakeFromImpact(0.8, 0)).toBeGreaterThan(0.3);
    expect(shakeFromImpact(0.5, 1)).toBe(1);
  });

  it("el decaimiento del temblor está entre 100 y 200 ms", () => {
    expect(SHAKE_DECAY_MS).toBeGreaterThanOrEqual(100);
    expect(SHAKE_DECAY_MS).toBeLessThanOrEqual(200);
  });
});

describe("comicFx — formas", () => {
  it("el destello poligonal tiene más vértices / radio con más intensidad", () => {
    const soft = polygonBurst(0.4);
    const hard = polygonBurst(1.2);
    expect(hard.points.length).toBeGreaterThanOrEqual(soft.points.length);
    expect(hard.radius).toBeGreaterThan(soft.radius);
  });

  it("las líneas de acción apuntan en abanico y hay más con intensidad alta", () => {
    const soft = actionLines(0.4, 1);
    const hard = actionLines(1.2, -1);
    expect(hard.length).toBeGreaterThan(soft.length);
    expect(hard[0]!.width).toBeGreaterThan(0);
  });

  it("solo las familias de golpe generan estela", () => {
    expect(smearForPunch("jab", 1)?.length).toBeGreaterThan(0);
    expect(smearForPunch("idle", 1)).toBeNull();
  });

  it("spawnImpactParticles crea un polígono y puntos satélite", () => {
    const parts = spawnImpactParticles(100, 80, 1, true, 1, 3);
    expect(parts.some((p) => p.kind === "poly" && (p.points?.length ?? 0) >= 6)).toBe(true);
    expect(parts.filter((p) => p.kind === "dot").length).toBeGreaterThanOrEqual(2);
  });
});
