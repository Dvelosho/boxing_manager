/**
 * Bundle Cloud Functions into a single ESM file so Firebase deploy does not
 * need pnpm workspace resolution for `@boxing-manager/sim-core`.
 *
 * Also writes `lib/package.json` with only real npm runtime deps (no
 * `workspace:*`). firebase.json points `functions.source` at `lib/` so Cloud
 * Build never sees the monorepo package.json.
 *
 * sim-core is resolved via an esbuild plugin (not package.json), so even the
 * monorepo package.json stays free of `workspace:` for safer mistaken uploads.
 *
 * Use fileURLToPath so Windows gets `C:\...` paths, not `/C:/...` from URL.pathname.
 */
import * as esbuild from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const pkgDir = join(scriptsDir, "..");
const libDir = join(pkgDir, "lib");
const simCoreDir = join(pkgDir, "..", "sim-core");
const entryPoint = join(pkgDir, "src", "index.ts");
const outfile = join(libDir, "index.js");
const sourcePkgPath = join(pkgDir, "package.json");
const deployPkgPath = join(libDir, "package.json");
const simCorePkg = JSON.parse(
  readFileSync(join(simCoreDir, "package.json"), "utf8"),
);

/** Map `@boxing-manager/sim-core[/subpath]` → sim-core package export file. */
function simCorePlugin() {
  const prefix = "@boxing-manager/sim-core";
  return {
    name: "boxing-sim-core",
    setup(build) {
      build.onResolve({ filter: /^@boxing-manager\/sim-core(?:\/.*)?$/ }, (args) => {
        const subpath =
          args.path === prefix ? "." : `./${args.path.slice(prefix.length + 1)}`;
        const entry = simCorePkg.exports?.[subpath];
        if (!entry) {
          throw new Error(
            `No export "${subpath}" in @boxing-manager/sim-core (from ${args.path})`,
          );
        }
        const rel =
          typeof entry === "string"
            ? entry
            : entry.import || entry.default || entry.require;
        if (typeof rel !== "string") {
          throw new Error(`Cannot resolve export "${subpath}" for ${args.path}`);
        }
        return { path: join(simCoreDir, rel) };
      });
    },
  };
}

mkdirSync(libDir, { recursive: true });

await esbuild.build({
  entryPoints: [entryPoint],
  outfile,
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  sourcemap: true,
  plugins: [simCorePlugin()],
  // Keep the Functions / Admin SDKs external (provided at runtime / in package.json).
  external: [
    "firebase-admin",
    "firebase-admin/*",
    "firebase-functions",
    "firebase-functions/*",
  ],
  logLevel: "info",
});

const sourcePkg = JSON.parse(readFileSync(sourcePkgPath, "utf8"));
const runtimeDeps = { ...(sourcePkg.dependencies ?? {}) };
for (const [name, version] of Object.entries(runtimeDeps)) {
  if (typeof version === "string" && version.includes("workspace:")) {
    throw new Error(
      `Runtime dependency "${name}" uses unsupported protocol "${version}". ` +
        "Bundle it with esbuild or replace it with a real npm version before deploy.",
    );
  }
}

const deployPkg = {
  name: sourcePkg.name,
  version: sourcePkg.version,
  private: true,
  type: "module",
  main: "./index.js",
  engines: sourcePkg.engines,
  dependencies: runtimeDeps,
};

const deployRaw = `${JSON.stringify(deployPkg, null, 2)}\n`;
if (deployRaw.includes("workspace:")) {
  throw new Error("Refusing to write lib/package.json containing workspace:");
}
writeFileSync(deployPkgPath, deployRaw, "utf8");
console.log(`Wrote deploy package.json → ${deployPkgPath}`);
