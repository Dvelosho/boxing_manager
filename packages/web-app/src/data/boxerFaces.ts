/**
 * Cartoon boxer face: predesigned templates + detail tweaks (SVG parts + tints).
 * Persists as `BoxerFaceSpec` on the boxer. Saves from earlier versions (part
 * specs without shape/age/accessory, or legacy `faceId` cara-01…06) still
 * resolve: missing fields fall back to defaults in `normalizeFaceSpec`.
 */

import { createRng } from "@boxing-manager/sim-core";
import { fightSeed } from "@boxing-manager/sim-core/bout";

export type FaceStroke = {
  d: string;
  width?: number;
  linecap?: "round" | "butt";
};

export type FacePartOption = {
  id: string;
  label: string;
  /** Filled SVG paths in viewBox 0 0 100 100; empty = none. */
  paths?: string[];
  /** Filled paths drawn semi-transparent (shaved hair, stubble). */
  faded?: string[];
  /** Stroke-only paths (mouths, brows, hair texture). */
  strokes?: FaceStroke[];
  /** Clip `paths`/`faded` to the head outline (beards that follow the jaw). */
  clipToHead?: boolean;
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
  shape: string;
  age: string;
  accessory: string;
  /** Template the face started from (editor highlight only). */
  template?: string;
};

export type FaceColorOption = { id: string; label: string; hex: string };

export const FACE_SKINS: FaceColorOption[] = [
  { id: "piel-clara", label: "Clara", hex: "#e8b989" },
  { id: "piel-rubia", label: "Clara cálida", hex: "#f0c9a0" },
  { id: "piel-media", label: "Media", hex: "#e0ac69" },
  { id: "piel-oliva", label: "Oliva", hex: "#d4a574" },
  { id: "piel-bronce", label: "Bronce", hex: "#c68642" },
  { id: "piel-morena", label: "Morena", hex: "#8d5524" },
  { id: "piel-muy-clara", label: "Muy clara", hex: "#f6dcc4" },
  { id: "piel-oscura", label: "Oscura", hex: "#5e3a22" },
];

export const FACE_HAIR_COLORS: FaceColorOption[] = [
  { id: "pelo-negro", label: "Negro", hex: "#0d0a08" },
  { id: "pelo-oscuro", label: "Oscuro", hex: "#2a1a12" },
  { id: "pelo-castano", label: "Castaño", hex: "#5c3a21" },
  { id: "pelo-medio", label: "Medio", hex: "#3b2a1a" },
  { id: "pelo-rubio", label: "Rubio", hex: "#c9a227" },
  { id: "pelo-gris", label: "Gris", hex: "#7a7a7a" },
  { id: "pelo-pelirrojo", label: "Pelirrojo", hex: "#a4471f" },
  { id: "pelo-canoso", label: "Canoso", hex: "#d6d2c8" },
];

export const FACE_EYE_COLORS: FaceColorOption[] = [
  { id: "ojos-cafe", label: "Café", hex: "#2c1810" },
  { id: "ojos-oscuro", label: "Oscuro", hex: "#1a120c" },
  { id: "ojos-avellana", label: "Avellana", hex: "#6b4a2b" },
  { id: "ojos-azul", label: "Azul", hex: "#3d6a9e" },
  { id: "ojos-verde", label: "Verde", hex: "#4f7d4a" },
  { id: "ojos-gris", label: "Gris", hex: "#6f7f8a" },
];

/** Head outlines. All share the cranium (top y=16, temples x=27/73) so hair fits every shape. */
export const FACE_SHAPES: FacePartOption[] = [
  {
    id: "ovalada",
    label: "Ovalada",
    paths: [
      "M27 46 C27 26 37 16 50 16 C63 16 73 26 73 46 C73 63 65 77 50 80 C35 77 27 63 27 46 Z",
    ],
  },
  {
    id: "cuadrada",
    label: "Cuadrada",
    paths: [
      "M27 46 C27 26 37 16 50 16 C63 16 73 26 73 46 C73 60 72 70 66 76 C61 80 39 80 34 76 C28 70 27 60 27 46 Z",
    ],
  },
  {
    id: "redonda",
    label: "Redonda",
    paths: [
      "M26 46 C26 26 37 16 50 16 C63 16 74 26 74 46 C75 64 65 79 50 79 C35 79 25 64 26 46 Z",
    ],
  },
  {
    id: "alargada",
    label: "Alargada",
    paths: [
      "M27.5 45 C27.5 25 38 16 50 16 C62 16 72.5 25 72.5 45 C72.5 65 63 80 50 84 C37 80 27.5 65 27.5 45 Z",
    ],
  },
  {
    id: "mandibula",
    label: "Mandíbula ancha",
    paths: [
      "M27 46 C27 26 37 16 50 16 C63 16 73 26 73 46 C74 58 76 68 68 77 C62 82 38 82 32 77 C24 68 26 58 27 46 Z",
    ],
  },
];

