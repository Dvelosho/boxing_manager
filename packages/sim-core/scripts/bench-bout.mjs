/**
 * Headless bout benchmark: ms per fight + deterministic fingerprint.
 * Usage: node scripts/bench-bout.mjs [iterations=500] [rounds=3]
 */
import { createHash } from "node:crypto";
import { simulateBout } from "../dist/bout.js";

const iterations = Number(process.argv[2] ?? 500);
const rounds = Number(process.argv[3] ?? 3);

function plan(guardia = "alta", slot1 = "jab") {
  return {
    postura: "orthodox",
    guardia,
    slot1,
    slot2: "cross",
    slot3: "hook",
    slot4: null,
    slot5: "esquiva",
    slot6: "guardia",
    slot7: null,
    combo: null,
    tactica: "normal",
  };
}

const fighter1 = {
  primaries: { fuerza: 55, agilidad: 50, vitalidad: 55 },
  style: "estilista",
  skills: { jab: 50, cross: 50, hook: 48, esquiva: 45, guardia: 50 },
  combosSkill: 40,
  learnedCombos: ["jab_cross"],
  plans: [plan("alta", "jab")],
};

const fighter2 = {
  primaries: { fuerza: 72, agilidad: 52, vitalidad: 60 },
  style: "fajador",
  skills: { jab: 55, cross: 50, hook: 48, uppercut: 42, clinch: 50 },
  combosSkill: 40,
  learnedCombos: [],
  plans: [plan("philly_shell", "hook")],
};

function fingerprint(result) {
  return createHash("sha256")
    .update(
      JSON.stringify({
        winner: result.winner,
        method: result.method,
        total1: result.total1,
        total2: result.total2,
        events: result.eventLog.map((e) => [e.type, e.tick, e.actor, e.target]),
        f1: { hp: result.fighter1.hp, energy: result.fighter1.energy },
        f2: { hp: result.fighter2.hp, energy: result.fighter2.energy },
      }),
    )
    .digest("hex")
    .slice(0, 16);
}

// Warmup
for (let i = 0; i < 20; i++) {
  simulateBout({ rounds, seed: 1000 + i, fighter1, fighter2 });
}

const seeds = Array.from({ length: iterations }, (_, i) => 42 + i);
const fps = [];
let events = 0;

const t0 = performance.now();
for (const seed of seeds) {
  const r = simulateBout({ rounds, seed, fighter1, fighter2 });
  events += r.eventLog.length;
  fps.push(fingerprint(r));
}
const t1 = performance.now();

const elapsed = t1 - t0;
const msPerFight = elapsed / iterations;
const fightsPerSec = (iterations / elapsed) * 1000;
const fpHash = createHash("sha256").update(fps.join(",")).digest("hex").slice(0, 16);

console.log(
  JSON.stringify(
    {
      iterations,
      rounds,
      elapsedMs: Number(elapsed.toFixed(2)),
      msPerFight: Number(msPerFight.toFixed(4)),
      fightsPerSec: Number(fightsPerSec.toFixed(1)),
      avgEvents: Number((events / iterations).toFixed(1)),
      fingerprintBundle: fpHash,
      sampleFingerprints: fps.slice(0, 5),
    },
    null,
    2,
  ),
);
