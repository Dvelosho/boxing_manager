/**
 * Cross-platform Functions predeploy (Windows-safe).
 *
 * Firebase `predeploy` on Windows often fails with `spawn pnpm ENOENT` when the
 * shell cannot find pnpm. This script only uses `process.execPath` (node) to:
 * 1) build sim-core, 2) clean+bundle functions, 3) assert deploy package.
 *
 * Run from repo root: `node packages/functions/scripts/predeploy.mjs`
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const functionsDir = join(scriptsDir, "..");
const simCoreDir = join(functionsDir, "..", "sim-core");
const node = process.execPath;

function run(args, cwd, label) {
  console.log(`predeploy: ${label}`);
  const result = spawnSync(node, args, {
    cwd,
    stdio: "inherit",
    env: process.env,
    shell: false,
  });
  if (result.error) {
    console.error(`predeploy: failed to spawn node for ${label}:`, result.error);
    process.exit(1);
  }
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

if (!existsSync(join(simCoreDir, "package.json"))) {
  console.error(`predeploy: missing sim-core at ${simCoreDir}`);
  process.exit(1);
}

const simCoreRequire = createRequire(join(simCoreDir, "package.json"));
let tscJs;
try {
  tscJs = simCoreRequire.resolve("typescript/lib/tsc.js");
} catch {
  console.error(
    "predeploy: cannot resolve typescript for sim-core. Run `pnpm install` from the repo root first.",
  );
  process.exit(1);
}

run([join(simCoreDir, "scripts", "clean.mjs")], simCoreDir, "sim-core clean");
run([tscJs, "-p", "tsconfig.json"], simCoreDir, "sim-core tsc");
run([join(scriptsDir, "clean.mjs")], functionsDir, "functions clean");
run([join(scriptsDir, "bundle.mjs")], functionsDir, "functions bundle");
run(
  [join(scriptsDir, "assert-deploy-package.mjs")],
  functionsDir,
  "functions assert:deploy",
);

console.log("predeploy: OK");
