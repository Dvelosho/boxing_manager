/**
 * 3-layer gym logo: silhouette pool + optional image upload per layer.
 * Layers 1–2 support size/color; layers 2–3 also support offset/rotation.
 * Layer 3 is gloves/boxing accents (color + transform).
 */

import { createRng } from "@boxing-manager/sim-core";
import { fightSeed } from "@boxing-manager/sim-core/bout";

export type GymLogoLayer = {
  /** Silhouette id from the pool, or "upload". */
  sourceId: string;
  /** data: URL or path when sourceId === "upload". */
  imageUrl: string | null;
  /** 0.5–1.5 relative scale. */
  scale: number;
  /** CSS color. */
  color: string;
  /**
   * Horizontal offset as % of the preview box (−45…45).
   * Omitted in legacy saves → treated as 0.
   */
  offsetX?: number;
  /**
   * Vertical offset as % of the preview box (−45…45).
   * Omitted in legacy saves → treated as 0.
   */
  offsetY?: number;
  /**
   * Rotation in degrees (−180…180).
   * Omitted in legacy saves → treated as 0.
   */
  rotation?: number;
};

export type GymLogoSpec = {
  layers: [GymLogoLayer, GymLogoLayer, GymLogoLayer];
};

export type LogoSilhouette = {
  id: string;
  label: string;
  /** Which layers this silhouette suits (1-based). */
  layers: (1 | 2 | 3)[];
  /** Inline SVG path(s) viewBox 0 0 100 100. */
  paths: string[];
};

export type LogoPalette = {
  id: string;
  label: string;
  /** Colors for layers 1, 2, 3. */
  colors: [string, string, string];
};

const SCALE_MIN = 0.5;
const SCALE_MAX = 1.5;
const OFFSET_MIN = -45;
const OFFSET_MAX = 45;
const ROTATION_MIN = -180;
const ROTATION_MAX = 180;

export const LOGO_TRANSFORM = {
  scaleMin: SCALE_MIN,
  scaleMax: SCALE_MAX,
  offsetMin: OFFSET_MIN,
  offsetMax: OFFSET_MAX,
  rotationMin: ROTATION_MIN,
  rotationMax: ROTATION_MAX,
} as const;

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

const DEFAULT_LAYER = (color: string): GymLogoLayer => ({
  sourceId: "none",
  imageUrl: null,
  scale: 1,
  color,
  offsetX: 0,
  offsetY: 0,
  rotation: 0,
});

/** Default crest: base shield only; gloves/accents are opt-in in the editor. */
export function emptyGymLogo(): GymLogoSpec {
  return {
    layers: [
      { ...DEFAULT_LAYER("#c4a35a"), sourceId: "shield" },
      { ...DEFAULT_LAYER("#e8e0d0"), sourceId: "none" },
      { ...DEFAULT_LAYER("#ffffff"), sourceId: "none" },
    ],
  };
}

/** Curated palettes applied to all three layers. */
export const LOGO_PALETTES: LogoPalette[] = [
  {
    id: "oro",
    label: "Oro clásico",
    colors: ["#c4a35a", "#e8e0d0", "#ffffff"],
  },
  {
    id: "rojo-ring",
    label: "Rojo ring",
    colors: ["#8b1a1a", "#f0d0a0", "#ffffff"],
  },
  {
    id: "azul-nocturno",
    label: "Azul nocturno",
    colors: ["#1a3a6b", "#7eb6d9", "#f5f5f5"],
  },
  {
    id: "verde-ring",
    label: "Verde ring",
    colors: ["#1f5c3a", "#c8e6c0", "#ffffff"],
  },
  {
    id: "negro-oro",
    label: "Negro y oro",
    colors: ["#1a1a1a", "#d4af37", "#f5e6b8"],
  },
  {
    id: "purpura-box",
    label: "Púrpura box",
    colors: ["#4a1f6b", "#e0b0ff", "#ffffff"],
  },
  {
    id: "cobre",
    label: "Cobre",
    colors: ["#8b4513", "#e8c4a0", "#fff8f0"],
  },
  {
    id: "hielo",
    label: "Hielo",
    colors: ["#2c4a5e", "#a8d4e6", "#ffffff"],
  },
];

