/**
 * Real fights for tests: fixed fixture rival + a novice boxer through the same
 * path the app uses (fightSetup → simulateBout → buildFightPlayback). Seeds are
 * searched by outcome so the helpers survive sim-core tuning changes.
 * The fixture rival is intentionally separate from DEFAULT_RIVALS so playback
 * tests stay stable when the circuit set changes.
 */
import { simulateBout, type SimulateMatchResult } from "@boxing-manager/sim-core/bout";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { withTrainingDefaults } from "../../src/data/boxerTraining";
import { skillsFromMoves } from "../../src/data/boxerCreate";
import { boutFighter, defaultPlans } from "../../src/data/fightSetup";
import type { ManagerBoxer } from "../../src/data/types";
import { buildFightPlayback, type FightPlayback } from "../../src/utils/fightPlayback";

export const NAMES = { a: "Carlos", b: "Rival de prueba" } as const;

export function testPlayer(): ManagerBoxer {
  return withTrainingDefaults(
    {
      id: "boxer-test",
      name: NAMES.a,
      nickname: "",
      weightClass: "Medio",
      fuerza: 60,
      agilidad: 58,
      vitalidad: 58,
      style: "fajador",
      learnedGuards: ["alta", "baja"],
      skills: skillsFromMoves(["jab", "cross", "hook"], 45),
      wins: 0,
      losses: 0,
      draws: 0,
      isRival: false,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    "2026-01-01",
  );
}

export function testRival(): ManagerBoxer {
  return withTrainingDefaults(
    {
      id: "rival-test-fixture",
      name: NAMES.b,
      nickname: "Fixture",
      weightClass: "mediano",
      fuerza: 72,
      agilidad: 52,
      vitalidad: 60,
      style: "fajador",
      learnedGuards: ["alta", "philly_shell", "baja"],
      skills: skillsFromMoves(["jab", "cross", "hook", "uppercut"], 50),
      wins: 8,
      losses: 2,
      draws: 0,
      popularity: 30,
      isRival: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    },
    "2026-01-01",
  );
}

export type TestFight = {
  seed: number;
  result: SimulateMatchResult;
  playback: FightPlayback;
};

/** Neutral tactics / equal percents for playback fixtures (RPS covered in sim-core). */
function fixturePlans(boxer: ManagerBoxer, rounds: number) {
  return defaultPlans(boxer, rounds).map((plan) => ({
    ...plan,
    tactica: "normal" as const,
    pct1: 25,
    pct2: 25,
    pct3: 25,
    pct4: 25,
    pct5: 50,
    pct6: 50,
  }));
}

export function fightWithSeed(seed: number, rounds = 3): TestFight {
  const player = testPlayer();
  const rival = testRival();
  const result = simulateBout({
    rounds,
    seed,
    fighter1: boutFighter(player, fixturePlans(player, rounds)),
    fighter2: boutFighter(rival, fixturePlans(rival, rounds)),
  });
  return { seed, result, playback: buildFightPlayback(result, { names: NAMES }) };
}

const cache = new Map<string, TestFight>();

/** First seed (1, 2, …) whose fight matches `pred`. */
export function findFight(
  key: string,
  rounds: number,
  pred: (fight: TestFight) => boolean,
  maxSeed = 3000,
): TestFight {
  const cacheKey = `${key}:${rounds}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  for (let seed = 1; seed <= maxSeed; seed++) {
    const fight = fightWithSeed(seed, rounds);
    if (pred(fight)) {
      cache.set(cacheKey, fight);
      return fight;
    }
  }
  throw new Error(`No seed ≤ ${maxSeed} gives a "${key}" fight in ${rounds} rounds`);
}

const has = (events: GameEvent[], type: string) => events.some((e) => e.type === type);

/** Fight that goes the distance, with a combo and a knockdown along the way. */
export function decisionFight(rounds = 3): TestFight {
  return findFight(
    "decision",
    rounds,
    ({ playback }) =>
      playback.summary.method === "decision" &&
      playback.summary.winner !== "draw" &&
      has(playback.events, "combo") &&
      has(playback.events, "KNOCKDOWN"),
    20_000,
  );
}

export function decisionLog(rounds = 3): GameEvent[] {
  return decisionFight(rounds).playback.events;
}

export function koFight(winner: "a" | "b"): TestFight {
  return findFight(`ko-${winner}`, 3, ({ playback }) =>
    playback.summary.method === "ko" && playback.summary.winner === winner,
  );
}

export function tkoFight(): TestFight {
  return findFight("tko", 3, ({ playback }) => playback.summary.method === "tko");
}

/** KO that comes from a count the boxer never beats (failed get-ups). */
export function countOutFight(): TestFight {
  return findFight("count-out", 3, ({ playback }) =>
    playback.events.some((e) => e.type === "KO" && e.data.count === 10),
  );
}