/** Age look: expression lines only (stats/age of the boxer are separate). */
export const FACE_AGES: FacePartOption[] = [
  { id: "joven", label: "Joven", strokes: [] },
  {
    id: "adulto",
    label: "Adulto",
    strokes: [
      { d: "M45.5 61 C43.6 62.8 43 64.8 43.4 66.8", width: 0.9 },
      { d: "M54.5 61 C56.4 62.8 57 64.8 56.6 66.8", width: 0.9 },
    ],
  },
  {
    id: "veterano",
    label: "Veterano",
    strokes: [
      { d: "M45.5 60.5 C43.2 62.6 42.4 65 42.9 67.6", width: 1.1 },
      { d: "M54.5 60.5 C56.8 62.6 57.6 65 57.1 67.6", width: 1.1 },
      { d: "M41 36.5 Q50 35 59 36.5", width: 0.9 },
      { d: "M43 39.5 Q50 38.4 57 39.5", width: 0.9 },
      { d: "M36.6 54 Q40 55.6 43.4 54", width: 0.8 },
      { d: "M56.6 54 Q60 55.6 63.4 54", width: 0.8 },
    ],
  },
];

const SHAVED_CAP =
  "M27 42 C26 24 37 15 50 15 C63 15 74 24 73 42 C71 36 70 33 68 31 C60 28 40 28 32 31 C30 33 29 36 27 42 Z";