/** Silhouette pool for the logo composer. */
export const LOGO_SILHOUETTES: LogoSilhouette[] = [
  {
    id: "none",
    label: "Vacío",
    layers: [1, 2, 3],
    paths: [],
  },
  // —— Capa 1 · formas base ——
  {
    id: "shield",
    label: "Escudo",
    layers: [1],
    paths: [
      "M50 6 L86 20 L86 52 C86 74 70 90 50 96 C30 90 14 74 14 52 L14 20 Z",
    ],
  },
  {
    id: "circle",
    label: "Círculo",
    layers: [1],
    paths: ["M50 10 A40 40 0 1 1 49.9 10 Z"],
  },
  {
    id: "hex",
    label: "Hexágono",
    layers: [1],
    paths: ["M50 8 L88 30 L88 70 L50 92 L12 70 L12 30 Z"],
  },
  {
    id: "diamond",
    label: "Diamante",
    layers: [1],
    paths: ["M50 6 L90 50 L50 94 L10 50 Z"],
  },
  {
    id: "crest",
    label: "Cresta",
    layers: [1],
    paths: [
      "M50 4 L84 18 L84 48 C84 72 68 88 50 96 C32 88 16 72 16 48 L16 18 Z M50 10 L78 22 L78 48 C78 68 64 82 50 90 C36 82 22 68 22 48 L22 22 Z",
    ],
  },
  {
    id: "banner",
    label: "Estandarte",
    layers: [1],
    paths: ["M18 12 H82 V72 L66 62 L50 74 L34 62 L18 72 Z"],
  },
  {
    id: "oval",
    label: "Óvalo",
    layers: [1],
    paths: ["M50 8 C72 8 88 28 88 50 C88 72 72 92 50 92 C28 92 12 72 12 50 C12 28 28 8 50 8 Z"],
  },
  {
    id: "pentagon",
    label: "Pentágono",
    layers: [1],
    paths: ["M50 6 L92 38 L76 90 L24 90 L8 38 Z"],
  },
  {
    id: "rounded-shield",
    label: "Escudo redondo",
    layers: [1],
    paths: [
      "M50 8 C70 8 84 18 84 36 L84 58 C84 78 68 90 50 96 C32 90 16 78 16 58 L16 36 C16 18 30 8 50 8 Z",
    ],
  },
  {
    id: "half-circle",
    label: "Medio círculo",
    layers: [1],
    paths: ["M10 62 A40 40 0 0 1 90 62 Z"],
  },
  {
    id: "triangle",
    label: "Triángulo",
    layers: [1],
    paths: ["M50 8 L92 88 L8 88 Z"],
  },
  {
    id: "triangle-down",
    label: "Triángulo invertido",
    layers: [1],
    paths: ["M8 12 L92 12 L50 92 Z"],
  },
  {
    id: "square",
    label: "Cuadrado",
    layers: [1],
    paths: ["M16 16 H84 V84 H16 Z"],
  },
  // —— Capa 1 · bases modernas ——
  {
    id: "squircle",
    label: "Squircle",
    layers: [1],
    paths: [
      "M50 8 C78 8 92 22 92 50 C92 78 78 92 50 92 C22 92 8 78 8 50 C8 22 22 8 50 8 Z",
    ],
  },
  {
    id: "pill",
    label: "Cápsula",
    layers: [1],
    paths: [
      "M34 30 H66 C84 30 92 38 92 50 C92 62 84 70 66 70 H34 C16 70 8 62 8 50 C8 38 16 30 34 30 Z",
    ],
  },
  {
    id: "octagon",
    label: "Octágono",
    layers: [1],
    paths: ["M30 8 H70 L92 30 V70 L70 92 H30 L8 70 V30 Z"],
  },
  {
    id: "parallelogram",
    label: "Paralelogramo",
    layers: [1],
    paths: ["M28 14 H92 L72 86 H8 Z"],
  },
  {
    id: "cut-corners",
    label: "Esquinas cortadas",
    layers: [1],
    paths: ["M28 10 H72 L90 28 V72 L72 90 H28 L10 72 V28 Z"],
  },
  // —— Capa 1 · bases artísticas ——
  {
    id: "quatrefoil",
    label: "Cuatrifolio",
    layers: [1],
    paths: [
      "M50 28 A22 22 0 1 1 49.9 28 Z",
      "M28 50 A22 22 0 1 1 27.9 50 Z",
      "M72 50 A22 22 0 1 1 71.9 50 Z",
      "M50 72 A22 22 0 1 1 49.9 72 Z",
    ],
  },
  {
    id: "flame",
    label: "Llama",
    layers: [1],
    paths: [
      "M50 6 C58 22 74 26 70 42 C80 36 86 50 78 62 C86 70 78 86 62 90 C56 96 44 96 38 90 C22 86 14 70 22 62 C14 50 20 36 30 42 C26 26 42 22 50 6 Z",
    ],
  },
  {
    id: "sunburst",
    label: "Sol",
    layers: [1],
    paths: [
      "M50 4 L56 28 L78 12 L68 36 L94 34 L74 50 L94 66 L68 64 L78 88 L56 72 L50 96 L44 72 L22 88 L32 64 L6 66 L26 50 L6 34 L32 36 L22 12 L44 28 Z",
    ],
  },
  {
    id: "teardrop",
    label: "Gota",
    layers: [1],
    paths: [
      "M50 6 C50 6 86 42 86 62 C86 82 70 94 50 94 C30 94 14 82 14 62 C14 42 50 6 50 6 Z",
    ],
  },
  {
    id: "scallop",
    label: "Festón",
    layers: [1],
    paths: [
      "M50 10 C58 10 62 18 68 16 C76 14 80 22 86 24 C92 28 90 38 94 44 C98 50 92 58 92 66 C92 76 82 80 78 86 C72 92 62 88 50 92 C38 88 28 92 22 86 C18 80 8 76 8 66 C8 58 2 50 6 44 C10 38 8 28 14 24 C20 22 24 14 32 16 C38 18 42 10 50 10 Z",
    ],
  },
  // —— Capa 2 · emblemas / patrones ——
  {
    id: "star",
    label: "Estrella",
    layers: [2],
    paths: [
      "M50 12 L58 38 L86 38 L64 54 L72 82 L50 66 L28 82 L36 54 L14 38 L42 38 Z",
    ],
  },
  {
    id: "initial",
    label: "Inicial",
    layers: [2],
    paths: [
      "M32 78 L32 22 L50 22 C64 22 72 30 72 42 C72 54 64 62 50 62 L44 62 L44 78 Z M44 34 L44 50 L50 50 C56 50 60 47 60 42 C60 37 56 34 50 34 Z",
    ],
  },
  {
    id: "stripe",
    label: "Franja",
    layers: [2],
    paths: ["M18 42 H82 V58 H18 Z"],
  },
  {
    id: "chevron",
    label: "Chevrón",
    layers: [2],
    paths: ["M20 30 L50 55 L80 30 L80 42 L50 67 L20 42 Z"],
  },
  {
    id: "cross-bars",
    label: "Cruz",
    layers: [2],
    paths: ["M42 18 H58 V42 H82 V58 H58 V82 H42 V58 H18 V42 H42 Z"],
  },
  {
    id: "laurel",
    label: "Laurel",
    layers: [2],
    paths: [
      "M22 70 C18 55 22 35 38 22 C32 38 30 55 34 70 Z",
      "M78 70 C82 55 78 35 62 22 C68 38 70 55 66 70 Z",
      "M30 72 H70 V78 H30 Z",
    ],
  },
  {
    id: "fist",
    label: "Puño",
    layers: [2],
    paths: [
      "M35 55 C28 55 24 48 26 42 C28 36 34 34 38 36 L40 28 C42 24 48 24 50 28 L52 26 C54 22 60 24 60 28 L62 30 C64 26 70 28 70 34 L72 48 C74 58 68 68 58 70 L42 70 C36 68 32 62 35 55 Z",
    ],
  },
  {
    id: "lightning",
    label: "Rayo",
    layers: [2],
    paths: ["M58 10 L38 48 H52 L42 90 L72 42 H56 Z"],
  },
  {
    id: "crown",
    label: "Corona",
    layers: [2],
    paths: [
      "M18 70 L22 38 L38 55 L50 28 L62 55 L78 38 L82 70 Z M22 72 H78 V80 H22 Z",
    ],
  },
  {
    id: "wings",
    label: "Alas",
    layers: [2],
    paths: [
      "M48 50 L20 30 C28 42 30 55 26 70 L48 55 Z",
      "M52 50 L80 30 C72 42 70 55 74 70 L52 55 Z",
    ],
  },
  {
    id: "checkers",
    label: "Cuadros",
    layers: [2],
    paths: [
      "M22 22 H40 V40 H22 Z M50 22 H68 V40 H50 Z M22 50 H40 V68 H22 Z M50 50 H68 V68 H50 Z",
    ],
  },
  {
    id: "diagonals",
    label: "Diagonales",
    layers: [2],
    paths: [
      "M20 30 L30 20 L80 70 L70 80 Z M20 50 L30 40 L60 70 L50 80 Z M20 70 L30 60 L40 70 L30 80 Z",
    ],
  },
  {
    id: "ring-circle",
    label: "Aro",
    layers: [2],
    paths: [
      "M50 18 A32 32 0 1 1 49.9 18 Z M50 28 A22 22 0 1 0 50.1 28 Z",
    ],
  },
  {
    id: "chessboard",
    label: "Tablero",
    layers: [2],
    paths: [
      "M22 22 H36 V36 H22 Z M50 22 H64 V36 H50 Z M36 36 H50 V50 H36 Z M64 36 H78 V50 H64 Z M22 50 H36 V64 H22 Z M50 50 H64 V64 H50 Z M36 64 H50 V78 H36 Z M64 64 H78 V78 H64 Z",
    ],
  },
  {
    id: "lines-h",
    label: "Líneas",
    layers: [2],
    paths: [
      "M18 28 H82 V34 H18 Z M18 46 H82 V52 H18 Z M18 64 H82 V70 H18 Z",
    ],
  },
  {
    id: "lines-v",
    label: "Líneas verticales",
    layers: [2],
    paths: [
      "M28 18 H34 V82 H28 Z M46 18 H52 V82 H46 Z M64 18 H70 V82 H64 Z",
    ],
  },
  {
    id: "half-circle-emblem",
    label: "Medio círculo",
    layers: [2],
    paths: ["M22 58 A28 28 0 0 1 78 58 Z"],
  },
  {
    id: "triangle-emblem",
    label: "Triángulo",
    layers: [2],
    paths: ["M50 18 L80 76 L20 76 Z"],
  },
  // —— Capa 3 · acentos de boxeo ——
  {
    id: "gloves",
    label: "Guantes",
    layers: [3],
    paths: [
      "M28 40 C22 40 18 46 18 54 C18 66 26 78 38 78 L42 78 L42 52 C42 44 36 40 28 40 Z",
      "M72 40 C78 40 82 46 82 54 C82 66 74 78 62 78 L58 78 L58 52 C58 44 64 40 72 40 Z",
      "M38 52 L62 52 L62 70 L38 70 Z",
    ],
  },
  {
    id: "belt",
    label: "Cinturón",
    layers: [3],
    paths: ["M20 48 H80 V60 H20 Z M44 44 H56 V64 H44 Z"],
  },
  {
    id: "ring",
    label: "Ring",
    layers: [3],
    paths: [
      "M18 70 H82 V78 H18 Z M22 30 H30 V70 H22 Z M70 30 H78 V70 H70 Z M22 30 H78 V38 H22 Z",
    ],
  },
  {
    id: "headgear",
    label: "Casco",
    layers: [3],
    paths: [
      "M28 55 C28 35 40 22 50 22 C60 22 72 35 72 55 L72 68 C72 74 66 78 50 78 C34 78 28 74 28 68 Z M36 52 H44 V62 H36 Z M56 52 H64 V62 H56 Z",
    ],
  },
  {
    id: "stopwatch",
    label: "Cronómetro",
    layers: [3],
    paths: [
      "M42 18 H58 V26 H42 Z M50 26 A28 28 0 1 1 49.9 26 Z M50 38 L50 52 L62 58",
    ],
  },
  {
    id: "bag",
    label: "Saco",
    layers: [3],
    paths: [
      "M42 12 H58 V22 H42 Z M34 22 H66 L70 78 H30 Z",
    ],
  },
  {
    id: "weights",
    label: "Pesas",
    layers: [3],
    paths: [
      "M18 40 H30 V60 H18 Z M70 40 H82 V60 H70 Z M30 46 H70 V54 H30 Z",
    ],
  },
  {
    id: "whistle",
    label: "Silbato",
    layers: [3],
    paths: [
      "M30 42 H62 C72 42 78 48 78 56 C78 64 72 70 62 70 H48 L38 80 H30 Z M62 50 A6 6 0 1 1 61.9 50 Z",
    ],
  },
  {
    id: "mouthguard",
    label: "Protector",
    layers: [3],
    paths: [
      "M16 34 H84 V50 C84 74 70 88 50 88 C30 88 16 74 16 50 Z M28 50 V56 C28 68 38 76 50 76 C62 76 72 68 72 56 V50 Z",
    ],
  },
  {
    id: "speed-bag",
    label: "Pera",
    layers: [3],
    paths: [
      "M46 8 H54 V18 H46 Z",
      "M50 18 C66 22 74 38 70 54 C66 70 56 78 50 82 C44 78 34 70 30 54 C26 38 34 22 50 18 Z",
    ],
  },
  {
    id: "jump-rope",
    label: "Cuerda",
    layers: [3],
    paths: [
      "M14 24 H28 V78 H14 Z",
      "M72 24 H86 V78 H72 Z",
      "M28 36 C40 16 60 16 72 36 L72 44 C60 28 40 28 28 44 Z",
      "M28 62 C40 82 60 82 72 62 L72 54 C60 70 40 70 28 54 Z",
    ],
  },
  {
    id: "towel",
    label: "Toalla",
    layers: [3],
    paths: [
      "M24 14 H76 V26 H24 Z",
      "M32 30 H68 V88 H32 Z",
    ],
  },
  {
    id: "stool",
    label: "Taburete",
    layers: [3],
    paths: [
      "M22 34 H78 V46 H22 Z",
      "M30 46 L24 86 H34 L38 46 Z",
      "M70 46 L76 86 H66 L62 46 Z",
      "M32 62 H68 V70 H32 Z",
    ],
  },
  {
    id: "medal",
    label: "Medalla",
    layers: [3],
    paths: [
      "M36 8 L50 36 L42 40 L28 12 Z",
      "M64 8 L50 36 L58 40 L72 12 Z",
      "M50 40 A22 22 0 1 1 49.9 40 Z",
    ],
  },
  {
    id: "wraps",
    label: "Vendas",
    layers: [3],
    paths: [
      "M22 22 H78 V34 H22 Z",
      "M16 38 H84 V50 H16 Z",
      "M22 54 H78 V66 H22 Z",
      "M30 70 H70 V80 H30 Z",
    ],
  },
  {
    id: "boots",
    label: "Botas",
    layers: [3],
    paths: [
      "M30 18 H48 V52 L62 58 C70 62 72 74 64 80 H24 C18 80 16 72 20 66 L30 58 Z",
      "M54 28 H70 V56 L82 62 C88 66 88 76 80 80 H52 V62 Z",
    ],
  },
  {
    id: "trophy",
    label: "Trofeo",
    layers: [3],
    paths: [
      "M30 16 H70 V28 C70 46 60 56 50 58 C40 56 30 46 30 28 Z",
      "M22 20 H30 V32 C30 40 26 44 22 42 Z",
      "M70 20 H78 V42 C74 44 70 40 70 32 Z",
      "M44 58 H56 V72 H44 Z",
      "M32 72 H68 V84 H32 Z",
    ],
  },
  {
    id: "robe",
    label: "Bata",
    layers: [3],
    paths: [
      "M36 10 H64 L72 22 L86 40 L74 48 L66 34 V92 H34 V34 L26 48 L14 40 L28 22 Z",
      "M42 10 L50 26 L58 10 Z",
    ],
  },
];

