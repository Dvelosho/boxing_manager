/**
 * Adapts a sim-core bout (`simulateBout`) to the match player: keeps the
 * events worth narrating, numbers ticks across rounds, adds the knockdown
 * count and a HUD frame (vitals, punches, clock) to every event. Minor engine
 * events (defence, footwork, counters, post-get-up wobble) ride along as
 * `data.visuals` and the ring distance as `data.ringDistance`.
 */
import type { SimulateMatchResult } from "@boxing-manager/sim-core/bout";
import type { CombatDistance, GameEvent } from "@boxing-manager/sim-core/types";
import type { MatchHudSnapshot } from "../stores/matchStore";
import type { PunchTally } from "../data/types";
import { DEFAULT_FIGHTER_IDS, sideOfFighter, type FighterIds, type Side } from "./corners";

export type HudFighterFrame = {
  hp: number;
  hpMax: number;
  energy: number;
  energyMax: number;
  equilibrium: number;
  equilibriumMax: number;
  /** Punches landed so far in the fight. */
  punchesLanded: number;
};

/** `data.hud` of a playback event: the HUD right after that event. */
export type HudFrame = {
  round: number;
  ticksRemaining: number;
  tickDurationMs: number;
  distance?: CombatDistance;
  a: HudFighterFrame;
  b: HudFighterFrame;
};

/** Damage totals grouped by offensive move id. */
export type MoveDamageMap = Record<string, number>;

export type FightSummary = {
  winner: Side | "draw";
  method: SimulateMatchResult["method"];
  /** Round the fight ended in. */
  round: number;
  punches: Record<Side, PunchTally>;
  /** Knockdowns each boxer scored. */
  knockdowns: Record<Side, number>;
  /** Judges' totals of the completed rounds. */
  score: Record<Side, number>;
  /** Clean punch damage dealt by each side, keyed by move id. */
  damageByMove: Record<Side, MoveDamageMap>;
};

export type FightPlayback = {
  /** Engine version the fight was played with (sim-core `ENGINE_VERSION`). */
  engineVersion: number;
  events: GameEvent[];
  summary: FightSummary;
};

export type PlaybackOptions = {
  names: Record<Side, string>;
  ids?: FighterIds;
  ticksPerRound?: number;
  tickDurationMs?: number;
};

/**
 * Visual-only signals carried in `data.visuals` of a playback event. They come
 * from engine events too frequent (or too minor) to get their own hold time:
 * the renderer plays them inside the host event, so the fight never runs
 * longer because of them.
 */
export type PlaybackVisual =
  /** `info` defensive action (esquiva, guardia, clinch, respiro, juegoPies…). */
  | { kind: "defensive"; side: Side; actionId: string }
  /** `info` footwork that moved the shared distance. */
  | {
      kind: "footwork";
      side: Side;
      actionId: string;
      from: CombatDistance;
      to: CombatDistance;
    }
  /** `COUNTER_HIT`: `side` landed the host punch inside the rival's recovery. */
  | { kind: "counter"; side: Side }
  /** `STAGGER`: `side` wobbles right after the host get-up. */
  | { kind: "stagger"; side: Side };

/** Never emitted by the engine today; nothing to show. */
const DROPPED_TYPES = new Set(["energy_spent", "guard_changed", "stance_changed"]);

/** Folded into the event they describe (the one logged right before). */
const TRAILING_VISUALS = new Set(["COUNTER_HIT", "STAGGER"]);

const DISTANCES: readonly CombatDistance[] = ["close", "mid", "long"];

function asDistance(value: unknown): CombatDistance | null {
  return DISTANCES.includes(value as CombatDistance) ? (value as CombatDistance) : null;
}

/** Visuals of a playback event (empty when it carries none). */
export function visualsOf(event: Pick<GameEvent, "data"> | null | undefined): PlaybackVisual[] {
  const visuals = event?.data?.visuals;
  return Array.isArray(visuals) ? (visuals as PlaybackVisual[]) : [];
}

/** Ring distance right after a playback event (`mid` for older logs). */
export function ringDistanceOf(event: Pick<GameEvent, "data"> | null | undefined): CombatDistance {
  return asDistance(event?.data?.ringDistance) ?? "mid";
}

/**
 * Pending `info` signals between two narrated events, one per kind and side:
 * the latest defensive move wins, footwork keeps where it started and ended.
 */
class PendingVisuals {
  private byKey = new Map<string, PlaybackVisual>();

  add(visual: PlaybackVisual): void {
    const key = `${visual.kind}:${visual.side}`;
    const prev = this.byKey.get(key);
    if (visual.kind === "footwork" && prev?.kind === "footwork") {
      this.byKey.set(key, { ...visual, from: prev.from });
      return;
    }
    this.byKey.delete(key);
    this.byKey.set(key, visual);
  }

