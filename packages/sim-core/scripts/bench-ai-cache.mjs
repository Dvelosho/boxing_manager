/**
 * Rough DecisionEngine hot-path cost: resolveId + chooseAction + chooseCombo.
 */
import { DecisionEngine } from "../dist/ai.js";
import { createRng } from "../dist/rng.js";
import { initFighterState } from "../dist/stats.js";
import { getPhase, getPhaseModifiers } from "../dist/phase.js";

const plan = {
  postura: "orthodox",
  guardia: "alta",
  slot1: "jab",
  slot2: "cross",
  slot3: "hook",
  slot4: null,
  slot5: "esquiva",
  slot6: "guardia",
  slot7: null,
  combo: "jab_cross",
  tactica: "normal",
};

const f1 = initFighterState(
  { fuerza: 55, agilidad: 50, vitalidad: 55 },
  "estilista",
  "orthodox",
  "alta",
  "a",
  {
    skills: { jab: 50, cross: 50, hook: 48, esquiva: 45, guardia: 50 },
    combosSkill: 60,
    learnedCombos: ["jab_cross", "jab_jab_cross"],
  },
);
f1.ritmo = 8;
f1.energy = f1.energyMax * 0.9;

const f2 = initFighterState(
  { fuerza: 72, agilidad: 52, vitalidad: 60 },
  "fajador",
  "orthodox",
  "philly_shell",
  "b",
  {
    skills: { jab: 55, hook: 48 },
    combosSkill: 40,
    learnedCombos: [],
  },
);

const N = 200_000;
const engine = new DecisionEngine(f1, plan, createRng(1));
const ticksPerRound = 300;

// Warm
for (let i = 0; i < 1000; i++) {
  const tick = i % ticksPerRound;
  const phase = getPhase(tick);
  engine.chooseAction({
    opponent: f2,
    tick,
    ticksPerRound,
    distance: "mid",
    phase,
  });
  engine.chooseCombo({
    opponent: f2,
    tick,
    ticksPerRound,
    distance: "mid",
    phase,
  });
}

const t0 = performance.now();
for (let i = 0; i < N; i++) {
  const tick = i % ticksPerRound;
  const phase = getPhase(tick);
  engine.chooseAction({
    opponent: f2,
    tick,
    ticksPerRound,
    distance: "mid",
    phase,
  });
}
const tAction = performance.now() - t0;

const t1 = performance.now();
for (let i = 0; i < N; i++) {
  const tick = i % ticksPerRound;
  const phase = getPhase(tick);
  engine.chooseCombo({
    opponent: f2,
    tick,
    ticksPerRound,
    distance: "mid",
    phase,
  });
}
const tCombo = performance.now() - t1;

console.log(
  JSON.stringify(
    {
      N,
      chooseActionUs: Number(((tAction / N) * 1000).toFixed(3)),
      chooseComboUs: Number(((tCombo / N) * 1000).toFixed(3)),
      chooseActionTotalMs: Number(tAction.toFixed(2)),
      chooseComboTotalMs: Number(tCombo.toFixed(2)),
    },
    null,
    2,
  ),
);
