/**
 * Cartoon face by parts (SVG paths + tint colors).
 * Persists as `BoxerFaceSpec` on the boxer; legacy `faceId` (cara-01…06) still resolves.
 */

import { createRng } from "@boxing-manager/sim-core";
import { fightSeed } from "@boxing-manager/sim-core/bout";

export type FacePartOption = {
  id: string;
  label: string;
  /** SVG path(s) in viewBox 0 0 100 100; empty = none. */
  paths?: string[];
  /** Optional stroke-only path (mouths, brows). */
  strokes?: { d: string; width?: number; linecap?: "round" | "butt" }[];
};

export type BoxerFaceSpec = {
  skin: string;
  hair: string;
  hairColor: string;
  eyes: string;
  brows: string;
  nose: string;
  mouth: string;
  beard: string;
  scar: string;
};

export type FaceColorOption = { id: string; label: string; hex: string };

/** Skin tones reused from the original fixed face pool. */
export const FACE_SKINS: FaceColorOption[] = [
  { id: "piel-clara", label: "Clara", hex: "#e8b989" },
  { id: "piel-rubia", label: "Clara cálida", hex: "#f0c9a0" },
  { id: "piel-media", label: "Media", hex: "#e0ac69" },
  { id: "piel-oliva", label: "Oliva", hex: "#d4a574" },
  { id: "piel-bronce", label: "Bronce", hex: "#c68642" },
  { id: "piel-morena", label: "Morena", hex: "#8d5524" },
];

/** Hair colors from the original pool (+ one gray). */
export const FACE_HAIR_COLORS: FaceColorOption[] = [
  { id: "pelo-negro", label: "Negro", hex: "#0d0a08" },
  { id: "pelo-oscuro", label: "Oscuro", hex: "#2a1a12" },
  { id: "pelo-castano", label: "Castaño", hex: "#5c3a21" },
  { id: "pelo-medio", label: "Medio", hex: "#3b2a1a" },
  { id: "pelo-rubio", label: "Rubio", hex: "#c9a227" },
  { id: "pelo-gris", label: "Gris", hex: "#7a7a7a" },
];

export const FACE_EYE_COLORS: FaceColorOption[] = [
  { id: "ojos-cafe", label: "Café", hex: "#2c1810" },
  { id: "ojos-oscuro", label: "Oscuro", hex: "#1a120c" },
  { id: "ojos-avellana", label: "Avellana", hex: "#4a3728" },
  { id: "ojos-azul", label: "Azul", hex: "#3d5a80" },
];

/** Hair styles: paths taken from the previous cara-01…06 pool. */
export const FACE_HAIR: FacePartOption[] = [
  {
    id: "corto-oscuro",
    label: "Corto",
    paths: [
      "M22 38 C24 18 40 10 50 10 C60 10 76 18 78 38 L72 34 C62 22 38 22 28 34 Z",
    ],
  },
  {
    id: "rubio-peinado",
    label: "Peinado",
    paths: [
      "M20 40 C22 16 38 8 50 8 C62 8 78 16 80 40 L74 36 C64 20 36 20 26 36 Z",
    ],
  },
  {
    id: "afro",
    label: "Afro",
    paths: [
      "M18 42 C16 18 32 6 50 6 C68 6 84 18 82 42 C78 28 64 20 50 20 C36 20 22 28 18 42 Z",
    ],
  },
  {
    id: "rapado",
    label: "Rapado",
    paths: [
      "M28 34 C32 22 42 16 50 16 C58 16 68 22 72 34 L68 32 C60 24 40 24 32 32 Z",
    ],
  },
  {
    id: "ondulado",
    label: "Ondulado",
    paths: [
      "M18 36 C20 14 36 6 50 6 C64 6 80 14 82 36 L78 40 C70 24 30 24 22 40 Z",
    ],
  },
  {
    id: "moreno-corto",
    label: "Moreno corto",
    paths: [
      "M24 36 C26 18 40 12 50 12 C60 12 74 18 76 36 L70 34 C62 24 38 24 30 34 Z",
    ],
  },
];

