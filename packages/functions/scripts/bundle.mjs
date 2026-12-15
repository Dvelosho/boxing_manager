/**
 * Bundle Cloud Functions into a single ESM file so Firebase deploy does not
 * need pnpm workspace resolution for `@boxing-manager/sim-core`.
 */
import * as esbuild from "esbuild";
import { mkdirSync } from "node:fs";

mkdirSync(new URL("../lib", import.meta.url), { recursive: true });

await esbuild.build({
  entryPoints: [new URL("../src/index.ts", import.meta.url).pathname],
  outfile: new URL("../lib/index.js", import.meta.url).pathname,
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
