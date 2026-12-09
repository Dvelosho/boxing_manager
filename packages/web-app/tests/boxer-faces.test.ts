import { describe, expect, it } from "vitest";
import {
  defaultFaceSpec,
  faceForId,
  faceFromLegacyId,
  faceKey,
  facesEqual,
  normalizeFaceSpec,
  randomFace,
  resolveBoxerFace,
} from "../src/data/boxerFaces";
import { withTrainingDefaults } from "../src/data/boxerTraining";
import type { LegacyBoxer } from "../src/data/types";

function legacyStub(over: Partial<LegacyBoxer> = {}): LegacyBoxer {
  return {
    id: "boxer-legacy-1",
    name: "Sin Cara",
    nickname: "",
    weightClass: "ligero",
    fuerza: 40,
    agilidad: 40,
    vitalidad: 40,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 20 },
    wins: 0,
    losses: 0,
    draws: 0,
    isRival: false,
    createdAt: "2026-01-01T00:00:00.000Z",
    ...over,
  };
}

describe("boxerFaces parts + legacy", () => {
  it("faceForId es estable por id", () => {
    expect(faceKey(faceForId("boxer-a"))).toBe(faceKey(faceForId("boxer-a")));
    expect(faceKey(faceForId("boxer-a"))).not.toBe(faceKey(faceForId("boxer-b")));
  });

  it("legacy faceId se mapea a spec de partes", () => {
    const fromPool = faceFromLegacyId("cara-03");
    expect(fromPool.hair).toBe("afro");
    expect(fromPool.skin).toBe("piel-bronce");
    expect(resolveBoxerFace({ faceId: "cara-03" })).toEqual(fromPool);
  });

  it("resolve prioriza face guardada sobre faceId", () => {
    const custom = normalizeFaceSpec({
      ...defaultFaceSpec(),
      beard: "barba-corta",
      scar: "cicatriz-mejilla",
    });
    expect(
      resolveBoxerFace({
        id: "x",
        face: custom,
        faceId: "cara-01",
      }),
    ).toEqual(custom);
  });

  it("randomFace cambia algo cuando hay exclude", () => {
    const base = defaultFaceSpec();
    let different = false;
    for (let i = 0; i < 20; i++) {
      if (!facesEqual(randomFace(base), base)) {
        different = true;
        break;
      }
    }
    expect(different).toBe(true);
  });

  it("saves sin cara cargan con face derivada estable", () => {
    const normalized = withTrainingDefaults(legacyStub({ id: "old-no-face" }), "2026-06-01");
    expect(normalized.face).toEqual(faceForId("old-no-face"));
    const again = withTrainingDefaults(legacyStub({ id: "old-no-face" }), "2026-06-01");
    expect(again.face).toEqual(normalized.face);
  });

  it("saves con faceId legacy rellenan face al normalizar", () => {
    const normalized = withTrainingDefaults(
      legacyStub({ id: "old-with-id", faceId: "cara-05" }),
      "2026-06-01",
    );
    expect(normalized.faceId).toBe("cara-05");
    expect(normalized.face).toEqual(faceFromLegacyId("cara-05"));
  });
});
