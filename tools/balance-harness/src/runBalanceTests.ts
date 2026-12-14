import {
  createRng,
  simulateMatch,
  type MatchConfig,
  type MatchRoundPlans,
  type RoundPlan,
  type SimulateMatchResult,
} from "@boxing-manager/sim-core";
import { rowsToCsv, writeCsv, type CsvRow } from "./csv.js";
import { stableHash } from "./hash.js";

export const STYLES = ["estilista", "fajador", "contragolpeador"] as const;
export type StyleId = (typeof STYLES)[number];

export type StylePair = { style1: StyleId; style2: StyleId };

export type MatchupMetrics = {
  style1: StyleId;
  style2: StyleId;
  sims: number;
  wins1: number;
  wins2: number;
  draws: number;
  ko: number;
  tko: number;
  decision: number;
  /** Sum of rounds played (for avgRound). */
  totalRounds: number;
  totalActions: number;
  totalPunchesThrown: number;
  totalPunchesLanded: number;
  totalDamage: number;
};

export type BalanceReport = {
  totalSims: number;
  masterSeed: number;
  matchups: MatchupMetrics[];
  csvRows: CsvRow[];
  /** Aggregated method rates across all sims. */
  rates: {
    ko: number;
    tko: number;
    decision: number;
  };
  winrateByStyle: Record<string, number>;
};

export type RunBalanceOptions = {
  /** Total simulations across all style pairs (default 10_000). */
  totalSims?: number;
  /** Master seed — all per-match seeds derived via mulberry32 (no Math.random). */
  masterSeed?: number;
  rounds?: number;
  /** Optional path to write CSV. */
  csvPath?: string;
};

/**
 * Catalog guards swept by the balance gate so style WR does not depend on a
 * single hardcoded `media` plan (ENGINE_VERSION 5).
 */
export const BALANCE_GUARDS = [
  "alta",
  "media",
  "philly_shell",
  "peek_a_boo",
  "cruzada",
  "larga",
] as const;

function adaptivePlan(guardia: string): RoundPlan {
  return {
    postura: "orthodox",
    guardia,
    slot1: "adaptativo",
    slot2: "adaptativo",
    slot3: "adaptativo",
    slot4: null,
    slot5: null,
    slot6: null,
    slot7: null,
    combo: null,
    tactica: "normal",
  };
}

function plansForRounds(
  rounds: number,
  guard1: string,
  guard2: string,
): MatchRoundPlans[] {
  const p1 = adaptivePlan(guard1);
  const p2 = adaptivePlan(guard2);
  return Array.from({ length: rounds }, () => ({ plan1: p1, plan2: p2 }));
}

/** Deterministic guard pick from the fight seed (stable across re-runs). */
export function guardFromSeed(seed: number, seat: 0 | 1): string {
  const n = BALANCE_GUARDS.length;
  const idx = seat === 0 ? seed % n : (seed >>> 8) % n;
  return BALANCE_GUARDS[((idx % n) + n) % n]!;
}

/** All ordered style pairs (including mirrors). */
export function allStylePairs(): StylePair[] {
  const pairs: StylePair[] = [];
  for (const a of STYLES) {
    for (const b of STYLES) {
      pairs.push({ style1: a, style2: b });
    }
  }
  return pairs;
}

function emptyMetrics(pair: StylePair): MatchupMetrics {
  return {
    style1: pair.style1,
    style2: pair.style2,
    sims: 0,
    wins1: 0,
    wins2: 0,
    draws: 0,
    ko: 0,
    tko: 0,
    decision: 0,
    totalRounds: 0,
    totalActions: 0,
    totalPunchesThrown: 0,
    totalPunchesLanded: 0,
    totalDamage: 0,
  };
}

function countActions(result: SimulateMatchResult): {
  actions: number;
  thrown: number;
  landed: number;
  damage: number;
} {
  let actions = 0;
  let thrown = 0;
  let landed = 0;
  let damage = 0;
  for (const round of result.roundStats) {
    for (const side of [round.fighter1, round.fighter2] as const) {
      thrown += side.punchesThrown;
      landed += side.punchesLanded;
      damage += side.damageDealt;
      for (const n of Object.values(side.actions)) actions += n;
    }
  }
  return { actions, thrown, landed, damage };
}

function ingest(m: MatchupMetrics, result: SimulateMatchResult): void {
  m.sims += 1;
  m.totalRounds += result.roundStats.length;
  if (result.winner === "fighter1") m.wins1 += 1;
  else if (result.winner === "fighter2") m.wins2 += 1;
  else m.draws += 1;

  if (result.method === "ko") m.ko += 1;
  else if (result.method === "tko") m.tko += 1;
  else m.decision += 1;

  const c = countActions(result);
  m.totalActions += c.actions;
  m.totalPunchesThrown += c.thrown;
  m.totalPunchesLanded += c.landed;
  m.totalDamage += c.damage;
}

export function metricsToCsvRow(m: MatchupMetrics): CsvRow {
  return {
    style1: m.style1,
    style2: m.style2,
    wins1: m.wins1,
    wins2: m.wins2,
    avgRound: m.sims > 0 ? m.totalRounds / m.sims : 0,
    avgActions: m.totalRounds > 0 ? m.totalActions / m.totalRounds : 0,
    avgPrecision:
      m.totalPunchesThrown > 0
        ? m.totalPunchesLanded / m.totalPunchesThrown
        : 0,
    avgDamage:
      m.totalPunchesLanded > 0 ? m.totalDamage / m.totalPunchesLanded : 0,
  };
}