/** Hair styles. Ids of the original six are kept so old saves keep their look. */
export const FACE_HAIR: FacePartOption[] = [
  {
    id: "corto-oscuro",
    label: "Corto",
    paths: [
      "M25.5 44 C23 24 35 12 50 12 C65 12 77 24 74.5 44 C73 38 72 34 70 31 C62 27 38 27 30 31 C28 34 27 38 25.5 44 Z",
    ],
    strokes: [
      { d: "M36 22 L38 27", width: 0.8 },
      { d: "M46 19 L47 25", width: 0.8 },
      { d: "M56 20 L55 26", width: 0.8 },
    ],
  },
  {
    id: "rubio-peinado",
    label: "Peinado",
    paths: [
      "M24 44 C21 22 34 9 52 9 C68 9 80 20 76 44 C74 36 72 31 68 28 C58 24 46 30 36 26 C32 30 28 36 24 44 Z",
    ],
    strokes: [
      { d: "M36 26 C44 19 56 16 66 20", width: 0.9 },
      { d: "M40 16 C48 12 58 12 66 16", width: 0.8 },
    ],
  },
  {
    id: "afro",
    label: "Afro",
    paths: [
      "M21 50 C11 38 13 16 30 8 C40 2 60 2 70 8 C87 16 89 38 79 50 C76 42 73 35 70 31 C62 27 38 27 30 31 C27 35 24 42 21 50 Z",
    ],
    strokes: [
      { d: "M24 30 q2 -2 4 0", width: 0.8 },
      { d: "M34 14 q2 -2 4 0", width: 0.8 },
      { d: "M58 12 q2 -2 4 0", width: 0.8 },
      { d: "M72 26 q2 -2 4 0", width: 0.8 },
      { d: "M46 8 q2 -2 4 0", width: 0.8 },
    ],
  },
  {
    id: "rapado",
    label: "Rapado",
    faded: [SHAVED_CAP],
  },
  {
    id: "ondulado",
    label: "Ondulado",
    paths: [
      "M22 54 C16 34 26 11 50 11 C74 11 84 34 78 54 C76 48 74 42 72 36 C66 30 60 32 56 28 C52 33 44 30 40 33 C36 30 31 32 28 36 C26 42 24 48 22 54 Z",
    ],
    strokes: [
      { d: "M30 22 C34 18 38 20 42 16", width: 0.8 },
      { d: "M56 16 C60 20 64 18 70 23", width: 0.8 },
    ],
  },
  {
    id: "moreno-corto",
    label: "Texturizado",
    paths: [
      "M26 42 C24 24 36 13 50 13 C64 13 76 24 74 42 C72 36 71 33 69 31 C64 30 60 31 56 29 L50 32 L44 29 C40 31 36 30 31 31 C29 34 28 37 26 42 Z",
    ],
    strokes: [
      { d: "M38 20 L40 25", width: 0.8 },
      { d: "M50 17 L50 23", width: 0.8 },
      { d: "M62 20 L60 25", width: 0.8 },
    ],
  },
  { id: "calvo", label: "Calvo", paths: [] },
  {
    id: "mohicano",
    label: "Cresta",
    faded: [SHAVED_CAP],
    paths: ["M44 31 C41 20 43 8 50 4 C57 8 59 20 56 31 C52 29 48 29 44 31 Z"],
    strokes: [
      { d: "M47 12 L48 24", width: 0.8 },
      { d: "M53 12 L52 24", width: 0.8 },
    ],
  },
  {
    id: "trenzas",
    label: "Trenzas",
    faded: [SHAVED_CAP],
    strokes: [
      { d: "M35 31.5 C34 24 37 18 42 15.5", width: 2.6 },
      { d: "M42.5 29.5 C42.5 22 44.5 17 47.5 15", width: 2.6 },
      { d: "M50 29 L50 14.5", width: 2.6 },
      { d: "M57.5 29.5 C57.5 22 55.5 17 52.5 15", width: 2.6 },
      { d: "M65 31.5 C66 24 63 18 58 15.5", width: 2.6 },
    ],
  },
  {
    id: "entradas",
    label: "Entradas",
    faded: [
      "M40 17 C46 15 54 15 60 17 C58 22 54 24 50 24 C46 24 42 22 40 17 Z",
    ],
    paths: [
      "M26.5 45 C25.5 30 31 20 40 16.5 C38 23 36 28 33 33 C30 36.5 28 40.5 26.5 45 Z",
      "M73.5 45 C74.5 30 69 20 60 16.5 C62 23 64 28 67 33 C70 36.5 72 40.5 73.5 45 Z",
    ],
  },
  {
    id: "flequillo",
    label: "Flequillo",
    paths: [
      "M24 46 C20 24 34 11 50 11 C66 11 80 24 76 46 C74.5 40 73.5 36 72 34 C66 38 60 35 55 38.5 C51 34.5 45 38 40 35.5 C36 38 32 36 28.5 35 C27 38 25.5 42 24 46 Z",
    ],
    strokes: [
      { d: "M40 24 L42 34", width: 0.8 },
      { d: "M52 23 L54 36", width: 0.8 },
      { d: "M63 25 L64 34", width: 0.8 },
    ],
  },
  {
    id: "rizos",
    label: "Rizos cortos",
    paths: [
      "M26 42 C22 36 23 28 28 26 C27 20 33 15.5 38 17 C40 12 46.5 10.5 50 13 C54 10.5 61 12 63 16.5 C68 15 73.5 20 72 26 C77 28.5 78 36 74 42 C72 36 70 33 68 31 C60 28 40 28 32 31 C30 33 28 37 26 42 Z",
    ],
    strokes: [
      { d: "M32 25 q2 -2.4 4 0", width: 0.8 },
      { d: "M42 19 q2 -2.4 4 0", width: 0.8 },
      { d: "M54 19 q2 -2.4 4 0", width: 0.8 },
      { d: "M64 25 q2 -2.4 4 0", width: 0.8 },
    ],
  },
  {
    id: "mono",
    label: "Moño",
    paths: [
      "M26 42 C24 24 36 14 50 14 C64 14 76 24 74 42 C72 36 70 32 66 30 C58 27 42 27 34 30 C30 32 28 36 26 42 Z",
      "M43.5 12.5 C43.5 5.5 56.5 5.5 56.5 12.5 C56.5 17 43.5 17 43.5 12.5 Z",
    ],
    strokes: [
      { d: "M34 26 C40 20 46 18 50 17", width: 0.8 },
      { d: "M66 26 C60 20 54 18 50 17", width: 0.8 },
    ],
  },
];

export const FACE_BROWS: FacePartOption[] = [
  {
    id: "cejas-rectas",
    label: "Rectas",
    strokes: [
      { d: "M34 44.5 L46 43.5", width: 2.4, linecap: "round" },
      { d: "M54 43.5 L66 44.5", width: 2.4, linecap: "round" },
    ],
  },
  {
    id: "cejas-arqueadas",
    label: "Arqueadas",
    strokes: [
      { d: "M34 45.5 Q39.5 41 46 44", width: 2.2, linecap: "round" },
      { d: "M54 44 Q60.5 41 66 45.5", width: 2.2, linecap: "round" },
    ],
  },
  {
    id: "cejas-gruesas",
    label: "Gruesas",
    strokes: [
      { d: "M33.5 45 L46.5 44", width: 3.4, linecap: "round" },
      { d: "M53.5 44 L66.5 45", width: 3.4, linecap: "round" },
    ],
  },
  {
    id: "cejas-finas",
    label: "Finas",
    strokes: [
      { d: "M35 44.5 Q40 43 45.5 44", width: 1.4, linecap: "round" },
      { d: "M54.5 44 Q60 43 65 44.5", width: 1.4, linecap: "round" },
    ],
  },
];

