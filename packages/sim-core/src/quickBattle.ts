/**
 * Quick battle timing and fight resolution.
 * Lobby, ready and disconnects are settled by Cloud Functions; this module
 * keeps the clocks and the bout input the same on server and client.
 */
import { ENGINE_VERSION } from "./engineVersion.js";
import {
  simulateBout,
  type BoutFighter,
  type BoutInput,
  type SimulateMatchResult,
} from "./bout.js";
import { assignAiTactics } from "./tactics.js";
import {
  normalizeRoundPlan,
  type RoundPlan,
} from "./types.js";

export const QUICK_BATTLE_ROUNDS = 3;
export const QUICK_BATTLE_MATCH_DELAY_MS = 3_000;
export const QUICK_BATTLE_PREP_MS = 30_000;
export const QUICK_BATTLE_START_DELAY_MS = 3_000;
/** Missed heartbeats longer than this cancel a match still in prep. */
export const QUICK_BATTLE_STALE_MS = 15_000;
export const QUICK_BATTLE_HEARTBEAT_MS = 4_000;

export type QuickBattleStatus =
  | "found"
  | "prep"
  | "countdown"
  | "fight"
  | "cancelled";

export type QuickFighterSnapshot = {
  boxerId: string;
  name: string;
  nickname: string;
  weightClass: string;
  primaries: { fuerza: number; agilidad: number; vitalidad: number };
  style: string;
  skills: Record<string, number>;
  combosSkill: number;
  learnedCombos: string[];
  learnedGuards: string[];
  reachCm?: number;
};

export type QuickBattleSide = {
  uid: string;
  gymId: string;
  gymName: string;
  boxerId: string;
  name: string;
  nickname: string;
  weightClass: string;
  fighter: QuickFighterSnapshot;
  plan: RoundPlan[] | null;
  draft: RoundPlan[] | null;
  ready: boolean;
  heartbeatAt: number;
};

export type QuickBattleResult = {
  winner: "a" | "b" | "draw";
  method: SimulateMatchResult["method"];
  engineVersion: number;
};

export type QuickBattleDoc = {
  id: string;
  status: QuickBattleStatus;
  weightClass: string;
  /** Boxer who was waiting in the lobby. */
  a: QuickBattleSide;
  /** Boxer who tapped the waiting card. */
  b: QuickBattleSide;
  matchedAt: number;
  prepOpensAt: number;
  prepEndsAt: number;
  fightStartsAt: number | null;
  seed: number;
  boutInput: BoutInput | null;
  result: QuickBattleResult | null;
  cancelReason: string | null;
};