/** Compact fingerprint of a match for determinism hashing. */
export function matchFingerprint(result: SimulateMatchResult): unknown {
  return {
    winner: result.winner,
    method: result.method,
    score1: result.score1,
    score2: result.score2,
    rounds: result.roundStats.map((r) => ({
      n: r.round,
      w: r.winner,
      m: r.method,
      d1: Math.round(r.fighter1.damageDealt * 1000) / 1000,
      d2: Math.round(r.fighter2.damageDealt * 1000) / 1000,
      a1: r.fighter1.actions,
      a2: r.fighter2.actions,
    })),
  };
}

export function runOneMatch(
  style1: string,
  style2: string,
  seed: number,
  rounds: number,
): SimulateMatchResult {
  const config: MatchConfig = {
    rounds,
    ticksPerRound: 300,
    tickDurationMs: 100,
    seed,
    restTicksBetweenRounds: 150,
  };
  const guard1 = guardFromSeed(seed, 0);
  const guard2 = guardFromSeed(seed, 1);
  return simulateMatch(config, plansForRounds(rounds, guard1, guard2), seed, {
    style1,
    style2,
  });
}

/**
 * Run balance battery. Seeds are derived from `masterSeed` via mulberry32
 * (never Math.random / Date.now).
 */
export function runBalanceTests(
  options: RunBalanceOptions = {},
): BalanceReport {
  const totalSims = options.totalSims ?? 10_000;
  const masterSeed = options.masterSeed ?? 0xba1a11ce;
  const rounds = options.rounds ?? 3;
  const pairs = allStylePairs();
  const perPair = Math.max(1, Math.floor(totalSims / pairs.length));

  const rng = createRng(masterSeed >>> 0);
  const byKey = new Map<string, MatchupMetrics>();
  for (const pair of pairs) {
    byKey.set(`${pair.style1}|${pair.style2}`, emptyMetrics(pair));
  }

  let ran = 0;
  for (const pair of pairs) {
    const metrics = byKey.get(`${pair.style1}|${pair.style2}`)!;
    for (let i = 0; i < perPair; i++) {
      const seed = (rng.next() * 0x100000000) >>> 0;
      const result = runOneMatch(pair.style1, pair.style2, seed, rounds);
      ingest(metrics, result);
      ran += 1;
    }
  }

  // Distribute remainder sims round-robin for exact totalSims
  let idx = 0;
  while (ran < totalSims) {
    const pair = pairs[idx % pairs.length]!;
    const metrics = byKey.get(`${pair.style1}|${pair.style2}`)!;
    const seed = (rng.next() * 0x100000000) >>> 0;
    ingest(metrics, runOneMatch(pair.style1, pair.style2, seed, rounds));
    ran += 1;
    idx += 1;
  }

  const matchups = [...byKey.values()];
  const csvRows = matchups.map(metricsToCsvRow);

  let ko = 0;
  let tko = 0;
  let decision = 0;
  const styleWins: Record<string, { wins: number; games: number }> = {};
  for (const s of STYLES) styleWins[s] = { wins: 0, games: 0 };

  for (const m of matchups) {
    ko += m.ko;
    tko += m.tko;
    decision += m.decision;
    const decided = m.wins1 + m.wins2;
    styleWins[m.style1]!.games += decided;
    styleWins[m.style1]!.wins += m.wins1;
    styleWins[m.style2]!.games += decided;
    styleWins[m.style2]!.wins += m.wins2;
  }

  const winrateByStyle: Record<string, number> = {};
  for (const s of STYLES) {
    const g = styleWins[s]!;
    winrateByStyle[s] = g.games > 0 ? g.wins / g.games : 0;
  }

  if (options.csvPath) {
    writeCsv(options.csvPath, csvRows);
  }

  return {
    totalSims: ran,
    masterSeed,
    matchups,
    csvRows,
    rates: {
      ko: ran > 0 ? ko / ran : 0,
      tko: ran > 0 ? tko / ran : 0,
      decision: ran > 0 ? decision / ran : 0,
    },
    winrateByStyle,
  };
}

/**
 * Head-to-head winrate of `style` against `other`, combining both seatings
 * (style as fighter1 and as fighter2). Draws excluded.
 */
export function pairwiseWinrate(
  report: BalanceReport,
  style: StyleId,
  other: StyleId,
): number {
  const asFirst = report.matchups.find(
    (x) => x.style1 === style && x.style2 === other,
  );
  const asSecond = report.matchups.find(
    (x) => x.style1 === other && x.style2 === style,
  );
  const wins =
    (asFirst?.wins1 ?? 0) + (asSecond?.wins2 ?? 0);
  const losses =
    (asFirst?.wins2 ?? 0) + (asSecond?.wins1 ?? 0);
  const decided = wins + losses;
  return decided > 0 ? wins / decided : 0.5;
}

export function hashMatchSeeds(
  seeds: number[],
  style1: string,
  style2: string,
  rounds: number,
): string {
  const fingerprints = seeds.map((seed) =>
    matchFingerprint(runOneMatch(style1, style2, seed, rounds)),
  );
  return stableHash(fingerprints);
}

export { rowsToCsv, writeCsv };