export const FACE_NOSES: FacePartOption[] = [
  {
    id: "nariz-corta",
    label: "Corta",
    strokes: [
      { d: "M52 53 C53 56 54 58.5 53.6 60.6", width: 1.2 },
      { d: "M46.4 60.6 C47.6 62.4 52.4 62.4 53.6 60.6", width: 1.3 },
    ],
  },
  {
    id: "nariz-recta",
    label: "Recta",
    strokes: [
      { d: "M51.8 50 C52.4 54 53.2 57 54 60", width: 1.2 },
      { d: "M46 60.6 C47.6 63 52.4 63 54 60.6", width: 1.3 },
    ],
  },
  {
    id: "nariz-ancha",
    label: "Ancha",
    strokes: [
      { d: "M52 52 C53 55 55 58 55.6 60.4", width: 1.2 },
      { d: "M44.4 60.4 C45.6 63.4 54.4 63.4 55.6 60.4", width: 1.3 },
      { d: "M44.4 60.4 C44 59 44.8 58 45.8 58.2", width: 1.1 },
    ],
  },
  {
    id: "nariz-chata",
    label: "Chata",
    strokes: [
      { d: "M51.5 54 C52.5 56 55 58 56 60.6", width: 1.2 },
      { d: "M44 60.6 C45.5 62.6 54.5 62.6 56 60.6", width: 1.4 },
      { d: "M44 60.6 C43.6 59.4 44.4 58.4 45.6 58.6", width: 1.1 },
      { d: "M47.6 61 L48.4 61.6", width: 1.1 },
      { d: "M51.6 61.6 L52.4 61", width: 1.1 },
    ],
  },
  {
    id: "nariz-torcida",
    label: "Torcida",
    strokes: [
      { d: "M50 49 C52 52 50.5 55 53 58 C54 59 54.4 60 54 60.8", width: 1.2 },
      { d: "M46.2 60.8 C47.6 63 52.6 63 54 60.8", width: 1.3 },
    ],
  },
];

export const FACE_MOUTHS: FacePartOption[] = [
  {
    id: "boca-sonrisa",
    label: "Sonrisa",
    strokes: [{ d: "M43 66.5 Q50 71.5 57 66.5", width: 1.8, linecap: "round" }],
  },
  {
    id: "boca-seria",
    label: "Seria",
    strokes: [{ d: "M44 68 L56 68", width: 1.8, linecap: "round" }],
  },
  {
    id: "boca-leve",
    label: "Leve",
    strokes: [{ d: "M44 67.5 Q50 70 56 67.5", width: 1.7, linecap: "round" }],
  },
  {
    id: "boca-firme",
    label: "Firme",
    strokes: [{ d: "M44 69 Q50 66.5 56 69", width: 1.8, linecap: "round" }],
  },
  {
    id: "boca-mueca",
    label: "Mueca",
    strokes: [{ d: "M44 68.5 Q50 69.5 56.5 65.8", width: 1.8, linecap: "round" }],
  },
];

const MOUTH_HOLE =
  " M41.5 67.8 C44 72 56 72 58.5 67.8 C56 65.6 44 65.6 41.5 67.8 Z";
const MUSTACHE =
  "M40.5 65.6 C44 62.4 48 63 50 64.2 C52 63 56 62.4 59.5 65.6 C60 67.6 57.6 66.8 55.6 66.4 C53 66 51.2 66.4 50 66.8 C48.8 66.4 47 66 44.4 66.4 C42.4 66.8 40 67.6 40.5 65.6 Z";
const GOATEE = "M45 72.6 C46 79.6 54 79.6 55 72.6 C53 74.4 47 74.4 45 72.6 Z";

export const FACE_BEARDS: FacePartOption[] = [
  { id: "barba-ninguna", label: "Ninguna", paths: [] },
  {
    id: "barba-sombra",
    label: "Sombra",
    clipToHead: true,
    faded: [
      "M26 54 C30 60 36 62 42 64 C46 62 54 62 58 64 C64 62 70 60 74 54 L80 96 L20 96 Z",
    ],
  },
  {
    id: "barba-corta",
    label: "Corta",
    clipToHead: true,
    paths: [
      `M26 54 C30 60 36 62 41 64.5 C45 62.6 55 62.6 59 64.5 C64 62 70 60 74 54 L80 96 L20 96 Z${MOUTH_HOLE}`,
    ],
  },
  {
    id: "barba-bigote",
    label: "Bigote",
    paths: [MUSTACHE],
  },
  {
    id: "barba-perilla",
    label: "Perilla",
    paths: [GOATEE],
  },
  {
    id: "barba-candado",
    label: "Candado",
    paths: [
      MUSTACHE,
      "M41 66.4 C40 72 44 78.4 50 79.4 C56 78.4 60 72 59 66.4 C57.6 70.4 55 72.6 50 73 C45 72.6 42.4 70.4 41 66.4 Z",
    ],
  },
  {
    id: "barba-completa",
    label: "Completa",
    paths: [
      `M25 48 C24 70 34 90 50 92 C66 90 76 70 75 48 C73 58 68 63 60 64.2 C55 62.2 45 62.2 40 64.2 C32 63 27 58 25 48 Z${MOUTH_HOLE}`,
    ],
  },
];

