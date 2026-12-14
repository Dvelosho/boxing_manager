/**
 * Analysis-only: measure how catalog guard ids and active-guardia slot mix
 * change win %. Does not modify the engine. Run:
 *   node packages/sim-core/scripts/guard-analysis.mjs
 */
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Prefer built dist; fall back to tsx if needed via dynamic import of package.
const { simulateBout, monteCarloWinRate, createRng, ENGINE_VERSION } =
  await import("../dist/index.js").catch(async () => {
    // Build not present — use tsx register path via package entry after build.
    throw new Error("Run `pnpm --filter @boxing-manager/sim-core build` first");
  });

const guardsJson = require("../data/guards.json");
const GUARDS = Object.keys(guardsJson.guards);

const STYLES = ["estilista", "fajador", "contragolpeador"];
const LEVELS = {
  novice: { fuerza: 45, agilidad: 45, vitalidad: 45, skill: 35 },
  mid: { fuerza: 60, agilidad: 58, vitalidad: 58, skill: 55 },
  elite: { fuerza: 78, agilidad: 72, vitalidad: 75, skill: 80 },
};

function plan(guardia, slots = {}) {
  return {
    postura: "orthodox",
    guardia,
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
    slot4: "uppercut",
    slot5: "esquiva",
    slot6: null,
    slot7: null,
    combo: null,
    tactica: "normal",
    pct1: 25,
    pct2: 25,
    pct3: 25,
    pct4: 25,
    pct5: 50,
    pct6: 50,
    ...slots,
  };
}

function fighter(style, level, plans) {
  const L = LEVELS[level];
  return {
    primaries: { fuerza: L.fuerza, agilidad: L.agilidad, vitalidad: L.vitalidad },
    style,
    skills: {
      jab: L.skill,
      cross: L.skill,
      hook: L.skill,
      uppercut: L.skill,
      esquiva: L.skill,
      guardia: L.skill,
    },
    combosSkill: Math.round(L.skill * 0.6),
    learnedCombos: [],
    plans,
  };
}

function pct(n) {
  return Math.round(n * 1000) / 10; // one decimal percent points from 0-1 rate
}

function fingerprint(result) {
  const dmg = result.roundStats.reduce(
    (s, r) => s + r.fighter1.damageDealt + r.fighter2.damageDealt,
    0,
  );
  return `${result.winner}|${result.method}|${Math.round(dmg * 100) / 100}`;
}

const SAMPLES = Number(process.env.GUARD_SIMS ?? 120);
const MASTER = Number(process.env.GUARD_SEED ?? 0x6a4d11ce);
const ROUNDS = 3;

console.log(`ENGINE_VERSION=${ENGINE_VERSION} samples=${SAMPLES} seed=0x${MASTER.toString(16)}`);

// --- A) Catalog guard id sweep: same everything else ---
console.log("\n## A) Catalog guardia id (expect ~0 delta)");
const catalogRows = [];
for (const level of Object.keys(LEVELS)) {
  for (const style of STYLES) {
    const rivalStyle = style === "estilista" ? "fajador" : "estilista";
    const baseGuard = "media";
    const baseline = monteCarloWinRate(
      {
        rounds: ROUNDS,
        seed: MASTER,
        fighter1: fighter(style, level, [plan(baseGuard)]),
        fighter2: fighter(rivalStyle, level, [plan("alta")]),
      },
      SAMPLES,
    );
    for (const guard of GUARDS) {
      const mc = monteCarloWinRate(
        {
          rounds: ROUNDS,
          seed: MASTER,
          fighter1: fighter(style, level, [plan(guard)]),
          fighter2: fighter(rivalStyle, level, [plan("alta")]),
        },
        SAMPLES,
      );
      const deltaPp = pct(mc.winRate1) - pct(baseline.winRate1);
      catalogRows.push({
        level,
        style,
        guard,
        winPct: pct(mc.winRate1),
        basePct: pct(baseline.winRate1),
        deltaPp,
      });
    }
  }
}

const byGuard = {};
for (const g of GUARDS) {
  const rows = catalogRows.filter((r) => r.guard === g);
  const avgDelta =
    rows.reduce((s, r) => s + r.deltaPp, 0) / Math.max(1, rows.length);
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.deltaPp)));
  byGuard[g] = { avgDeltaPp: Math.round(avgDelta * 10) / 10, maxAbsDeltaPp: maxAbs };
}
console.log(JSON.stringify(byGuard, null, 2));

// Same-seed fingerprint identity across all guards
const seedCheck = 424242;
const fps = GUARDS.map((g) =>
  fingerprint(
    simulateBout({
      rounds: ROUNDS,
      seed: seedCheck,
      fighter1: fighter("estilista", "mid", [plan(g)]),
      fighter2: fighter("fajador", "mid", [plan("alta")]),
    }),
  ),
);
const uniqueFp = new Set(fps);
console.log(
  `same-seed fingerprints across ${GUARDS.length} guards: ${uniqueFp.size} unique (1 = null effect)`,
);

