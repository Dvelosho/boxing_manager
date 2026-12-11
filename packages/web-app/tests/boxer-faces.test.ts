import { describe, expect, it } from "vitest";
import {
  FACE_ACCESSORIES,
  FACE_AGES,
  FACE_BEARDS,
  FACE_BROWS,
  FACE_EYE_COLORS,
  FACE_HAIR,
  FACE_HAIR_COLORS,
  FACE_MOUTHS,
  FACE_NOSES,
  FACE_SCARS,
  FACE_SHAPES,
  FACE_SKINS,
  FACE_TEMPLATES,
  faceFromTemplate,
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

  it("ofrece entre 20 y 30 plantillas variadas con partes válidas", () => {
    expect(FACE_TEMPLATES.length).toBeGreaterThanOrEqual(20);
    expect(FACE_TEMPLATES.length).toBeLessThanOrEqual(30);
    expect(new Set(FACE_TEMPLATES.map((t) => t.id)).size).toBe(FACE_TEMPLATES.length);
    const pools = {
      skin: FACE_SKINS,
      hair: FACE_HAIR,
      hairColor: FACE_HAIR_COLORS,
      eyes: FACE_EYE_COLORS,
      brows: FACE_BROWS,
      nose: FACE_NOSES,
      mouth: FACE_MOUTHS,
      beard: FACE_BEARDS,
      scar: FACE_SCARS,
      shape: FACE_SHAPES,
      age: FACE_AGES,
      accessory: FACE_ACCESSORIES,
    } as const;
    for (const t of FACE_TEMPLATES) {
      for (const [key, pool] of Object.entries(pools)) {
        const id = t.spec[key as keyof typeof pools];
        expect(pool.some((p) => p.id === id), `${t.id}.${key}=${id}`).toBe(true);
      }
    }
    const distinct = (key: keyof typeof pools) =>
      new Set(FACE_TEMPLATES.map((t) => t.spec[key])).size;
    expect(distinct("age")).toBe(3);
    expect(distinct("skin")).toBeGreaterThanOrEqual(6);
    expect(distinct("hair")).toBeGreaterThanOrEqual(8);
    expect(distinct("beard")).toBeGreaterThanOrEqual(5);
    expect(distinct("shape")).toBe(FACE_SHAPES.length);
    expect(new Set(FACE_TEMPLATES.map((t) => faceKey(faceFromTemplate(t.id)))).size).toBe(
      FACE_TEMPLATES.length,
    );
  });

  it("faceFromTemplate guarda la plantilla y normalize la conserva", () => {
    const spec = faceFromTemplate("t-tanque");
    expect(spec.template).toBe("t-tanque");
    expect(normalizeFaceSpec(spec)).toEqual(spec);
    expect(normalizeFaceSpec({ ...spec, template: "no-existe" }).template).toBeUndefined();
  });

  it("migra caras guardadas antes de las plantillas (sin forma/edad/accesorio)", () => {
    const oldSaved = {
      skin: "piel-morena",
      hair: "afro",
      hairColor: "pelo-negro",
      eyes: "ojos-oscuro",
      brows: "cejas-gruesas",
      nose: "nariz-ancha",
      mouth: "boca-sonrisa",
      beard: "barba-corta",
      scar: "cicatriz-ceja",
    };
    const migrated = resolveBoxerFace({ id: "old", face: oldSaved });
    expect(migrated).toEqual({
      ...oldSaved,
      shape: "ovalada",
      age: "joven",
      accessory: "ninguno",
    });
    const normalized = withTrainingDefaults(
      legacyStub({ id: "old-parts", face: oldSaved as never }),
      "2026-06-01",
    );
    expect(normalized.face).toEqual(migrated);
  });

  it("faceForId mantiene las partes previas a las plantillas (pools originales)", () => {
    for (const id of ["rival-1", "rival-2", "boxer-xyz", "a"]) {
      const f = faceForId(id);
      expect(FACE_SKINS.slice(0, 6).some((p) => p.id === f.skin)).toBe(true);
      expect(FACE_HAIR.slice(0, 6).some((p) => p.id === f.hair)).toBe(true);
      expect(FACE_NOSES.slice(0, 3).some((p) => p.id === f.nose)).toBe(true);
      expect(f.template).toBeUndefined();
    }
  });

  it("randomFace parte de una plantilla", () => {
    let seq = 0;
    const values = [0.99, 0.9, 0.9, 0.9, 0.9];
    const face = randomFace(undefined, () => values[seq++ % values.length]!);
    expect(face.template).toBe(FACE_TEMPLATES[FACE_TEMPLATES.length - 1]!.id);
    for (let i = 0; i < 10; i++) {
      expect(randomFace().template).toBeTruthy();
    }
  });
});