export const FACE_SCARS: FacePartOption[] = [
  { id: "cicatriz-ninguna", label: "Ninguna", strokes: [] },
  {
    id: "cicatriz-ceja",
    label: "Ceja",
    strokes: [
      { d: "M37 40 L42 47", width: 1.4, linecap: "round" },
      { d: "M38.2 42.6 L40.4 41.6", width: 0.8 },
      { d: "M39.6 44.6 L41.8 43.6", width: 0.8 },
    ],
  },
  {
    id: "cicatriz-mejilla",
    label: "Mejilla",
    strokes: [
      { d: "M62 58 L68 65", width: 1.4, linecap: "round" },
      { d: "M63.4 61 L65.4 59.8", width: 0.8 },
      { d: "M65 63 L67 61.8", width: 0.8 },
    ],
  },
  {
    id: "cicatriz-frente",
    label: "Frente",
    strokes: [{ d: "M45 34 L56 36.5", width: 1.4, linecap: "round" }],
  },
];

export const FACE_ACCESSORIES: FacePartOption[] = [
  { id: "ninguno", label: "Ninguno" },
  {
    id: "cinta",
    label: "Cinta",
    paths: [
      "M26.6 33.5 C36 28.8 64 28.8 73.4 33.5 L73.8 38.4 C64 33.8 36 33.8 26.2 38.4 Z",
    ],
  },
  {
    id: "curita",
    label: "Curita",
    paths: ["M44.6 55.4 L55 53 L55.8 56.2 L45.4 58.6 Z"],
  },
  {
    id: "vendaje",
    label: "Vendaje",
    paths: ["M55.5 40.6 L67 38.6 L67.8 42.4 L56.3 44.4 Z"],
  },
  { id: "arete", label: "Arete" },
  { id: "cadena", label: "Cadena" },
];

/** Legacy whole-face pool (create Lote 1); maps to part specs. */
export const BOXER_FACES = [
  { id: "cara-01", label: "Corto oscuro" },
  { id: "cara-02", label: "Rubio peinado" },
  { id: "cara-03", label: "Afro claro" },
  { id: "cara-04", label: "Rapado medio" },
  { id: "cara-05", label: "Castaño ondulado" },
  { id: "cara-06", label: "Moreno corto" },
] as const;

export type BoxerFaceId = (typeof BOXER_FACES)[number]["id"];

const DEFAULT_EXTRAS = {
  shape: "ovalada",
  age: "joven",
  accessory: "ninguno",
} as const;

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
    ...DEFAULT_EXTRAS,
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
    ...DEFAULT_EXTRAS,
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
    ...DEFAULT_EXTRAS,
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
    ...DEFAULT_EXTRAS,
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
    ...DEFAULT_EXTRAS,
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
    ...DEFAULT_EXTRAS,
  },
};

export type FaceTemplate = {
  id: string;
  label: string;
  spec: Omit<BoxerFaceSpec, "template">;
};

type TemplateRow = [
  id: string,
  label: string,
  age: string,
  shape: string,
  skin: string,
  hair: string,
  hairColor: string,
  eyes: string,
  brows: string,
  nose: string,
  mouth: string,
  beard: string,
  scar: string,
  accessory: string,
];