// --- B) Active guardia slot mix ---
console.log("\n## B) Slot mix with acción guardia (behavior that actually matters)");
const mixes = [
  { id: "0_guardia", slots: { slot5: "esquiva", slot6: null } },
  { id: "1_guardia", slots: { slot5: "guardia", slot6: "esquiva", pct5: 40, pct6: 60 } },
  {
    id: "2_guardia",
    slots: {
      slot4: "guardia",
      slot5: "guardia",
      slot6: "esquiva",
      pct1: 20,
      pct2: 20,
      pct3: 20,
      pct4: 20,
      pct5: 50,
      pct6: 50,
    },
  },
  {
    id: "heavy_guardia",
    slots: {
      slot1: "jab",
      slot2: "guardia",
      slot3: "guardia",
      slot4: "guardia",
      slot5: "guardia",
      slot6: "esquiva",
      pct1: 15,
      pct2: 25,
      pct3: 25,
      pct4: 20,
      pct5: 60,
      pct6: 40,
    },
  },
];

const mixRows = [];
for (const level of ["novice", "mid", "elite"]) {
  for (const style of STYLES) {
    const rivalStyle = "fajador";
    const base = monteCarloWinRate(
      {
        rounds: ROUNDS,
        seed: MASTER ^ 0x1111,
        fighter1: fighter(style, level, [plan("alta", mixes[0].slots)]),
        fighter2: fighter(rivalStyle, level, [
          plan("alta", {
            slot1: "hook",
            slot2: "uppercut",
            slot3: "cross",
            slot4: "jab",
            slot5: "esquiva",
          }),
        ]),
      },
      SAMPLES,
    );
    for (const mix of mixes) {
      const mc = monteCarloWinRate(
        {
          rounds: ROUNDS,
          seed: MASTER ^ 0x1111,
          fighter1: fighter(style, level, [plan("alta", mix.slots)]),
          fighter2: fighter(rivalStyle, level, [
            plan("alta", {
              slot1: "hook",
              slot2: "uppercut",
              slot3: "cross",
              slot4: "jab",
              slot5: "esquiva",
            }),
          ]),
        },
        SAMPLES,
      );
      mixRows.push({
        level,
        style,
        mix: mix.id,
        winPct: pct(mc.winRate1),
        basePct: pct(base.winRate1),
        deltaPp: Math.round((pct(mc.winRate1) - pct(base.winRate1)) * 10) / 10,
      });
    }
  }
}

const mixSummary = {};
for (const mix of mixes) {
  const rows = mixRows.filter((r) => r.mix === mix.id);
  const avg = rows.reduce((s, r) => s + r.deltaPp, 0) / rows.length;
  mixSummary[mix.id] = {
    avgDeltaPpVsNoGuard: Math.round(avg * 10) / 10,
    min: Math.min(...rows.map((r) => r.deltaPp)),
    max: Math.max(...rows.map((r) => r.deltaPp)),
  };
}
console.log(JSON.stringify(mixSummary, null, 2));

// --- C) "Correct" catalog guard vs rival style (still expect ~0) ---
console.log("\n## C) Catalog guard 'matchup' vs rival style (still catalog-only)");
const styleGuardPref = {
  estilista: ["larga", "alta"],
  fajador: ["philly_shell", "cruzada"],
  contragolpeador: ["peek_a_boo", "alta"],
};
const matchupRows = [];
for (const style of STYLES) {
  for (const rival of STYLES) {
    if (style === rival) continue;
    const correct = styleGuardPref[style][0];
    const wrong = styleGuardPref[rival][0];
    const c = monteCarloWinRate(
      {
        rounds: ROUNDS,
        seed: MASTER ^ 0x2222,
        fighter1: fighter(style, "mid", [plan(correct)]),
        fighter2: fighter(rival, "mid", [plan("media")]),
      },
      SAMPLES,
    );
    const w = monteCarloWinRate(
      {
        rounds: ROUNDS,
        seed: MASTER ^ 0x2222,
        fighter1: fighter(style, "mid", [plan(wrong)]),
        fighter2: fighter(rival, "mid", [plan("media")]),
      },
      SAMPLES,
    );
    matchupRows.push({
      style,
      rival,
      correct,
      wrong,
      correctPct: pct(c.winRate1),
      wrongPct: pct(w.winRate1),
      deltaPp: Math.round((pct(c.winRate1) - pct(w.winRate1)) * 10) / 10,
    });
  }
}
console.log(JSON.stringify(matchupRows, null, 2));

// Emit machine-readable blob for the markdown report
const out = {
  engineVersion: ENGINE_VERSION,
  samples: SAMPLES,
  masterSeed: MASTER,
  catalogByGuard: byGuard,
  catalogUniqueFingerprints: uniqueFp.size,
  slotMixSummary: mixSummary,
  styleGuardMatchup: matchupRows,
  catalogSampleRows: catalogRows.slice(0, 24),
  mixSampleRows: mixRows.slice(0, 24),
};
console.log("\n## JSON");
console.log(JSON.stringify(out));
