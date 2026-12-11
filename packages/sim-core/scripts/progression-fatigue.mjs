/**
 * Progression pace with training fatigue: game days a new boxer needs to get
 * all three base stats to 70 / 80 / 90 with different weekly rhythms.
 *
 * Every day runs through runTrainingPlan (same rules as the game: fatigue,
 * rest bonus, seeded overtraining injuries, aging every 30 days). Each session
 * trains the lowest stat (pesas → fuerza, cuerda → agilidad, cardio →
 * vitalidad). "Sin fatiga" replays the old rules for comparison.
 *
 * Usage (after `pnpm --filter @boxing-manager/sim-core build`):
 *   node scripts/progression-fatigue.mjs [--days 420] [--seeds 20] [--start 45] [--age 22]
 * 420 days ≈ 14 game years: a 22-year-old reaches 36 (veterano), where the
 * birthday penalties start taking stats away, so the peak lands around there.
 * Tune the constants in data/fatigue.json and rerun.
 */
import { addDays, runTrainingPlan, sessionCost } from "../dist/training.js";
import { createFighterProfile } from "../dist/unlocks.js";

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
}

const HORIZON = arg("days", 420);
const SEEDS = arg("seeds", 20);
const START_STAT = arg("start", 45);
const START_AGE = arg("age", 22);
const THRESHOLDS = [70, 80, 90];
const START_DATE = "2026-01-01";

const SESSION_FOR = { fuerza: "pesas", agilidad: "cuerda", vitalidad: "cardio" };

function lowestStatSession(stats, taken) {
  const order = Object.keys(SESSION_FOR)
    .filter((k) => !taken.includes(SESSION_FOR[k]))
    .sort((a, b) => stats[a] - stats[b]);
  return SESSION_FOR[order[0]];
}

/** Pattern chars: "1"/"2" sessions, "D" explicit rest, "-" nothing scheduled. */
function daySessions(code, stats) {
  if (code === "D") return [{ type: "descanso" }];
  if (code === "-") return [];
  const out = [];
  for (let i = 0; i < Number(code); i++) {
    out.push({ type: lowestStatSession(stats, out.map((s) => s.type)) });
  }
  return out;
}

function simulate(pattern, { fatigue = true, seed = 0 } = {}) {
  let profile = createFighterProfile({
    baseStats: { fuerza: START_STAT, agilidad: START_STAT, vitalidad: START_STAT },
    age: START_AGE,
  });
  let restedOn = null;
  let injuredUntil = null;
  let injuries = 0;
  let sessions = 0;
  let money = 0;
  let fatigueSum = 0;
  const reached = {};
  let peak = { value: START_STAT, day: 0 };
  for (let day = 0; day < HORIZON; day++) {
    const date = addDays(START_DATE, day);
    const code = pattern[day % pattern.length];
    const hurt = injuredUntil && date < injuredUntil;
    const sessionsToday = hurt ? [] : daySessions(code, profile.baseStats);
    if (!fatigue) profile = { ...profile, fatigue: 0 };
    const res = runTrainingPlan(profile, [{ sessions: sessionsToday }], {
      startDate: date,
      fatigue: fatigue
        ? { boxerId: `analisis-${seed}`, restedOn, closeLastDay: true }
        : { closeLastDay: true },
    });
    if (!res.ok) throw new Error(`${pattern} día ${day}: ${res.reason}`);
    profile = res.profile;
    restedOn = fatigue && res.report.rested ? addDays(date, 1) : null;
    if (res.report.injury) {
      injuries += 1;
      injuredUntil = res.report.injury.untilDate;
    }
    sessions += res.report.sessionsDone;
    money += sessionsToday.reduce((m, s) => m + sessionCost(s), 0);
    fatigueSum += profile.fatigue ?? 0;
    const min = Math.min(...Object.values(profile.baseStats));
    if (min > peak.value) peak = { value: min, day: day + 1 };
    for (const t of THRESHOLDS) {
      if (reached[t] === undefined && min >= t) reached[t] = day + 1;
    }
  }
  return {
    reached,
    peak,
    injuries,
    sessions,
    money,
    avgFatigue: fatigueSum / HORIZON,
  };
}

