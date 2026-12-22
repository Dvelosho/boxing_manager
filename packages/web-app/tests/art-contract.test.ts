import { describe, expect, it } from "vitest";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ANIM_STATES, FIGHTER_ANIMS, type FighterAnim } from "../src/render/animStates";
import { artUrl, atlasAnimations, parseManifest } from "../src/render/artContract";
import { buildFighterArt, type LoadedLayer } from "../src/render/artLoader";
import { layerTint, towardsWhite } from "../src/render/fighterTints";
import { hashDirs, stampServiceWorker, SW_VERSION_TOKEN } from "../build/assetsVersion";

const root = resolve(__dirname, "..");
const fighters = resolve(root, "public/sprites/fighters");
const readJson = (path: string) => JSON.parse(readFileSync(path, "utf8")) as unknown;

describe("contrato del arte de combate", () => {
  const manifest = parseManifest(readJson(join(fighters, "fighters.json")));

  it("el manifiesto de los placeholders es válido y sigue el informe", () => {
    expect(manifest).not.toBeNull();
    expect(manifest!.placeholder).toBe(true);
    expect(manifest!.frameSize).toEqual([256, 256]);
    expect(manifest!.pivot).toEqual([0.5, 0.92]);
    expect(manifest!.layers.map((l) => [l.name, l.tint])).toEqual([
      ["piel", "skin"],
      ["pantalon", "trunks"],
      ["guantes", "corner"],
      ["contorno-detalles", "none"],
    ]);
    expect(Object.keys(manifest!.ring).sort()).toEqual(["cuerdas", "fondo", "lona", "publico"]);
    for (const file of Object.values(manifest!.ring)) expect(existsSync(join(fighters, file!))).toBe(true);
  });

  it("el demo pixel trae los estados que el pack incluye, en fotogramas de 68×61", () => {
    const demoDir = join(fighters, "pixel-demo");
    const demo = parseManifest(readJson(join(demoDir, "fighters.json")));
    expect(demo).not.toBeNull();
    expect(demo!.placeholder).toBe(false);
    expect(demo!.frameSize).toEqual([68, 61]);
    expect(demo!.layers).toEqual([{ name: "boxer", tint: "none", atlas: "boxer.json" }]);
    const atlas = readJson(join(demoDir, "boxer.json")) as {
      frames: Record<string, { frame: { w: number; h: number } }>;
      meta: { image: string };
    };
    expect(existsSync(join(demoDir, atlas.meta.image))).toBe(true);
    const anims = atlasAnimations(atlas);
    for (const anim of ["idle", "jab", "cross", "block", "stagger", "kd", "getup", "ko", "walk"] as const) {
      expect(anims[anim]?.length, anim).toBeGreaterThan(0);
    }
    expect(anims.kd).toHaveLength(4);
    expect(anims.getup).toHaveLength(2);
    expect(anims.hook).toBeUndefined();
    expect(anims.uppercut).toBeUndefined();
    for (const f of Object.values(atlas.frames)) expect([f.frame.w, f.frame.h]).toEqual([68, 61]);
  });

  it("cada atlas trae todos los estados obligatorios con fotogramas de 256×256", () => {
    for (const layer of manifest!.layers) {
      const atlas = readJson(join(fighters, layer.atlas)) as {
        frames: Record<string, { frame: { w: number; h: number } }>;
        meta: { image: string; size: { w: number; h: number } };
      };
      expect(existsSync(join(fighters, atlas.meta.image))).toBe(true);
      expect(atlas.meta.size.w).toBeLessThanOrEqual(2048);
      expect(atlas.meta.size.h).toBeLessThanOrEqual(2048);
      const anims = atlasAnimations(atlas);
      for (const anim of FIGHTER_ANIMS.filter((a) => ANIM_STATES[a].required)) {
        expect(anims[anim]?.length, `${layer.name}:${anim}`).toBeGreaterThan(0);
      }
      // Optional fight set that fits the 64-frame atlas budget (JUE-198).
      for (const anim of [
        "down_loop",
        "hit_body",
        "dodge_slip_l",
        "dodge_slip_r",
        "dodge_pull",
      ] as const) {
        expect(anims[anim]?.length, `${layer.name}:${anim}`).toBeGreaterThan(0);
      }
      // Left out on purpose (fallback + atlas budget): artist can add later.
      expect(anims.guard_up).toBeUndefined();
      expect(anims.breathe).toBeUndefined();
      expect(anims.walk).toBeUndefined();
      expect(anims.clinch).toBeUndefined();
      expect(anims.defeat).toBeUndefined();
      for (const f of Object.values(atlas.frames)) expect([f.frame.w, f.frame.h]).toEqual([256, 256]);
    }
  });

  it("sin lista animations, los estados salen de los nombres <estado>_<nn>", () => {
    const anims = atlasAnimations({
      frames: { "jab_01.png": {}, "jab_00.png": {}, "idle_00.png": {}, "otro_00.png": {}, "kd.png": {} },
    });
    expect(anims).toEqual({ idle: ["idle_00.png"], jab: ["jab_00.png", "jab_01.png"] });
  });

  it("rechaza manifiestos sin contrato y completa valores por defecto", () => {
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({ contract: 2 })).toBeNull();
    const m = parseManifest({ contract: 1, layers: [{ name: "x", atlas: "x.json", tint: "raro" }] });
    expect(m?.layers).toEqual([{ name: "x", atlas: "x.json", tint: "none" }]);
    expect(m?.pivot).toEqual([0.5, 0.92]);
    expect(m?.ring).toEqual({});
  });

  it("las URLs llevan la versión de los assets", () => {
    expect(artUrl("/sprites/fighters/", "fighters.json", "abc")).toBe("/sprites/fighters/fighters.json?v=abc");
    expect(artUrl("/sprites/fighters", "ring/a.png", "")).toBe("/sprites/fighters/ring/a.png");
    expect(artUrl("/x/", "/otra/b.png?q=1", "v1")).toBe("/otra/b.png?q=1&v=v1");
  });
});

