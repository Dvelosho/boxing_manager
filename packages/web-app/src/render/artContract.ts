/**
 * Contract of the combat art under /public/sprites (see
 * public/sprites/fighters/README.md). Pure parsing: no PixiJS here, so the
 * contract is testable in jsdom.
 */
import { FIGHTER_ANIMS, isFighterAnim, type FighterAnim } from "./animStates";

/** How the renderer colours a layer drawn in light greys (tint multiplies). */
export type LayerTint = "skin" | "corner" | "trunks" | "shoes" | "hair" | "none";

export type FighterLayerSpec = {
  /** Layer name from the art contract: piel, pantalon, guantes, zapatillas, contorno-detalles, pelo. */
  name: string;
  tint: LayerTint;
  /** TexturePacker «JSON Hash» atlas, relative to the manifest. */
  atlas: string;
};

export type RingLayerName = "fondo" | "publico" | "lona" | "cuerdas";

export type ArtManifest = {
  /** Bump when the contract itself changes shape. */
  contract: 1;
  /** Generated stand-ins, not final art. */
  placeholder: boolean;
  /** Frame size in px (every frame of every state and layer). */
  frameSize: [number, number];
  /** Feet pivot as a fraction of the frame (x, y). */
  pivot: [number, number];
  /** Height in frame px of the standing boxer (scales him to the ring). */
  figureHeight: number;
  /** Head centre in frame px, boxer facing right (blood and impact sparks). */
  head: [number, number];
  /** Back-to-front layers of the base body. */
  layers: FighterLayerSpec[];
  /** Optional ring layers (images relative to the manifest), 16:9. */
  ring: Partial<Record<RingLayerName, string>>;
};

const TINTS: readonly LayerTint[] = ["skin", "corner", "trunks", "shoes", "hair", "none"];
const RING_LAYERS: readonly RingLayerName[] = ["fondo", "publico", "lona", "cuerdas"];

export const DEFAULT_MANIFEST: Omit<ArtManifest, "layers" | "ring"> = {
  contract: 1,
  placeholder: false,
  frameSize: [256, 256],
  pivot: [0.5, 0.92],
  figureHeight: 200,
  head: [146, 50],
};

function pair(value: unknown, fallback: [number, number]): [number, number] {
  return Array.isArray(value) &&
    value.length === 2 &&
    value.every((n) => typeof n === "number" && Number.isFinite(n))
    ? [value[0] as number, value[1] as number]
    : fallback;
}

/** Validates a manifest; null when it cannot drive the renderer. */
export function parseManifest(json: unknown): ArtManifest | null {
  if (!json || typeof json !== "object") return null;
  const raw = json as Record<string, unknown>;
  if (raw.contract !== 1) return null;
  const layers: FighterLayerSpec[] = [];
  if (Array.isArray(raw.layers)) {
    for (const item of raw.layers) {
      if (!item || typeof item !== "object") continue;
      const l = item as Record<string, unknown>;
      if (typeof l.name !== "string" || typeof l.atlas !== "string") continue;
      const tint = TINTS.includes(l.tint as LayerTint) ? (l.tint as LayerTint) : "none";
      layers.push({ name: l.name, tint, atlas: l.atlas });
    }
  }
  const ring: Partial<Record<RingLayerName, string>> = {};
  if (raw.ring && typeof raw.ring === "object") {
    for (const name of RING_LAYERS) {
      const src = (raw.ring as Record<string, unknown>)[name];
      if (typeof src === "string" && src) ring[name] = src;
    }
  }
  const figureHeight =
    typeof raw.figureHeight === "number" && raw.figureHeight > 0
      ? raw.figureHeight
      : DEFAULT_MANIFEST.figureHeight;
  return {
    contract: 1,
    placeholder: raw.placeholder === true,
    frameSize: pair(raw.frameSize, DEFAULT_MANIFEST.frameSize),
    pivot: pair(raw.pivot, DEFAULT_MANIFEST.pivot),
    figureHeight,
    head: pair(raw.head, DEFAULT_MANIFEST.head),
    layers,
    ring,
  };
}

const FRAME_NAME = /^([a-z_]+)_(\d+)(?:\.\w+)?$/;

/**
 * Frame names of each state in a TexturePacker atlas: its `animations` list
 * when present, otherwise frames named `<state>_<nn>.png` sorted by number.
 * Unknown state names are ignored.
 */
export function atlasAnimations(atlas: unknown): Partial<Record<FighterAnim, string[]>> {
  const out: Partial<Record<FighterAnim, string[]>> = {};
  if (!atlas || typeof atlas !== "object") return out;
  const raw = atlas as { frames?: unknown; animations?: unknown };
  if (raw.animations && typeof raw.animations === "object") {
    for (const [name, list] of Object.entries(raw.animations as Record<string, unknown>)) {
      if (!isFighterAnim(name) || !Array.isArray(list)) continue;
      const frames = list.filter((f): f is string => typeof f === "string");
      if (frames.length > 0) out[name] = frames;
    }
    if (Object.keys(out).length > 0) return out;
  }
  const names =
    raw.frames && typeof raw.frames === "object" && !Array.isArray(raw.frames)
      ? Object.keys(raw.frames as Record<string, unknown>)
      : [];
  const numbered: Partial<Record<FighterAnim, { n: number; name: string }[]>> = {};
  for (const name of names) {
    const m = FRAME_NAME.exec(name);
    if (!m || !isFighterAnim(m[1])) continue;
    (numbered[m[1]] ??= []).push({ n: Number(m[2]), name });
  }
  for (const anim of FIGHTER_ANIMS) {
    const list = numbered[anim];
    if (list) out[anim] = list.sort((x, y) => x.n - y.n).map((f) => f.name);
  }
  return out;
}

/** URL of a file next to the manifest, with the assets version for cache busting. */
export function artUrl(base: string, file: string, version: string): string {
  const url = /^(https?:)?\//.test(file) ? file : `${base.replace(/\/?$/, "/")}${file}`;
  return version ? `${url}${url.includes("?") ? "&" : "?"}v=${encodeURIComponent(version)}` : url;
}