const TEMPLATE_ROWS: TemplateRow[] = [
  ["t-novato", "El Novato", "joven", "ovalada", "piel-clara", "corto-oscuro", "pelo-castano", "ojos-cafe", "cejas-rectas", "nariz-corta", "boca-leve", "barba-ninguna", "cicatriz-ninguna", "ninguno"],
  ["t-callejero", "Callejero", "joven", "cuadrada", "piel-morena", "rapado", "pelo-negro", "ojos-oscuro", "cejas-gruesas", "nariz-ancha", "boca-firme", "barba-ninguna", "cicatriz-mejilla", "cinta"],
  ["t-rizos", "Rizos", "joven", "redonda", "piel-bronce", "rizos", "pelo-negro", "ojos-avellana", "cejas-arqueadas", "nariz-recta", "boca-sonrisa", "barba-ninguna", "cicatriz-ninguna", "ninguno"],
  ["t-flequillo", "Flequillo", "joven", "ovalada", "piel-muy-clara", "flequillo", "pelo-rubio", "ojos-azul", "cejas-finas", "nariz-recta", "boca-leve", "barba-ninguna", "cicatriz-ninguna", "ninguno"],
  ["t-cresta", "Cresta", "joven", "alargada", "piel-oliva", "mohicano", "pelo-negro", "ojos-cafe", "cejas-gruesas", "nariz-corta", "boca-mueca", "barba-ninguna", "cicatriz-ceja", "arete"],
  ["t-trenzas", "Trenzas", "joven", "mandibula", "piel-oscura", "trenzas", "pelo-negro", "ojos-oscuro", "cejas-rectas", "nariz-ancha", "boca-seria", "barba-sombra", "cicatriz-ninguna", "ninguno"],
  ["t-pelirrojo", "Pelirrojo", "joven", "redonda", "piel-muy-clara", "ondulado", "pelo-pelirrojo", "ojos-verde", "cejas-arqueadas", "nariz-corta", "boca-sonrisa", "barba-ninguna", "cicatriz-ninguna", "ninguno"],
  ["t-promesa", "La Promesa", "joven", "ovalada", "piel-media", "rubio-peinado", "pelo-castano", "ojos-avellana", "cejas-rectas", "nariz-recta", "boca-leve", "barba-ninguna", "cicatriz-ninguna", "cadena"],
  ["t-fajador", "Fajador", "adulto", "mandibula", "piel-media", "rapado", "pelo-oscuro", "ojos-cafe", "cejas-gruesas", "nariz-chata", "boca-firme", "barba-sombra", "cicatriz-ceja", "ninguno"],
  ["t-estilista", "Estilista", "adulto", "ovalada", "piel-bronce", "rubio-peinado", "pelo-negro", "ojos-avellana", "cejas-arqueadas", "nariz-recta", "boca-mueca", "barba-bigote", "cicatriz-ninguna", "cadena"],
  ["t-afro", "Afro", "adulto", "redonda", "piel-morena", "afro", "pelo-negro", "ojos-oscuro", "cejas-gruesas", "nariz-ancha", "boca-sonrisa", "barba-candado", "cicatriz-ninguna", "ninguno"],
  ["t-rapado", "Cabeza rapada", "adulto", "cuadrada", "piel-oliva", "calvo", "pelo-oscuro", "ojos-cafe", "cejas-gruesas", "nariz-torcida", "boca-seria", "barba-completa", "cicatriz-frente", "ninguno"],
  ["t-mono", "Moño", "adulto", "alargada", "piel-clara", "mono", "pelo-castano", "ojos-verde", "cejas-rectas", "nariz-recta", "boca-leve", "barba-corta", "cicatriz-ninguna", "arete"],
  ["t-bigoton", "Bigotón", "adulto", "cuadrada", "piel-media", "moreno-corto", "pelo-negro", "ojos-cafe", "cejas-gruesas", "nariz-ancha", "boca-seria", "barba-bigote", "cicatriz-ninguna", "ninguno"],
  ["t-pendenciero", "Pendenciero", "adulto", "mandibula", "piel-clara", "corto-oscuro", "pelo-rubio", "ojos-gris", "cejas-finas", "nariz-torcida", "boca-mueca", "barba-perilla", "cicatriz-mejilla", "curita"],
  ["t-tanque", "El Tanque", "adulto", "mandibula", "piel-oscura", "calvo", "pelo-negro", "ojos-oscuro", "cejas-gruesas", "nariz-chata", "boca-firme", "barba-corta", "cicatriz-ninguna", "cadena"],
  ["t-contragolpe", "Contragolpeador", "adulto", "ovalada", "piel-rubia", "ondulado", "pelo-medio", "ojos-azul", "cejas-arqueadas", "nariz-corta", "boca-leve", "barba-sombra", "cicatriz-ninguna", "vendaje"],
  ["t-maestro", "El Maestro", "veterano", "cuadrada", "piel-clara", "entradas", "pelo-gris", "ojos-cafe", "cejas-gruesas", "nariz-torcida", "boca-seria", "barba-bigote", "cicatriz-ceja", "ninguno"],
  ["t-leyenda", "Leyenda", "veterano", "redonda", "piel-morena", "calvo", "pelo-canoso", "ojos-oscuro", "cejas-gruesas", "nariz-chata", "boca-sonrisa", "barba-completa", "cicatriz-ninguna", "ninguno"],
  ["t-curtido", "Curtido", "veterano", "mandibula", "piel-oliva", "rapado", "pelo-gris", "ojos-avellana", "cejas-rectas", "nariz-chata", "boca-firme", "barba-sombra", "cicatriz-mejilla", "vendaje"],
  ["t-sargento", "Sargento", "veterano", "cuadrada", "piel-bronce", "moreno-corto", "pelo-canoso", "ojos-cafe", "cejas-gruesas", "nariz-ancha", "boca-seria", "barba-bigote", "cicatriz-ninguna", "ninguno"],
  ["t-zorro", "Zorro viejo", "veterano", "alargada", "piel-rubia", "entradas", "pelo-canoso", "ojos-azul", "cejas-arqueadas", "nariz-recta", "boca-mueca", "barba-candado", "cicatriz-ninguna", "arete"],
  ["t-roble", "Roble", "veterano", "mandibula", "piel-oscura", "entradas", "pelo-gris", "ojos-oscuro", "cejas-gruesas", "nariz-ancha", "boca-firme", "barba-corta", "cicatriz-frente", "ninguno"],
  ["t-excampeon", "Excampeón", "veterano", "ovalada", "piel-media", "corto-oscuro", "pelo-gris", "ojos-verde", "cejas-rectas", "nariz-torcida", "boca-leve", "barba-perilla", "cicatriz-ceja", "cadena"],
];

