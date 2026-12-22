/**
 * Loads the combat art described by /sprites/fighters/fighters.json with
 * PixiJS. Everything is optional: a missing manifest, layer, state or ring
 * image just leaves the procedural drawing in its place.
 */
import { Assets, SCALE_MODES, Spritesheet, Texture } from "pixi.js";
import { FIGHTER_ANIMS, resolveAnim, type FighterAnim, type ResolvedAnim } from "./animStates";
import {
  artUrl,
  atlasAnimations,
  parseManifest,
  type ArtManifest,
  type LayerTint,
  type RingLayerName,
} from "./artContract";
import { ASSETS_VERSION, FIGHTER_ART_BASE, FIGHTER_ART_MANIFEST } from "./sprites";

export type LoadedLayer = {
  name: string;
  tint: LayerTint;
  frames: Partial<Record<FighterAnim, Texture[]>>;
};

export type FighterArt = {
  manifest: ArtManifest;
  layers: LoadedLayer[];
  /** Art state to draw for an animation (fallback chain, then idle). */
  resolve: (anim: FighterAnim) => ResolvedAnim;
  /** Frames of the art drawing `anim`. */
  frameCount: (anim: FighterAnim) => number;
};

export type CombatArt = {
  fighter: FighterArt | null;
  ring: Partial<Record<RingLayerName, Texture>>;
};

async function fetchJson(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function loadTexture(url: string): Promise<Texture> {
  return Assets.load<Texture>({ src: url, loadParser: "loadTextures" });
}

async function loadLayer(
  base: string,
  spec: ArtManifest["layers"][number],
  version: string,
): Promise<LoadedLayer> {
  const atlasUrl = artUrl(base, spec.atlas, version);
  const data = (await fetchJson(atlasUrl)) as {
    frames: Record<string, unknown>;
    meta?: { image?: string };
    animations?: Record<string, string[]>;
  };
  const image = data.meta?.image ?? spec.atlas.replace(/\.json$/, ".png");
  const atlasDir = spec.atlas.includes("/") ? spec.atlas.slice(0, spec.atlas.lastIndexOf("/") + 1) : "";
  const texture = await loadTexture(artUrl(base, `${atlasDir}${image}`, version));
  // Small demo frames stay sharp when the ring scales them up.
  if (texture.width > 0 && texture.width <= 1024) {
    texture.baseTexture.scaleMode = SCALE_MODES.NEAREST;
  }
  const sheet = new Spritesheet({
    texture,
    data: data as ConstructorParameters<typeof Spritesheet>[1],
    cachePrefix: `bm-${spec.name}-${version}-`,
  });
  await sheet.parse();
  const frames: LoadedLayer["frames"] = {};
  for (const [anim, names] of Object.entries(atlasAnimations(data)) as [FighterAnim, string[]][]) {
    const list = names.map((n) => sheet.textures[n]).filter((t): t is Texture => Boolean(t));
    if (list.length > 0) frames[anim] = list;
  }
  return { name: spec.name, tint: spec.tint, frames };
}

export function buildFighterArt(manifest: ArtManifest, layers: LoadedLayer[]): FighterArt | null {
  const has = (anim: FighterAnim) => layers.some((l) => (l.frames[anim]?.length ?? 0) > 0);
  if (!has("idle")) return null;
  const resolved = new Map<FighterAnim, ResolvedAnim>();
  for (const anim of FIGHTER_ANIMS) {
    resolved.set(anim, resolveAnim(anim, has) ?? { anim: "idle", lastFrameOnly: false });
  }
  const resolve = (anim: FighterAnim) => resolved.get(anim)!;
  return {
    manifest,
    layers,
    resolve,
    frameCount: (anim) => {
      const r = resolve(anim);
      if (r.lastFrameOnly) return 1;
      return Math.max(1, ...layers.map((l) => l.frames[r.anim]?.length ?? 0));
    },
  };
}

const pending = new Map<string, Promise<CombatArt>>();

/** Loads (once per page and art pack) the combat art; never rejects. */
export function loadCombatArt(
  base = FIGHTER_ART_BASE,
  manifestFile = FIGHTER_ART_MANIFEST,
  version = ASSETS_VERSION,
): Promise<CombatArt> {
  const cacheKey = `${base}|${manifestFile}|${version}`;
  const cached = pending.get(cacheKey);
  if (cached) return cached;
  const load = (async (): Promise<CombatArt> => {
    const empty: CombatArt = { fighter: null, ring: {} };
    let manifest: ArtManifest | null = null;
    try {
      manifest = parseManifest(await fetchJson(artUrl(base, manifestFile, version)));
    } catch {
      return empty;
    }
    if (!manifest) return empty;
    const m = manifest;
    const layerResults = await Promise.allSettled(
      m.layers.map((spec) => loadLayer(base, spec, version)),
    );
    const layers = layerResults
      .filter((r): r is PromiseFulfilledResult<LoadedLayer> => r.status === "fulfilled")
      .map((r) => r.value);
    const ring: CombatArt["ring"] = {};
    await Promise.all(
      (Object.entries(m.ring) as [RingLayerName, string][]).map(async ([name, file]) => {
        try {
          ring[name] = await loadTexture(artUrl(base, file, version));
        } catch {
          /* procedural ring layer stays */
        }
      }),
    );
    return { fighter: buildFighterArt(m, layers), ring };
  })();
  pending.set(cacheKey, load);
  void load.then((art) => {
    // Nothing usable (offline, missing files): let the next fight try again.
    if (!art.fighter && Object.keys(art.ring).length === 0 && pending.get(cacheKey) === load) {
      pending.delete(cacheKey);
    }
  });
  return load;
}

/** Test hook: forget the cached load. */
export function resetCombatArtCache(): void {
  pending.clear();
}
