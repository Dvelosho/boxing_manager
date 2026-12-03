/**
 * 3-layer gym logo: silhouette pool + optional image upload per layer.
 * Layers 1–2 support size/color; layer 3 is gloves/boxing accents.
 */

export type GymLogoLayer = {
  /** Silhouette id from the pool, or "upload". */
  sourceId: string;
  /** data: URL or path when sourceId === "upload". */
  imageUrl: string | null;
  /** 0.5–1.5 relative scale (layers 1–2). */
  scale: number;
  /** CSS color (layers 1–2). */
  color: string;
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

const DEFAULT_LAYER = (color: string): GymLogoLayer => ({
  sourceId: "none",
  imageUrl: null,
  scale: 1,
  color,
});

export function emptyGymLogo(): GymLogoSpec {
  return {
    layers: [
      { ...DEFAULT_LAYER("#c4a35a"), sourceId: "shield" },
      { ...DEFAULT_LAYER("#e8e0d0"), sourceId: "none" },
      { ...DEFAULT_LAYER("#ffffff"), sourceId: "gloves" },
    ],
  };
}

/** Silhouette pool for the logo composer. */
export const LOGO_SILHOUETTES: LogoSilhouette[] = [
  {
    id: "none",
    label: "Vacío",
    layers: [1, 2, 3],
    paths: [],
  },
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
    paths: [
      "M20 48 H80 V60 H20 Z M44 44 H56 V64 H44 Z",
    ],
  },
  {
    id: "ring",
    label: "Ring",
    layers: [3],
    paths: [
      "M18 70 H82 V78 H18 Z M22 30 H30 V70 H22 Z M70 30 H78 V70 H70 Z M22 30 H78 V38 H22 Z",
    ],
  },
];

export function silhouettesForLayer(layer: 1 | 2 | 3): LogoSilhouette[] {
  return LOGO_SILHOUETTES.filter((s) => s.layers.includes(layer));
}

export function findSilhouette(id: string): LogoSilhouette | undefined {
  return LOGO_SILHOUETTES.find((s) => s.id === id);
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