describe("arte cargado: respaldo por estado", () => {
  const manifest = parseManifest({ contract: 1, layers: [] })!;
  const tex = (n: number) => Array.from({ length: n }, () => ({}) as never);
  const layer = (frames: Partial<Record<FighterAnim, number>>): LoadedLayer => ({
    name: "piel",
    tint: "skin",
    frames: Object.fromEntries(Object.entries(frames).map(([k, n]) => [k, tex(n!)])),
  });

  it("sin idle el arte no sirve y se dibujan las figuras", () => {
    expect(buildFighterArt(manifest, [layer({ jab: 3 })])).toBeNull();
    expect(buildFighterArt(manifest, [])).toBeNull();
  });

  it("estados faltantes usan su respaldo o idle; las poses fijas cuentan 1 fotograma", () => {
    const art = buildFighterArt(manifest, [layer({ idle: 1, kd: 1, stagger: 1 })])!;
    expect(art.resolve("wobble").anim).toBe("stagger");
    expect(art.resolve("down_loop")).toEqual({ anim: "kd", lastFrameOnly: true });
    expect(art.resolve("uppercut").anim).toBe("idle");
    expect(art.frameCount("kd")).toBe(1);
  });

  it("spritesheet: la cantidad de fotogramas es la mayor entre capas", () => {
    const art = buildFighterArt(manifest, [layer({ idle: 4, jab: 3 }), layer({ idle: 4, jab: 2 })])!;
    expect(art.frameCount("jab")).toBe(3);
  });
});

describe("tinte por capa", () => {
  it("guantes azul para A y rojo para B; el contorno no se tiñe", () => {
    expect(layerTint("corner", "a")).toBe(0x1565c0);
    expect(layerTint("corner", "b")).toBe(0xd32f2f);
    expect(layerTint("none", "a")).toBe(0xffffff);
    expect(layerTint("trunks", "a")).not.toBe(layerTint("trunks", "b"));
  });

  it("el destello lleva el tinte hacia blanco", () => {
    expect(towardsWhite(0x1565c0, 0)).toBe(0x1565c0);
    expect(towardsWhite(0x1565c0, 1)).toBe(0xffffff);
  });
});

describe("caché versionada del service worker", () => {
  it("public/sw.js usa el token de versión, no un nombre fijo v1", () => {
    const sw = readFileSync(resolve(root, "public/sw.js"), "utf8");
    expect(sw).toContain(SW_VERSION_TOKEN);
    expect(sw).not.toMatch(/bm-static-v1|bm-dynamic-v1/);
    const stamped = stampServiceWorker(sw, "abc123-def");
    expect(stamped).not.toContain(SW_VERSION_TOKEN);
    expect(stamped).toContain('const CACHE_VERSION = "abc123-def"');
  });

  it("el hash cambia al reemplazar un archivo de arte con el mismo nombre", () => {
    const dir = mkdtempSync(join(tmpdir(), "bm-art-"));
    try {
      mkdirSync(join(dir, "sprites", "fighters"), { recursive: true });
      writeFileSync(join(dir, "sprites", "fighters", "boxer.png"), "placeholder");
      const before = hashDirs(dir, ["sprites", "audio"]);
      expect(hashDirs(dir, ["sprites", "audio"])).toBe(before);
      writeFileSync(join(dir, "sprites", "fighters", "boxer.png"), "arte final");
      expect(hashDirs(dir, ["sprites", "audio"])).not.toBe(before);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