export const FACE_BROWS: FacePartOption[] = [
  {
    id: "cejas-rectas",
    label: "Rectas",
    strokes: [
      { d: "M32 44 L46 43", width: 2.2, linecap: "round" },
      { d: "M54 43 L68 44", width: 2.2, linecap: "round" },
    ],
  },
  {
    id: "cejas-arqueadas",
    label: "Arqueadas",
    strokes: [
      { d: "M32 45 Q39 40 46 44", width: 2.2, linecap: "round" },
      { d: "M54 44 Q61 40 68 45", width: 2.2, linecap: "round" },
    ],
  },
  {
    id: "cejas-gruesas",
    label: "Gruesas",
    strokes: [
      { d: "M31 45 L47 43", width: 3.2, linecap: "round" },
      { d: "M53 43 L69 45", width: 3.2, linecap: "round" },
    ],
  },
  {
    id: "cejas-finas",
    label: "Finas",
    strokes: [
      { d: "M33 44 L45 43.5", width: 1.4, linecap: "round" },
      { d: "M55 43.5 L67 44", width: 1.4, linecap: "round" },
    ],
  },
];

export const FACE_NOSES: FacePartOption[] = [
  {
    id: "nariz-corta",
    label: "Corta",
    strokes: [{ d: "M50 54 L48 62 M50 54 L52 62", width: 1.6, linecap: "round" }],
  },
  {
    id: "nariz-recta",
    label: "Recta",
    strokes: [{ d: "M50 52 L50 63 M47 63 L53 63", width: 1.6, linecap: "round" }],
  },
  {
    id: "nariz-ancha",
    label: "Ancha",
    strokes: [{ d: "M50 53 L46 63 M50 53 L54 63 M46 63 L54 63", width: 1.6, linecap: "round" }],
  },
];

export const FACE_MOUTHS: FacePartOption[] = [
  {
    id: "boca-sonrisa",
    label: "Sonrisa",
    strokes: [{ d: "M42 66 Q50 72 58 66", width: 2, linecap: "round" }],
  },
  {
    id: "boca-seria",
    label: "Seria",
    strokes: [{ d: "M42 68 L58 68", width: 2, linecap: "round" }],
  },
  {
    id: "boca-leve",
    label: "Leve",
    strokes: [{ d: "M43 67 Q50 70 57 67", width: 1.8, linecap: "round" }],
  },
  {
    id: "boca-firme",
    label: "Firme",
    strokes: [{ d: "M44 69 Q50 66 56 69", width: 2, linecap: "round" }],
  },
];

export const FACE_BEARDS: FacePartOption[] = [
  { id: "barba-ninguna", label: "Ninguna", paths: [] },
  {
    id: "barba-sombra",
    label: "Sombra",
    paths: ["M34 62 C36 76 64 76 66 62 C58 70 42 70 34 62 Z"],
  },
  {
    id: "barba-corta",
    label: "Corta",
    paths: ["M32 60 C34 80 66 80 68 60 C60 74 40 74 32 60 Z"],
  },
  {
    id: "barba-bigote",
    label: "Bigote",
    paths: ["M40 64 C44 68 56 68 60 64 C54 67 46 67 40 64 Z"],
  },
  {
    id: "barba-perilla",
    label: "Perilla",
    paths: ["M46 70 C48 78 52 78 54 70 C52 74 48 74 46 70 Z"],
  },
];

export const FACE_SCARS: FacePartOption[] = [
  { id: "cicatriz-ninguna", label: "Ninguna", strokes: [] },
  {
    id: "cicatriz-ceja",
    label: "Ceja",
    strokes: [{ d: "M36 40 L42 46", width: 1.4, linecap: "round" }],
  },
  {
    id: "cicatriz-mejilla",
    label: "Mejilla",
    strokes: [{ d: "M62 58 L70 66", width: 1.4, linecap: "round" }],
  },
  {
    id: "cicatriz-frente",
    label: "Frente",
    strokes: [{ d: "M44 34 L56 36", width: 1.4, linecap: "round" }],
  },
];

