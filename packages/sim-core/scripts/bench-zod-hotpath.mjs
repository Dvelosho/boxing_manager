/**
 * Isolate Zod parse cost vs simulateMatch body for one bout setup.
 */
import { performance } from "node:perf_hooks";
import { MatchConfigSchema, RoundPlanSchema } from "../dist/types.js";
import { simulateMatch } from "../dist/match.js";
import { initFighterState } from "../dist/stats.js";

const N = 2000;
const rounds = 3;

const rawPlan = {
  postura: "orthodox",
  guardia: "alta",
  slot1: "jab",
  slot2: "cross",
  slot3: "hook",
};

const fullPlan = RoundPlanSchema.parse({
  ...rawPlan,
  slot4: null,
  slot5: "esquiva",
  slot6: "guardia",
  slot7: null,
  combo: null,
  tactica: "normal",
});

const config = MatchConfigSchema.parse({ rounds, seed: 1 });
const plans = Array.from({ length: rounds }, () => ({
  plan1: fullPlan,
  plan2: { ...fullPlan, guardia: "philly_shell", slot1: "hook" },
}));

const primaries = { fuerza: 55, agilidad: 50, vitalidad: 55 };
function fighters() {
  return {
    fighter1: initFighterState(primaries, "estilista", "orthodox", "alta", "fighter1", {
      skills: { jab: 50, cross: 50 },
      combosSkill: 10,
      learnedCombos: [],
    }),
    fighter2: initFighterState(
      { fuerza: 72, agilidad: 52, vitalidad: 60 },
      "fajador",
      "orthodox",
      "philly_shell",
      "fighter2",
      {
        skills: { jab: 55, hook: 48 },
        combosSkill: 40,
        learnedCombos: [],
      },
    ),
    vitals: true,
  };
}

// Warm
for (let i = 0; i < 50; i++) {
  RoundPlanSchema.parse(rawPlan);
  MatchConfigSchema.parse({ rounds, seed: i });
  simulateMatch(config, plans, i, fighters());
}

let t0 = performance.now();
for (let i = 0; i < N; i++) {
  MatchConfigSchema.parse({ rounds, seed: i });
  for (let r = 0; r < rounds; r++) {
    RoundPlanSchema.parse(rawPlan);
    RoundPlanSchema.parse({ ...rawPlan, guardia: "philly_shell", slot1: "hook" });
  }
}
let t1 = performance.now();
const zodMs = t1 - t0;

t0 = performance.now();
for (let i = 0; i < N; i++) {
  simulateMatch(config, plans, i, fighters());
}
t1 = performance.now();
const simMs = t1 - t0;

console.log(
  JSON.stringify(
    {
      N,
      rounds,
      zodParsesPerBout: 1 + rounds * 2,
      zodTotalMs: Number(zodMs.toFixed(2)),
      zodMsPerBout: Number((zodMs / N).toFixed(4)),
      simTotalMs: Number(simMs.toFixed(2)),
      simMsPerBout: Number((simMs / N).toFixed(4)),
      zodShareOfSimPct: Number(((zodMs / simMs) * 100).toFixed(1)),
    },
    null,
    2,
  ),
);
