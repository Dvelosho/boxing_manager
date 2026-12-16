/**
 * Bundle Cloud Functions into a single ESM file so Firebase deploy does not
 * need pnpm workspace resolution for `@boxing-manager/sim-core`.
 *
 * Use fileURLToPath so Windows gets `C:\...` paths, not `/C:/...` from URL.pathname.
 */
import * as esbuild from "esbuild";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const libDir = join(scriptsDir, "..", "lib");
const entryPoint = join(scriptsDir, "..", "src", "index.ts");
const outfile = join(libDir, "index.js");

mkdirSync(libDir, { recursive: true });

await esbuild.build({
  entryPoints: [entryPoint],
  outfile,
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  // Keep the Functions / Admin SDKs external (provided at runtime / in package.json).
  external: [
    "firebase-admin",
    "firebase-admin/*",
    "firebase-functions",
    "firebase-functions/*",
  ],
  logLevel: "info",
});