  take(): PlaybackVisual[] {
    const list = [...this.byKey.values()];
    this.byKey.clear();
    return list;
  }
}

/** Referee count shown at the n-th get-up attempt (index 0 = first). */
export const GETUP_COUNT = { stands: [6, 8, 9], stays: [4, 7, 9], out: 10 } as const;

type Vitals = Record<string, { hp: number; energy: number; equilibrium: number }>;

function maxesOf(f: SimulateMatchResult["fighter1"]) {
  return {
    hpMax: f.hpMax,
    energyMax: f.energyMax,
    equilibriumMax: f.equilibriumMax,
  };
}

function countAt(list: readonly number[], attempt: number): number {
  return list[Math.min(attempt, list.length - 1)] ?? list[list.length - 1]!;
}

/** Aggregate landed-punch damage from the bout event log. */
export function damageByMoveFromLog(
  result: Pick<SimulateMatchResult, "eventLog">,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): Record<Side, MoveDamageMap> {
  const out: Record<Side, MoveDamageMap> = { a: {}, b: {} };
  for (const ev of result.eventLog) {
    if (ev.type !== "punch_landed") continue;
    const damage = typeof ev.data.damage === "number" ? ev.data.damage : 0;
    if (!(damage > 0)) continue;
    const attackerId =
      typeof ev.data.attackerId === "string" ? ev.data.attackerId : null;
    if (!attackerId) continue;
    const side = sideOfFighter(attackerId, ids);
    if (!side) continue;
    const moveId =
      typeof ev.data.actionId === "string" && ev.data.actionId
        ? ev.data.actionId
        : "golpe";
    out[side][moveId] = (out[side][moveId] ?? 0) + damage;
  }
  return out;
}

function roundDamageMap(map: MoveDamageMap): MoveDamageMap {
  const out: MoveDamageMap = {};
  for (const [id, value] of Object.entries(map)) {
    out[id] = Math.round(value * 10) / 10;
  }
  return out;
}

export function summarizeBout(
  result: SimulateMatchResult,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): FightSummary {
  const punches = { a: { thrown: 0, landed: 0 }, b: { thrown: 0, landed: 0 } };
  const knockdowns = { a: 0, b: 0 };
  for (const round of result.roundStats) {
    for (const stats of [round.fighter1, round.fighter2]) {
      const side = sideOfFighter(stats.id, ids);
      if (!side) continue;
      punches[side].thrown += stats.punchesThrown;
      punches[side].landed += stats.punchesLanded;
      knockdowns[side] += stats.knockdownsScored;
    }
  }
  const damage = damageByMoveFromLog(result, ids);
  return {
    winner:
      result.winner === "draw" ? "draw" : (sideOfFighter(result.winner, ids) ?? "draw"),
    method: result.method,
    round: Math.max(1, result.roundStats.length),
    punches,
    knockdowns,
    score: { a: result.score1, b: result.score2 },
    damageByMove: {
      a: roundDamageMap(damage.a),
      b: roundDamageMap(damage.b),
    },
  };
}