export function silhouettesForLayer(layer: 1 | 2 | 3): LogoSilhouette[] {
  return LOGO_SILHOUETTES.filter((s) => s.layers.includes(layer));
}

export function findSilhouette(id: string): LogoSilhouette | undefined {
  return LOGO_SILHOUETTES.find((s) => s.id === id);
}

/**
 * Stable generated shield for rivals / missing gym logos (same id → same mark).
 * Used until a parallel rivals PR ships real gym faces and logos.
 */
export function gymLogoForId(seedId: string): GymLogoSpec {
  const rng = createRng(fightSeed("escudo", seedId || "gym"));
  const pick = <T>(pool: readonly T[]): T =>
    pool[Math.floor(rng.next() * pool.length)]!;
  const bases = silhouettesForLayer(1).filter((s) => s.id !== "none");
  const emblems = silhouettesForLayer(2).filter((s) => s.id !== "none");
  const accents = silhouettesForLayer(3).filter((s) => s.id !== "none");
  const palette = pick(LOGO_PALETTES);
  return {
    layers: [
      {
        ...DEFAULT_LAYER(palette.colors[0]),
        sourceId: pick(bases).id,
        scale: 0.95 + rng.next() * 0.15,
      },
      {
        ...DEFAULT_LAYER(palette.colors[1]),
        sourceId: pick(emblems).id,
        scale: 0.75 + rng.next() * 0.25,
        offsetY: -4 + rng.next() * 8,
      },
      {
        ...DEFAULT_LAYER(palette.colors[2]),
        sourceId: pick(accents).id,
        scale: 0.7 + rng.next() * 0.25,
        offsetY: 8 + rng.next() * 10,
      },
    ],
  };
}