/** Legacy whole-face pool (create Lote 1); maps to part specs. */
export const BOXER_FACES = [
  {
    id: "cara-01",
    label: "Corto oscuro",
    skin: "#e8b989",
    hair: "#2a1a12",
    eyes: "#2c1810",
    hairPath:
      "M22 38 C24 18 40 10 50 10 C60 10 76 18 78 38 L72 34 C62 22 38 22 28 34 Z",
  },
  {
    id: "cara-02",
    label: "Rubio peinado",
    skin: "#f0c9a0",
    hair: "#c9a227",
    eyes: "#3d5a80",
    hairPath:
      "M20 40 C22 16 38 8 50 8 C62 8 78 16 80 40 L74 36 C64 20 36 20 26 36 Z",
  },
  {
    id: "cara-03",
    label: "Afro claro",
    skin: "#c68642",
    hair: "#1a120c",
    eyes: "#1a120c",
    hairPath:
      "M18 42 C16 18 32 6 50 6 C68 6 84 18 82 42 C78 28 64 20 50 20 C36 20 22 28 18 42 Z",
  },
  {
    id: "cara-04",
    label: "Rapado medio",
    skin: "#d4a574",
    hair: "#3b2a1a",
    eyes: "#2c1810",
    hairPath: "M28 34 C32 22 42 16 50 16 C58 16 68 22 72 34 L68 32 C60 24 40 24 32 32 Z",
  },
  {
    id: "cara-05",
    label: "Castaño ondulado",
    skin: "#e0ac69",
    hair: "#5c3a21",
    eyes: "#4a3728",
    hairPath:
      "M18 36 C20 14 36 6 50 6 C64 6 80 14 82 36 L78 40 C70 24 30 24 22 40 Z",
  },
  {
    id: "cara-06",
    label: "Moreno corto",
    skin: "#8d5524",
    hair: "#0d0a08",
    eyes: "#0d0a08",
    hairPath:
      "M24 36 C26 18 40 12 50 12 C60 12 74 18 76 36 L70 34 C62 24 38 24 30 34 Z",
  },
] as const;

export type BoxerFaceId = (typeof BOXER_FACES)[number]["id"];

const LEGACY_TO_SPEC: Record<BoxerFaceId, BoxerFaceSpec> = {
  "cara-01": {
    skin: "piel-clara",
    hair: "corto-oscuro",
    hairColor: "pelo-oscuro",
    eyes: "ojos-cafe",
    brows: "cejas-rectas",
    nose: "nariz-corta",
    mouth: "boca-sonrisa",
    beard: "barba-ninguna",
    scar: "cicatriz-ninguna",
  },
  "cara-02": {
    skin: "piel-rubia",
    hair: "rubio-peinado",
    hairColor: "pelo-rubio",
    eyes: "ojos-azul",
    brows: "cejas-arqueadas",
    nose: "nariz-recta",
    mouth: "boca-leve",
    beard: "barba-ninguna",
    scar: "cicatriz-ninguna",
  },
  "cara-03": {
    skin: "piel-bronce",
    hair: "afro",
    hairColor: "pelo-negro",
    eyes: "ojos-oscuro",
    brows: "cejas-gruesas",
    nose: "nariz-ancha",
    mouth: "boca-sonrisa",
    beard: "barba-ninguna",
    scar: "cicatriz-ninguna",
  },
  "cara-04": {
    skin: "piel-oliva",
    hair: "rapado",
    hairColor: "pelo-medio",
    eyes: "ojos-cafe",
    brows: "cejas-finas",
    nose: "nariz-corta",
    mouth: "boca-seria",
    beard: "barba-sombra",
    scar: "cicatriz-ninguna",
  },
  "cara-05": {
    skin: "piel-media",
    hair: "ondulado",
    hairColor: "pelo-castano",
    eyes: "ojos-avellana",
    brows: "cejas-arqueadas",
    nose: "nariz-recta",
    mouth: "boca-leve",
    beard: "barba-ninguna",
    scar: "cicatriz-ceja",
  },
  "cara-06": {
    skin: "piel-morena",
    hair: "moreno-corto",
    hairColor: "pelo-negro",
    eyes: "ojos-oscuro",
    brows: "cejas-rectas",
    nose: "nariz-ancha",
    mouth: "boca-firme",
    beard: "barba-corta",
    scar: "cicatriz-ninguna",
  },
};