/** Predesigned base faces shown in the editor (ages, skin tones, hair, facial hair, shapes). */
export const FACE_TEMPLATES: FaceTemplate[] = TEMPLATE_ROWS.map(
  ([id, label, age, shape, skin, hair, hairColor, eyes, brows, nose, mouth, beard, scar, accessory]) => ({
    id,
    label,
    spec: { skin, hair, hairColor, eyes, brows, nose, mouth, beard, scar, shape, age, accessory },
  }),
);

export const FACE_TEMPLATE_AGE_FILTERS = [
  { id: "todas", label: "Todas" },
  { id: "joven", label: "Jóvenes" },
  { id: "adulto", label: "Adultos" },
  { id: "veterano", label: "Veteranos" },
] as const;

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
  "shape",
  "age",
  "accessory",
] as const satisfies readonly (keyof BoxerFaceSpec)[];

export type FacePartKey = (typeof FACE_PART_KEYS)[number];

/** Detail tweaks offered after picking a template. */
export const FACE_EDITOR_SECTIONS: {
  key: FacePartKey;
  label: string;
  kind: "color" | "part";
  colors?: FaceColorOption[];
  parts?: FacePartOption[];
}[] = [
  { key: "skin", label: "Tono de piel", kind: "color", colors: FACE_SKINS },
  { key: "hair", label: "Peinado", kind: "part", parts: FACE_HAIR },
  { key: "hairColor", label: "Color de pelo", kind: "color", colors: FACE_HAIR_COLORS },
  { key: "eyes", label: "Color de ojos", kind: "color", colors: FACE_EYE_COLORS },
  { key: "accessory", label: "Accesorio", kind: "part", parts: FACE_ACCESSORIES },
];

function pickId<T extends { id: string }>(
  pool: readonly T[],
  id: string | null | undefined,
): T {
  return pool.find((p) => p.id === id) ?? pool[0]!;
}

function pickIdOr<T extends { id: string }>(
  pool: readonly T[],
  id: string | null | undefined,
  fallback: string,
): string {
  return (pool.find((p) => p.id === id) ?? pickId(pool, fallback)).id;
}

export function defaultFaceSpec(): BoxerFaceSpec {
  return { ...LEGACY_TO_SPEC["cara-01"] };
}

export function templateById(id: string | null | undefined): FaceTemplate | undefined {
  return FACE_TEMPLATES.find((t) => t.id === id);
}