export function findPalette(id: string): LogoPalette | undefined {
  return LOGO_PALETTES.find((p) => p.id === id);
}

/** Apply a palette’s colors without changing silhouettes / transforms. */
export function applyPalette(spec: GymLogoSpec, paletteId: string): GymLogoSpec {
  const palette = findPalette(paletteId);
  if (!palette) return spec;
  return {
    layers: [
      { ...spec.layers[0]!, color: palette.colors[0] },
      { ...spec.layers[1]!, color: palette.colors[1] },
      { ...spec.layers[2]!, color: palette.colors[2] },
    ],
  };
}

export function clampScale(n: number): number {
  return clamp(n, SCALE_MIN, SCALE_MAX);
}

export function clampOffset(n: number): number {
  return clamp(n, OFFSET_MIN, OFFSET_MAX);
}

export function clampRotation(n: number): number {
  return clamp(n, ROTATION_MIN, ROTATION_MAX);
}

/**
 * Normalize a layer from storage. Missing offset/rotation → 0 so legacy
 * logos render identically (centered, upright).
 */
export function normalizeGymLogoLayer(
  raw: Partial<GymLogoLayer> | null | undefined,
  fallbackColor = "#ffffff",
): GymLogoLayer {
  const scaleRaw = Number(raw?.scale);
  const offsetXRaw = raw?.offsetX;
  const offsetYRaw = raw?.offsetY;
  const rotationRaw = raw?.rotation;
  return {
    sourceId:
      typeof raw?.sourceId === "string" && raw.sourceId.length > 0
        ? raw.sourceId
        : "none",
    imageUrl:
      typeof raw?.imageUrl === "string" && raw.imageUrl.length > 0
        ? raw.imageUrl
        : null,
    scale: clampScale(Number.isFinite(scaleRaw) ? scaleRaw : 1),
    color:
      typeof raw?.color === "string" && raw.color.length > 0
        ? raw.color
        : fallbackColor,
    offsetX: clampOffset(
      offsetXRaw === undefined || offsetXRaw === null
        ? 0
        : Number(offsetXRaw),
    ),
    offsetY: clampOffset(
      offsetYRaw === undefined || offsetYRaw === null
        ? 0
        : Number(offsetYRaw),
    ),
    rotation: clampRotation(
      rotationRaw === undefined || rotationRaw === null
        ? 0
        : Number(rotationRaw),
    ),
  };
}