export function quickBattleSeed(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function defaultQuickPlans(
  style: string,
  guard: string,
): RoundPlan[] {
  const base = normalizeRoundPlan({
    postura: "orthodox",
    guardia: guard || "alta",
    tactica: "normal",
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
  });
  return assignAiTactics(
    Array.from({ length: QUICK_BATTLE_ROUNDS }, () => ({ ...base })),
    style || "",
  );
}

function isPlanShape(value: unknown): value is Partial<RoundPlan> & {
  guardia: string;
  slot1: string | null;
  slot2: string | null;
  slot3: string | null;
} {
  if (!value || typeof value !== "object") return false;
  const plan = value as Record<string, unknown>;
  return typeof plan.guardia === "string";
}

/** Accept a client plan list, or fall back when it is missing or malformed. */
export function parseQuickPlans(
  raw: unknown,
  fallback: RoundPlan[],
): RoundPlan[] {
  if (!Array.isArray(raw) || raw.length === 0) return fallback;
  try {
    const plans: RoundPlan[] = [];
    for (const item of raw.slice(0, QUICK_BATTLE_ROUNDS)) {
      if (!isPlanShape(item)) return fallback;
      plans.push(
        normalizeRoundPlan({
          ...item,
          guardia: item.guardia,
          slot1: item.slot1 ?? null,
          slot2: item.slot2 ?? null,
          slot3: item.slot3 ?? null,
        }),
      );
    }
    while (plans.length < QUICK_BATTLE_ROUNDS) {
      plans.push(plans[plans.length - 1]!);
    }
    return plans;
  } catch {
    return fallback;
  }
}

export function plansForSide(side: QuickBattleSide): RoundPlan[] {
  const fallback = defaultQuickPlans(
    side.fighter.style,
    side.fighter.learnedGuards[0] ?? "alta",
  );
  if (side.plan && side.plan.length > 0) return side.plan;
  if (side.draft && side.draft.length > 0) return side.draft;
  return fallback;
}

function snapshotToFighter(
  snap: QuickFighterSnapshot,
  plans: RoundPlan[],
): BoutFighter {
  return {
    primaries: { ...snap.primaries },
    style: snap.style || "",
    skills: { ...snap.skills },
    combosSkill: snap.combosSkill,
    learnedCombos: [...snap.learnedCombos],
    ...(snap.reachCm !== undefined ? { reachCm: snap.reachCm } : {}),
    plans,
  };
}

export function buildQuickBoutInput(battle: QuickBattleDoc): BoutInput {
  return {
    rounds: QUICK_BATTLE_ROUNDS,
    seed: battle.seed,
    fighter1: snapshotToFighter(battle.a.fighter, plansForSide(battle.a)),
    fighter2: snapshotToFighter(battle.b.fighter, plansForSide(battle.b)),
  };
}

function stale(side: QuickBattleSide, now: number): boolean {
  return now - side.heartbeatAt > QUICK_BATTLE_STALE_MS;
}

function bothReady(battle: QuickBattleDoc): boolean {
  return battle.a.ready && battle.b.ready;
}

function lockSide(side: QuickBattleSide): QuickBattleSide {
  if (side.ready && side.plan) return side;
  return {
    ...side,
    ready: true,
    plan: plansForSide(side),
  };
}

/**
 * Advance clocks, auto-ready on timeout, and resolve the bout once.
 * Callers persist the returned doc. Heartbeats are applied by the caller.
 */
export function advanceQuickBattle(
  battle: QuickBattleDoc,
  now: number,
): QuickBattleDoc {
  if (battle.status === "cancelled" || battle.status === "fight") {
    return battle;
  }

  if (
    (battle.status === "found" ||
      battle.status === "prep" ||
      battle.status === "countdown") &&
    (stale(battle.a, now) || stale(battle.b, now))
  ) {
    return {
      ...battle,
      status: "cancelled",
      cancelReason: "disconnect",
    };
  }

  let next = battle;
  if (next.status === "found" && now >= next.prepOpensAt) {
    next = { ...next, status: "prep" };
  }

  if (next.status === "prep") {
    const timedOut = now >= next.prepEndsAt;
    if (bothReady(next) || timedOut) {
      const readyAt = timedOut && !bothReady(next) ? next.prepEndsAt : now;
      next = {
        ...next,
        a: lockSide(next.a),
        b: lockSide(next.b),
        status: "countdown",
        fightStartsAt: readyAt + QUICK_BATTLE_START_DELAY_MS,
      };
    }
  }

  if (
    next.status === "countdown" &&
    next.fightStartsAt != null &&
    now >= next.fightStartsAt
  ) {
    const boutInput = buildQuickBoutInput(next);
    const bout = simulateBout(boutInput);
    const winner =
      bout.winner === "draw"
        ? "draw"
        : bout.winner === "fighter1"
          ? "a"
          : "b";
    next = {
      ...next,
      status: "fight",
      boutInput,
      result: {
        winner,
        method: bout.method,
        engineVersion: ENGINE_VERSION,
      },
    };
  }

  return next;
}

export function createQuickBattle(input: {
  id: string;
  now: number;
  weightClass: string;
  waiter: Omit<QuickBattleSide, "plan" | "draft" | "ready" | "heartbeatAt">;
  challenger: Omit<QuickBattleSide, "plan" | "draft" | "ready" | "heartbeatAt">;
}): QuickBattleDoc {
  const side = (
    base: Omit<QuickBattleSide, "plan" | "draft" | "ready" | "heartbeatAt">,
  ): QuickBattleSide => ({
    ...base,
    plan: null,
    draft: null,
    ready: false,
    heartbeatAt: input.now,
  });
  return {
    id: input.id,
    status: "found",
    weightClass: input.weightClass,
    a: side(input.waiter),
    b: side(input.challenger),
    matchedAt: input.now,
    prepOpensAt: input.now + QUICK_BATTLE_MATCH_DELAY_MS,
    prepEndsAt:
      input.now + QUICK_BATTLE_MATCH_DELAY_MS + QUICK_BATTLE_PREP_MS,
    fightStartsAt: null,
    seed: quickBattleSeed(input.id),
    boutInput: null,
    result: null,
    cancelReason: null,
  };
}