export function faceFromTemplate(id: string): BoxerFaceSpec {
  const t = templateById(id) ?? FACE_TEMPLATES[0]!;
  return { ...t.spec, template: t.id };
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

/** Fill unknown/missing parts with defaults (migrates specs saved before templates). */
export function normalizeFaceSpec(
  input: Partial<BoxerFaceSpec> | null | undefined,
): BoxerFaceSpec {
  const base = defaultFaceSpec();
  if (!input) return base;
  const spec: BoxerFaceSpec = {
    skin: pickId(FACE_SKINS, input.skin).id,
    hair: pickId(FACE_HAIR, input.hair).id,
    hairColor: pickId(FACE_HAIR_COLORS, input.hairColor).id,
    eyes: pickId(FACE_EYE_COLORS, input.eyes).id,
    brows: pickId(FACE_BROWS, input.brows).id,
    nose: pickId(FACE_NOSES, input.nose).id,
    mouth: pickId(FACE_MOUTHS, input.mouth).id,
    beard: pickId(FACE_BEARDS, input.beard).id,
    scar: pickId(FACE_SCARS, input.scar).id,
    shape: pickIdOr(FACE_SHAPES, input.shape, DEFAULT_EXTRAS.shape),
    age: pickIdOr(FACE_AGES, input.age, DEFAULT_EXTRAS.age),
    accessory: pickIdOr(FACE_ACCESSORIES, input.accessory, DEFAULT_EXTRAS.accessory),
  };
  if (templateById(input.template)) spec.template = input.template!;
  return spec;
}

export function faceFromLegacyId(id: string | null | undefined): BoxerFaceSpec {
  if (isBoxerFaceId(id)) return { ...LEGACY_TO_SPEC[id] };
  return defaultFaceSpec();
}

/**
 * Pool sizes before templates existed: derived faces pick from these prefixes
 * so boxers without a saved face (e.g. rivals) keep the same parts across versions.
 */
const DERIVED_POOL_SIZE = {
  skin: 6,
  hair: 6,
  hairColor: 6,
  eyes: 4,
  brows: 4,
  nose: 3,
  mouth: 4,
  beard: 5,
  scar: 4,
} as const;

/** Stable face for boxers saved without appearance (same id → same face). */
export function faceForId(boxerId: string): BoxerFaceSpec {
  const rng = createRng(fightSeed("cara", boxerId || "boxer"));
  const pick = <T extends { id: string }>(pool: readonly T[], size = pool.length) =>
    pool[Math.floor(rng.next() * Math.min(size, pool.length))]!.id;
  const legacy = {
    skin: pick(FACE_SKINS, DERIVED_POOL_SIZE.skin),
    hair: pick(FACE_HAIR, DERIVED_POOL_SIZE.hair),
    hairColor: pick(FACE_HAIR_COLORS, DERIVED_POOL_SIZE.hairColor),
    eyes: pick(FACE_EYE_COLORS, DERIVED_POOL_SIZE.eyes),
    brows: pick(FACE_BROWS, DERIVED_POOL_SIZE.brows),
    nose: pick(FACE_NOSES, DERIVED_POOL_SIZE.nose),
    mouth: pick(FACE_MOUTHS, DERIVED_POOL_SIZE.mouth),
    beard: pick(FACE_BEARDS, DERIVED_POOL_SIZE.beard),
    scar: pick(FACE_SCARS, DERIVED_POOL_SIZE.scar),
  };
  const shape = pick(FACE_SHAPES);
  const age = pick(FACE_AGES);
  const accessoryRoll = Math.floor(rng.next() * FACE_ACCESSORIES.length * 2);
  const accessory =
    FACE_ACCESSORIES[accessoryRoll]?.id ?? DEFAULT_EXTRAS.accessory;
  return normalizeFaceSpec({ ...legacy, shape, age, accessory });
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

/** Random template plus a few random detail tweaks (the editor's "Aleatorio"). */
export function randomFace(
  exclude?: BoxerFaceSpec,
  random: () => number = Math.random,
): BoxerFaceSpec {
  const pick = <T extends { id: string }>(pool: readonly T[]) =>
    pool[Math.floor(random() * pool.length)]!.id;
  const roll = (): BoxerFaceSpec => {
    const spec = faceFromTemplate(pick(FACE_TEMPLATES));
    if (random() < 0.5) spec.skin = pick(FACE_SKINS);
    if (random() < 0.5) spec.eyes = pick(FACE_EYE_COLORS);
    if (spec.age !== "veterano" && random() < 0.3) {
      spec.hairColor = pick(FACE_HAIR_COLORS.filter((c) => c.id !== "pelo-canoso"));
    }
    if (random() < 0.3) spec.accessory = pick(FACE_ACCESSORIES);
    return spec;
  };
  let next = roll();
  if (exclude) {
    let guard = 0;
    while (facesEqual(next, exclude) && guard < 12) {
      next = roll();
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
  const shape = pickIdOr(FACE_SHAPES, spec.shape, DEFAULT_EXTRAS.shape);
  const age = pickIdOr(FACE_AGES, spec.age, DEFAULT_EXTRAS.age);
  const accessory = pickIdOr(FACE_ACCESSORIES, spec.accessory, DEFAULT_EXTRAS.accessory);
  return {
    skin,
    hair,
    eyes,
    hairStyle,
    brows,
    nose,
    mouth,
    beard,
    scar,
    shape: pickId(FACE_SHAPES, shape),
    age: pickId(FACE_AGES, age),
    accessory: pickId(FACE_ACCESSORIES, accessory),
  };
}

/** Blend a #rrggbb color toward black (t<0) or white (t>0). */
export function shadeHex(hex: string, t: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const target = t < 0 ? 0 : 255;
  const k = Math.abs(t);
  const ch = (shift: number) => {
    const c = (n >> shift) & 255;
    return Math.round(c + (target - c) * k)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${ch(16)}${ch(8)}${ch(0)}`;
}