/** Normalize a full logo spec; bad/partial input falls back to emptyGymLogo. */
export function normalizeGymLogo(raw: unknown): GymLogoSpec {
  const fallback = emptyGymLogo();
  if (!raw || typeof raw !== "object") return fallback;
  const layers = (raw as { layers?: unknown }).layers;
  if (!Array.isArray(layers) || layers.length !== 3) return fallback;
  return {
    layers: [
      normalizeGymLogoLayer(
        layers[0] as Partial<GymLogoLayer>,
        fallback.layers[0]!.color,
      ),
      normalizeGymLogoLayer(
        layers[1] as Partial<GymLogoLayer>,
        fallback.layers[1]!.color,
      ),
      normalizeGymLogoLayer(
        layers[2] as Partial<GymLogoLayer>,
        fallback.layers[2]!.color,
      ),
    ],
  };
}

/** CSS transform for a layer (translate % of self after centering handled by layout). */
export function layerCssTransform(layer: GymLogoLayer): string {
  const scale = clampScale(layer.scale ?? 1);
  const rot = clampRotation(layer.rotation ?? 0);
  return `translate(-50%, -50%) rotate(${rot}deg) scale(${scale})`;
}

/** Absolute position style for a layer inside the preview box. */
export function layerPositionStyle(layer: GymLogoLayer): {
  left: string;
  top: string;
  transform: string;
} {
  const ox = clampOffset(layer.offsetX ?? 0);
  const oy = clampOffset(layer.offsetY ?? 0);
  return {
    left: `${50 + ox}%`,
    top: `${50 + oy}%`,
    transform: layerCssTransform(layer),
  };
}

/** Flattened preview URL for legacy `logoUrl` consumers (layer 1 tint ignored). */
export function logoPreviewUrl(spec: GymLogoSpec | null | undefined): string | null {
  if (!spec) return null;
  for (let i = 2; i >= 0; i--) {
    const layer = spec.layers[i];
    if (layer?.imageUrl) return layer.imageUrl;
  }
  return null;
}