const FACE_PART_KEYS = [
  "skin",
  "hair",
  "hairColor",
  "eyes",
  "brows",
  "nose",
  "mouth",
  "beard",
  "scar",
] as const satisfies readonly (keyof BoxerFaceSpec)[];

export type FacePartKey = (typeof FACE_PART_KEYS)[number];

export const FACE_EDITOR_SECTIONS: {
  key: FacePartKey;
  label: string;
  kind: "color" | "part";
  colors?: FaceColorOption[];
  parts?: FacePartOption[];
}[] = [
  { key: "skin", label: "Piel", kind: "color", colors: FACE_SKINS },
  { key: "hair", label: "Pelo", kind: "part", parts: FACE_HAIR },
  { key: "hairColor", label: "Color de pelo", kind: "color", colors: FACE_HAIR_COLORS },
  { key: "eyes", label: "Ojos", kind: "color", colors: FACE_EYE_COLORS },
  { key: "brows", label: "Cejas", kind: "part", parts: FACE_BROWS },
  { key: "nose", label: "Nariz", kind: "part", parts: FACE_NOSES },
  { key: "mouth", label: "Boca", kind: "part", parts: FACE_MOUTHS },
  { key: "beard", label: "Barba", kind: "part", parts: FACE_BEARDS },
  { key: "scar", label: "Cicatrices", kind: "part", parts: FACE_SCARS },
];

function pickId<T extends { id: string }>(
  pool: readonly T[],
  id: string | null | undefined,
): T {
  return pool.find((p) => p.id === id) ?? pool[0]!;
}

export function defaultFaceSpec(): BoxerFaceSpec {
  return { ...LEGACY_TO_SPEC["cara-01"] };
}

export function isBoxerFaceId(id: string | null | undefined): id is BoxerFaceId {
  return BOXER_FACES.some((f) => f.id === id);
}

export function faceById(id: string | null | undefined) {
  return BOXER_FACES.find((f) => f.id === id) ?? BOXER_FACES[0]!;
}

export function faceKey(spec: BoxerFaceSpec): string {
  return FACE_PART_KEYS.map((k) => spec[k]).join("|");
}

export function facesEqual(a: BoxerFaceSpec, b: BoxerFaceSpec): boolean {
  return faceKey(a) === faceKey(b);
}

export function normalizeFaceSpec(
  input: Partial<BoxerFaceSpec> | null | undefined,
): BoxerFaceSpec {
  const base = defaultFaceSpec();
  if (!input) return base;
  return {
    skin: pickId(FACE_SKINS, input.skin).id,
    hair: pickId(FACE_HAIR, input.hair).id,
    hairColor: pickId(FACE_HAIR_COLORS, input.hairColor).id,
    eyes: pickId(FACE_EYE_COLORS, input.eyes).id,
    brows: pickId(FACE_BROWS, input.brows).id,
    nose: pickId(FACE_NOSES, input.nose).id,
    mouth: pickId(FACE_MOUTHS, input.mouth).id,
    beard: pickId(FACE_BEARDS, input.beard).id,
    scar: pickId(FACE_SCARS, input.scar).id,
  };
}

export function faceFromLegacyId(id: string | null | undefined): BoxerFaceSpec {
  if (isBoxerFaceId(id)) return { ...LEGACY_TO_SPEC[id] };
  return defaultFaceSpec();
}

