import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runBalanceTests } from "./runBalanceTests.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(here, "..", "output");
mkdirSync(outDir, { recursive: true });
const csvPath = path.join(outDir, "balance-report.csv");

const masterSeed = Number(process.env.BALANCE_SEED ?? 0xba1a11ce);
const totalSims = Number(process.env.BALANCE_SIMS ?? 10_000);

const report = runBalanceTests({
  totalSims,
  masterSeed,
  rounds: 3,
  csvPath,
});

console.log(`Balance harness complete — ${report.totalSims} sims`);
console.log(
  `Methods: KO=${(report.rates.ko * 100).toFixed(1)}% TKO=${(report.rates.tko * 100).toFixed(1)}% decision=${(report.rates.decision * 100).toFixed(1)}%`,
);
console.log("Winrate by style:", report.winrateByStyle);
console.log(`CSV → ${csvPath}`);