export function buildFightPlayback(
  result: SimulateMatchResult,
  {
    names,
    ids = DEFAULT_FIGHTER_IDS,
    ticksPerRound = 300,
    tickDurationMs = 100,
  }: PlaybackOptions,
): FightPlayback {
  const max = { a: maxesOf(result.fighter1), b: maxesOf(result.fighter2) };
  let vitals: Record<Side, { hp: number; energy: number; equilibrium: number }> = {
    a: { hp: max.a.hpMax, energy: max.a.energyMax, equilibrium: max.a.equilibriumMax },
    b: { hp: max.b.hpMax, energy: max.b.energyMax, equilibrium: max.b.equilibriumMax },
  };
  const landed = { a: 0, b: 0 };
  const getupAttempts = new Map<string, number>();
  const nameIds = (text: string) =>
    text.replaceAll(ids.a, names.a).replaceAll(ids.b, names.b);

  const log = result.eventLog;
  const finalIndex = log.length - 1;
  const events: GameEvent[] = [];
  const pending = new PendingVisuals();
  let round = 1;
  let roundTick = 0;
  let distance: CombatDistance = "mid";

  log.forEach((ev, index) => {
    if (DROPPED_TYPES.has(ev.type)) return;
    // A fight stopped early logs its round's match_end before the final one.
    if (ev.type === "match_end" && index !== finalIndex) return;

    if (ev.type === "info") {
      const side = sideOfFighter(ev.target, ids);
      const actionId = typeof ev.data.actionId === "string" ? ev.data.actionId : "";
      if (!side || !actionId) return;
      if (ev.data.kind === "footwork") {
        const from = asDistance(ev.data.distanceBefore) ?? distance;
        const to = asDistance(ev.data.distanceAfter) ?? distance;
        distance = to;
        pending.add({ kind: "footwork", side, actionId, from, to });
      } else if (ev.data.kind === "defensive") {
        pending.add({ kind: "defensive", side, actionId });
      }
      return;
    }
    if (TRAILING_VISUALS.has(ev.type)) {
      const side =
        ev.type === "COUNTER_HIT"
          ? sideOfFighter(ev.data.attackerId, ids)
          : sideOfFighter(ev.target, ids);
      const host = events[events.length - 1];
      if (side && host) {
        const visual: PlaybackVisual =
          ev.type === "COUNTER_HIT" ? { kind: "counter", side } : { kind: "stagger", side };
        host.data.visuals = [...visualsOf(host), visual];
      }
      return;
    }

    const { vitals: stamped, ...rest } = ev.data as Record<string, unknown> & {
      vitals?: Vitals;
    };
    const data: Record<string, unknown> = { ...rest };
    let highlight = ev.highlight;
    let category = ev.category;

    if (ev.type === "round_start") {
      round = typeof data.round === "number" ? data.round : round + 1;
      getupAttempts.clear();
      distance = asDistance(data.distance) ?? "mid";
    }
    distance = asDistance(data.distance) ?? distance;
    data.ringDistance = distance;
    const visuals = pending.take();
    if (visuals.length > 0) data.visuals = visuals;
    if (ev.type !== "match_end") roundTick = ev.tick;
    if (ev.type === "round_start" || ev.type === "round_end") {
      highlight = "phase";
      category = "phase";
      data.round = round;
    }
    if (typeof data.message === "string") data.message = nameIds(data.message);

    if (ev.type === "punch_landed") {
      const side = sideOfFighter(data.attackerId, ids);
      if (side) landed[side] += 1;
    }
    if (ev.type === "KNOCKDOWN") getupAttempts.set(ev.target, 0);
    if (ev.type === "getup") {
      const attempt = getupAttempts.get(ev.target) ?? 0;
      getupAttempts.set(ev.target, attempt + 1);
      const success = data.getupType !== "FAILED";
      data.success = success;
      data.count = countAt(success ? GETUP_COUNT.stands : GETUP_COUNT.stays, attempt);
    }
    if (ev.type === "KO" && ev.category === "getup") data.count = GETUP_COUNT.out;
    if (ev.type === "match_end") data.round = round;

    if (stamped) {
      const va = stamped[ids.a];
      const vb = stamped[ids.b];
      vitals = {
        a: va ? { hp: va.hp, energy: va.energy, equilibrium: va.equilibrium } : vitals.a,
        b: vb ? { hp: vb.hp, energy: vb.energy, equilibrium: vb.equilibrium } : vitals.b,
      };
    }
    const hud: HudFrame = {
      round,
      ticksRemaining: Math.max(0, ticksPerRound - roundTick),
      tickDurationMs,
      distance,
      a: { ...max.a, ...vitals.a, punchesLanded: landed.a },
      b: { ...max.b, ...vitals.b, punchesLanded: landed.b },
    };
    data.hud = hud;

    events.push({
      ...ev,
      tick: (round - 1) * ticksPerRound + roundTick,
      highlight,
      category,
      data,
    });
  });

  return { engineVersion: result.engineVersion, events, summary: summarizeBout(result, ids) };
}

function isHudFrame(value: unknown): value is HudFrame {
  return (
    typeof value === "object" &&
    value !== null &&
    "a" in value &&
    "b" in value &&
    "round" in value
  );
}

/** HUD for a log position: the latest `data.hud` frame at or before it. */
export function hudAt(
  log: readonly GameEvent[],
  index: number,
  names: Record<Side, string>,
  ids: FighterIds = DEFAULT_FIGHTER_IDS,
): MatchHudSnapshot | null {
  for (let i = Math.min(index, log.length - 1); i >= 0; i--) {
    const frame = log[i]?.data?.hud;
    if (!isHudFrame(frame)) continue;
    return {
      round: frame.round,
      ticksRemaining: frame.ticksRemaining,
      tickDurationMs: frame.tickDurationMs,
      distance: frame.distance ?? ringDistanceOf(log[i]),
      fighterA: { id: ids.a, name: names.a, ...frame.a },
      fighterB: { id: ids.b, name: names.b, ...frame.b },
    };
  }
  return null;
}
