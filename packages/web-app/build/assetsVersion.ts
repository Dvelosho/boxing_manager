/**
 * Versions the static art for the service worker: public/sw.js serves
 * /sprites, /audio and /video cache-first, so its cache name must change
 * whenever a file there (or the app bundle) changes, or players keep the old art.
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { Plugin } from "vite";

export const SW_VERSION_TOKEN = "__BM_CACHE_VERSION__";

function filesUnder(dir: string): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...filesUnder(path));
    else out.push(path);
  }
  return out;
}

/** Short content hash of every file under `dirs` (paths and bytes). */
export function hashDirs(root: string, dirs: readonly string[]): string {
  const hash = createHash("sha256");
  for (const dir of dirs) {
    for (const file of filesUnder(resolve(root, dir))) {
      hash.update(relative(root, file).replaceAll("\\", "/"));
      hash.update("\0");
      hash.update(readFileSync(file));
      hash.update("\0");
    }
  }
  return hash.digest("hex").slice(0, 10);
}

/** Replaces the cache-version token of a service worker source. */
export function stampServiceWorker(source: string, version: string): string {
  return source.replaceAll(SW_VERSION_TOKEN, version);
}

/**
 * Build plugin: writes `<assetsVersion>-<bundleHash>` into dist/sw.js. The
 * bundle hash comes from the emitted file names, which Vite already derives
 * from their content.
 */
export function serviceWorkerVersion(assetsVersion: string): Plugin {
  let outDir = "dist";
  let bundleHash = "";
  return {
    name: "bm-sw-cache-version",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    generateBundle(_options, bundle) {
      bundleHash = createHash("sha256")
        .update(Object.keys(bundle).sort().join("\n"))
        .digest("hex")
        .slice(0, 8);
    },
    writeBundle() {
      const sw = join(outDir, "sw.js");
      if (!existsSync(sw)) return;
      writeFileSync(sw, stampServiceWorker(readFileSync(sw, "utf8"), `${assetsVersion}-${bundleHash}`));
    },
  };
}
