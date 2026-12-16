/**
 * Fail closed before Firebase uploads Functions source if the deploy
 * package.json still contains pnpm `workspace:` protocol (Cloud Build uses npm).
 */
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const pkgDir = join(scriptsDir, "..");
const repoRoot = join(pkgDir, "..", "..");
const libPkgPath = join(pkgDir, "lib", "package.json");
const libIndexPath = join(pkgDir, "lib", "index.js");
const firebaseJsonPath = join(repoRoot, "firebase.json");
const sourcePkgPath = join(pkgDir, "package.json");

function fail(message) {
  console.error(`assert-deploy-package: ${message}`);
  process.exit(1);
}

function assertNoWorkspace(label, text) {
  if (text.includes("workspace:")) {
    fail(`${label} contains unsupported "workspace:" protocol for Cloud Build/npm.`);
  }
}

if (!existsSync(libIndexPath)) {
  fail(`Missing ${libIndexPath}. Run the functions build before deploy.`);
}
if (!existsSync(libPkgPath)) {
  fail(`Missing ${libPkgPath}. bundle.mjs must write a clean deploy package.json.`);
}

const libPkgRaw = readFileSync(libPkgPath, "utf8");
assertNoWorkspace("packages/functions/lib/package.json", libPkgRaw);

let libPkg;
try {
  libPkg = JSON.parse(libPkgRaw);
} catch {
  fail("packages/functions/lib/package.json is not valid JSON.");
}

const allDeps = {
  ...(libPkg.dependencies ?? {}),
  ...(libPkg.devDependencies ?? {}),
  ...(libPkg.optionalDependencies ?? {}),
  ...(libPkg.peerDependencies ?? {}),
};
for (const [name, version] of Object.entries(allDeps)) {
  if (typeof version === "string" && version.includes("workspace:")) {
    fail(`Deploy dependency "${name}" is "${version}" (workspace protocol).`);
  }
}

if (libPkg.main !== "./index.js") {
  fail(`lib/package.json main must be "./index.js" (got ${JSON.stringify(libPkg.main)}).`);
}

const sourcePkgRaw = readFileSync(sourcePkgPath, "utf8");
assertNoWorkspace("packages/functions/package.json", sourcePkgRaw);

const firebase = JSON.parse(readFileSync(firebaseJsonPath, "utf8"));
const fnConfigs = Array.isArray(firebase.functions)
  ? firebase.functions
  : firebase.functions
    ? [firebase.functions]
    : [];
const sources = fnConfigs.map((c) => c?.source).filter(Boolean);
if (!sources.includes("packages/functions/lib")) {
  fail(
    `firebase.json functions.source must be "packages/functions/lib" (got ${JSON.stringify(sources)}).`,
  );
}

console.log("assert-deploy-package: OK (no workspace:; source=packages/functions/lib)");