/** Stable face for boxers saved without appearance (same id → same face). */
export function faceForId(boxerId: string): BoxerFaceSpec {
  const rng = createRng(fightSeed("cara", boxerId || "boxer"));
  const pick = <T extends { id: string }>(pool: readonly T[]) =>
    pool[Math.floor(rng.next() * pool.length)]!.id;
  return normalizeFaceSpec({
    skin: pick(FACE_SKINS),
    hair: pick(FACE_HAIR),
    hairColor: pick(FACE_HAIR_COLORS),
    eyes: pick(FACE_EYE_COLORS),
    brows: pick(FACE_BROWS),
    nose: pick(FACE_NOSES),
    mouth: pick(FACE_MOUTHS),
    beard: pick(FACE_BEARDS),
    scar: pick(FACE_SCARS),
  });
}

/**
 * Resolve the face to render/edit for a boxer:
 * saved `face` → legacy `faceId` pool → stable derivation from id.
 */
export function resolveBoxerFace(input: {
  id?: string | null;
  face?: Partial<BoxerFaceSpec> | null;
  faceId?: string | null;
}): BoxerFaceSpec {
  if (input.face && typeof input.face === "object") {
    return normalizeFaceSpec(input.face);
  }
  if (isBoxerFaceId(input.faceId)) {
    return faceFromLegacyId(input.faceId);
  }
  if (input.id) return faceForId(input.id);
  return defaultFaceSpec();
}

export function randomFace(exclude?: BoxerFaceSpec): BoxerFaceSpec {
  const pick = <T extends { id: string }>(pool: readonly T[]) =>
    pool[Math.floor(Math.random() * pool.length)]!.id;
  let next = normalizeFaceSpec({
    skin: pick(FACE_SKINS),
    hair: pick(FACE_HAIR),
    hairColor: pick(FACE_HAIR_COLORS),
    eyes: pick(FACE_EYE_COLORS),
    brows: pick(FACE_BROWS),
    nose: pick(FACE_NOSES),
    mouth: pick(FACE_MOUTHS),
    beard: pick(FACE_BEARDS),
    scar: pick(FACE_SCARS),
  });
  if (exclude) {
    let guard = 0;
    while (facesEqual(next, exclude) && guard < 12) {
      next = normalizeFaceSpec({
        skin: pick(FACE_SKINS),
        hair: pick(FACE_HAIR),
        hairColor: pick(FACE_HAIR_COLORS),
        eyes: pick(FACE_EYE_COLORS),
        brows: pick(FACE_BROWS),
        nose: pick(FACE_NOSES),
        mouth: pick(FACE_MOUTHS),
        beard: pick(FACE_BEARDS),
        scar: pick(FACE_SCARS),
      });
      guard += 1;
    }
  }
  return next;
}

/** @deprecated Prefer `randomFace`; kept for call sites that still want a pool id. */
export function randomFaceId(exclude?: string): BoxerFaceId {
  const pool = BOXER_FACES.map((f) => f.id);
  if (pool.length === 1) return pool[0]!;
  let pick = pool[Math.floor(Math.random() * pool.length)]!;
  if (exclude !== undefined) {
    let guard = 0;
    while (pick === exclude && guard < 8) {
      pick = pool[Math.floor(Math.random() * pool.length)]!;
      guard += 1;
    }
  }
  return pick;
}

export function resolvedFaceColors(spec: BoxerFaceSpec) {
  const skin = pickId(FACE_SKINS, spec.skin).hex;
  const hair = pickId(FACE_HAIR_COLORS, spec.hairColor).hex;
  const eyes = pickId(FACE_EYE_COLORS, spec.eyes).hex;
  const hairStyle = pickId(FACE_HAIR, spec.hair);
  const brows = pickId(FACE_BROWS, spec.brows);
  const nose = pickId(FACE_NOSES, spec.nose);
  const mouth = pickId(FACE_MOUTHS, spec.mouth);
  const beard = pickId(FACE_BEARDS, spec.beard);
  const scar = pickId(FACE_SCARS, spec.scar);
  return { skin, hair, eyes, hairStyle, brows, nose, mouth, beard, scar };
}