function averaged(pattern, opts) {
  const runs = Array.from({ length: opts.fatigue === false ? 1 : SEEDS }, (_, seed) =>
    simulate(pattern, { ...opts, seed }),
  );
  const avg = (f) => runs.reduce((s, r) => s + f(r), 0) / runs.length;
  const reached = {};
  for (const t of THRESHOLDS) {
    const hits = runs.map((r) => r.reached[t]).filter((d) => d !== undefined);
    reached[t] = hits.length === runs.length ? Math.round(hits.reduce((a, b) => a + b, 0) / hits.length) : null;
  }
  return {
    reached,
    peak: avg((r) => r.peak.value),
    peakDay: Math.round(avg((r) => r.peak.day)),
    injuries: avg((r) => r.injuries),
    sessions: Math.round(avg((r) => r.sessions)),
    money: Math.round(avg((r) => r.money)),
    avgFatigue: avg((r) => r.avgFatigue),
  };
}

/** Every rhythm of length 1–5 made of 1, 2 and D (at least one training day). */
function candidatePatterns() {
  const out = new Set();
  const grow = (p) => {
    if (p.length > 0 && /[12]/.test(p)) out.add(p);
    if (p.length === 5) return;
    for (const c of ["1", "2", "D"]) grow(p + c);
  };
  grow("");
  return [...out];
}

const LABELS = {
  "1": "1 sesión/día, sin descanso",
  "2": "2 sesiones/día, sin descanso",
  "2-": "2 sesiones día por medio (sin programar)",
  "2D": "2 sesiones + descanso, alternado",
  "22D": "2-2-descanso",
  "222D": "2-2-2-descanso",
  "2222D": "2-2-2-2-descanso",
};

const fixed = Object.keys(LABELS);
const results = fixed.map((p) => ({ pattern: p, label: LABELS[p], ...averaged(p, {}) }));

// Optimal rest: fastest to 80 among all short rhythms (one seed to keep it quick, then averaged).
const search = candidatePatterns()
  .map((p) => ({ p, r: simulate(p, { seed: 0 }) }))
  .filter((x) => x.r.reached[80] !== undefined)
  .sort((a, b) => a.r.reached[80] - b.r.reached[80] || a.r.money - b.r.money);
const best = search[0];
if (best && !fixed.includes(best.p)) {
  results.push({ pattern: best.p, label: `Óptimo (${best.p.split("").join("-")})`, ...averaged(best.p, {}) });
}
const old = ["1", "2"].map((p) => ({
  pattern: p,
  label: `${LABELS[p]} — reglas viejas (sin fatiga)`,
  ...averaged(p, { fatigue: false }),
}));

const top = search.slice(0, 5).map(({ p, r }) => `| ${p.split("").join("-")} | ${r.reached[70] ?? "nunca"} | ${r.reached[80]} | ${r.reached[90] ?? "nunca"} | ${r.sessions} | ${r.money} | ${r.injuries} |`);

const day = (d) => (d === null ? "nunca" : String(d));
const num = (n, digits = 1) => n.toFixed(digits).replace(".", ",");
const lines = [
  `Boxeador nuevo: FUE/AGI/VIT ${START_STAT}, ${START_AGE} años; horizonte ${HORIZON} días de juego; ${SEEDS} semillas de lesión.`,
  "",
  "| Ritmo | Días a 70 | Días a 80 | Días a 90 | Pico (stat mínima) | Día del pico | Sesiones | Costo | Lesiones | Fatiga media |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...[...results, ...old].map(
    (r) =>
      `| ${r.label} | ${day(r.reached[70])} | ${day(r.reached[80])} | ${day(r.reached[90])} | ${num(r.peak)} | ${r.peakDay} | ${r.sessions} | ${r.money} | ${num(r.injuries)} | ${old.includes(r) ? "—" : num(r.avgFatigue)} |`,
  ),
  "",
  "Ritmos más rápidos a 80 (búsqueda entre todos los ciclos de 1 a 5 días con 1, 2 y D; semilla 0):",
  "",
  "| Ciclo | Días a 70 | Días a 80 | Días a 90 | Sesiones | Costo | Lesiones |",
  "|---|---|---|---|---|---|---|",
  ...(top.length ? top : ["| (ningún ciclo llega a 80) | | | | | | |"]),
];
console.log(lines.join("\n"));
