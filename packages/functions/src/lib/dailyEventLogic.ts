/**
 * Pure helpers for multijugador daily velada (enroll / close / settle / claim).
 */
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import {
  type BoutFighter,
  type BoutInput,
  fightSeed,
  simulateBout,
} from "@boxing-manager/sim-core/bout";
import { valorBandMin } from "@boxing-manager/sim-core/career";
import {
  applyMatchResult,
  closeRegistration,
  createTournamentInstance,
  furthestRoundReached,
  getDailyEventConfig,
  prizeForRound,
  type EventConfig,
  type TournamentEntrant,
  type TournamentInstance,
  type TournamentMatch,
  type TournamentNpcCandidate,
} from "@boxing-manager/sim-core/events";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import { generateRival } from "@boxing-manager/sim-core/rivals";
import {
  DAILY_EVENT_REGISTRATION_CLOSE_TIME,
  DAILY_EVENT_START_TIME,
  dailyEnrollmentDayKey,
  serverDateIso,
  SERVER_TIMEZONE,
} from "@boxing-manager/sim-core/serverTime";
import { assignAiTactics } from "@boxing-manager/sim-core/tactics";
import {
  normalizeRoundPlan,
  type RoundPlan,
} from "@boxing-manager/sim-core/types";

export type DailyBandStatus = "open" | "closed" | "settled";

/** Compact fighter sheet stored on enroll / NPC fill for authoritative sim. */
export type DailyFighterSnapshot = {
  boxerId: string;
  name: string;
  nickname: string;
  weightClass: string;
  valor: number;
  isNpc: boolean;
  primaries: { fuerza: number; agilidad: number; vitalidad: number };
  style: string;
  skills: Record<string, number>;
  combosSkill: number;
  learnedCombos: string[];
  learnedGuards: string[];
  reachCm?: number;
  plans: RoundPlan[];
};

export type DailyEntrantDoc = {
  uid: string;
  gymId: string;
  boxerId: string;
  valorSnapshot: number;
  enrolledAt: string;
  fighter: DailyFighterSnapshot;
};

export type DailyFightResult = {
  winnerId: string | null;
  draw: boolean;
  method: string;
  engineVersion: number;
};

export type DailyFightDoc = {
  matchId: string;
  roundIndex: number;
  slot: number;
  a: string | null;
  b: string | null;
  aName?: string;
  bName?: string;
  seed: number;
  rounds: number;
  engineVersion: number;
  boutInput: BoutInput | null;
  result: DailyFightResult | null;
};

export type DailyRewardDoc = {
  dayKey: string;
  bandKey: string;
  boxerId: string;
  gymId: string;
  cash: number;
  fame: number;
  furthestRound: number;
  status: "pending" | "claimed";
  createdAt: string;
  claimedAt?: string | null;
};

export function dailyEventConfigOrThrow(): EventConfig {
  const config = getDailyEventConfig();
  if (!config) throw new Error("Config de velada diaria no encontrada");
  return config;
}

/** Calendar day of "today" in Chile (scheduler close uses this). */
export function dayKeyForDaily(now: Date = new Date()): string {
  return serverDateIso(now);
}

/** Day key a new enrollment should join (today before 20:00, else tomorrow). */
export function enrollmentDayKeyForDaily(
  now: Date = new Date(),
  registrationCloseTime: string = DAILY_EVENT_REGISTRATION_CLOSE_TIME,
): string {
  return dailyEnrollmentDayKey(now, registrationCloseTime);
}

export function bandKeyFor(
  weightClass: string,
  valorBandMinValue: number,
): string {
  return `${weightClass}_${valorBandMinValue}`;
}

export function parseBandKey(
  bandKey: string,
): { weightClass: string; valorBandMin: number } | null {
  const idx = bandKey.lastIndexOf("_");
  if (idx <= 0) return null;
  const weightClass = bandKey.slice(0, idx);
  const min = Number(bandKey.slice(idx + 1));
  if (!weightClass || !Number.isFinite(min)) return null;
  return { weightClass, valorBandMin: min };
}

export function bandPath(dayKey: string, bandKey: string): string {
  return `dailyEvents/${dayKey}/bands/${bandKey}`;
}

export function entrantPath(
  dayKey: string,
  bandKey: string,
  gymId: string,
): string {
  return `${bandPath(dayKey, bandKey)}/entrants/${gymId}`;
}

export function fightPath(
  dayKey: string,
  bandKey: string,
  fightId: string,
): string {
  return `${bandPath(dayKey, bandKey)}/fights/${fightId}`;
}

export function rewardPath(uid: string, rewardId: string): string {
  return `rewards/${uid}/items/${rewardId}`;
}

export function rewardIdFor(input: {
  dayKey: string;
  bandKey: string;
  boxerId: string;
}): string {
  return `daily:${input.dayKey}:${input.bandKey}:${input.boxerId}`;
}

export function validateEnrollRequest(input: {
  gymId: string;
  boxerId: string;
  fighter: DailyFighterSnapshot | null | undefined;
  nowHm: string;
  config?: EventConfig;
}): string | null {
  const config = input.config ?? dailyEventConfigOrThrow();
  const gymId = input.gymId?.trim() ?? "";
  const boxerId = input.boxerId?.trim() ?? "";
  if (!gymId || gymId.length > 64) return "Gym inválido";
  if (!boxerId || boxerId.length > 64) return "Boxeador inválido";
  if (!input.fighter) return "Falta snapshot del boxeador";
  if (input.fighter.boxerId !== boxerId) return "Snapshot no coincide";
  if (input.fighter.weightClass !== PLAYABLE_WEIGHT_CLASS) {
    return `Solo categoría ${PLAYABLE_WEIGHT_CLASS}`;
  }
  if (config.weightClass && config.weightClass !== PLAYABLE_WEIGHT_CLASS) {
    // Align gate with playable class even if config lags.
  }
  if (config.weightClass && input.fighter.weightClass !== config.weightClass) {
    return `Solo categoría ${config.weightClass}`;
  }
  // Time-of-day no longer blocks enroll: after close, dayKey rolls to tomorrow.
  void input.nowHm;
  return null;
}

export function defaultDailyPlans(
  style: string,
  rounds: number,
  guardia = "alta",
): RoundPlan[] {
  const base = normalizeRoundPlan({
    guardia,
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
  });
  return assignAiTactics(
    Array.from({ length: rounds }, () => ({ ...base })),
    style || "",
  );
}

export function snapshotToBoutFighter(
  snap: DailyFighterSnapshot,
): BoutFighter {
  return {
    primaries: { ...snap.primaries },
    style: snap.style || "",
    skills: { ...snap.skills },
    combosSkill: snap.combosSkill,
    learnedCombos: [...snap.learnedCombos],
    ...(snap.reachCm !== undefined ? { reachCm: snap.reachCm } : {}),
    plans:
      snap.plans.length > 0
        ? snap.plans
        : defaultDailyPlans(snap.style, 3, snap.learnedGuards[0] ?? "alta"),
  };
}

/** Build a deterministic NPC pool sized for one band close. */
export function buildNpcFillPool(input: {
  dayKey: string;
  bandKey: string;
  weightClass: string;
  needed: number;
  meanValor: number;
}): {
  candidates: TournamentNpcCandidate[];
  snapshots: Map<string, DailyFighterSnapshot>;
} {
  const config = dailyEventConfigOrThrow();
  const rounds = config.rounds;
  const snapshots = new Map<string, DailyFighterSnapshot>();
  const candidates: TournamentNpcCandidate[] = [];
  const count = Math.max(input.needed * 3, 12);
  for (let i = 0; i < count; i++) {
    const seed = fightSeed(
      "daily-npc",
      input.dayKey,
      input.bandKey,
      String(i),
    );
    const rival = generateRival({
      seed,
      weightClass: input.weightClass,
      difficulty: "media",
      idPrefix: "npc",
    });
    // Plan uses npc: prefix for ids in bracket (plan §5).
    const boxerId = `npc:${rival.id.replace(/^npc-/, "")}`;
    const plans = defaultDailyPlans(
      rival.style,
      rounds,
      rival.learnedGuards[0] ?? "alta",
    );
    const snap: DailyFighterSnapshot = {
      boxerId,
      name: rival.name,
      nickname: rival.nickname,
      weightClass: rival.weightClass,
      valor: Math.round(
        (rival.fuerza + rival.agilidad + rival.vitalidad) / 3 +
          Object.values(rival.skills).reduce((s, v) => s + v, 0) / 20,
      ),
      isNpc: true,
      primaries: {
        fuerza: rival.fuerza,
        agilidad: rival.agilidad,
        vitalidad: rival.vitalidad,
      },
      style: rival.style,
      skills: { ...rival.skills },
      combosSkill: rival.combosSkill,
      learnedCombos: [...rival.learnedCombos],
      learnedGuards: [...rival.learnedGuards],
      reachCm: rival.reachCm,
      plans,
    };
    // Bias valor toward band mean for fill quality.
    snap.valor = Math.max(
      1,
      Math.round(input.meanValor * 0.85 + snap.valor * 0.15),
    );
    snapshots.set(boxerId, snap);
    candidates.push({
      id: boxerId,
      levelScore: snap.valor,
      levelId: "media",
    });
  }
  return { candidates, snapshots };
}

export function tournamentFromOpenBand(input: {
  dayKey: string;
  bandKey: string;
  valorBandMin: number;
  valorBandMax: number;
  entrants: readonly DailyEntrantDoc[];
}): TournamentInstance {
  const config = dailyEventConfigOrThrow();
  const id = `daily-${input.dayKey}-${input.bandKey}`;
  const base = createTournamentInstance(config, input.dayKey, id, {
    dayKey: input.dayKey,
    valorBandMin: input.valorBandMin,
    valorBandMax: input.valorBandMax,
  });
  const entrants: TournamentEntrant[] = input.entrants.map((e) => ({
    boxerId: e.boxerId,
    isNpc: false,
    enrolledOn: e.enrolledAt.slice(0, 10),
    feePaid: 0,
    status: "registered" as const,
  }));
  return { ...base, entrants };
}

export function closeDailyBand(input: {
  dayKey: string;
  bandKey: string;
  valorBandMin: number;
  valorBandMax: number;
  entrants: readonly DailyEntrantDoc[];
}): {
  tournament: TournamentInstance;
  npcSnapshots: DailyFighterSnapshot[];
  fights: DailyFightDoc[];
} {
  const config = dailyEventConfigOrThrow();
  const tournamentOpen = tournamentFromOpenBand(input);
  if (tournamentOpen.entrants.length === 0) {
    return {
      tournament: { ...tournamentOpen, status: "done", matches: [] },
      npcSnapshots: [],
      fights: [],
    };
  }
  const playerScores = input.entrants.map((e) => ({
    id: e.boxerId,
    levelScore: e.valorSnapshot,
  }));
  const meanValor =
    playerScores.reduce((s, p) => s + p.levelScore, 0) /
      Math.max(1, playerScores.length) || 40;
  const need = Math.max(0, config.maxEntrants - playerScores.length);
  const pool = buildNpcFillPool({
    dayKey: input.dayKey,
    bandKey: input.bandKey,
    weightClass: PLAYABLE_WEIGHT_CLASS,
    needed: need,
    meanValor,
  });
  const closed = closeRegistration({
    tournament: tournamentOpen,
    config,
    closedOn: input.dayKey,
    playerScores,
    npcPool: pool.candidates,
    seedKey: `${input.dayKey}:${input.bandKey}`,
  });
  const npcSnapshots = closed.npcIds
    .map((id) => pool.snapshots.get(id))
    .filter((s): s is DailyFighterSnapshot => Boolean(s));

  const fighterMap = new Map<string, DailyFighterSnapshot>();
  for (const e of input.entrants) fighterMap.set(e.boxerId, e.fighter);
  for (const n of npcSnapshots) fighterMap.set(n.boxerId, n);

  const fights: DailyFightDoc[] = closed.tournament.matches
    .filter((m) => m.status === "scheduled" || m.status === "pending")
    .map((m) => buildFightDoc(m, config, fighterMap, input.dayKey));

  return {
    tournament: closed.tournament,
    npcSnapshots,
    fights,
  };
}

function buildFightDoc(
  match: TournamentMatch,
  config: EventConfig,
  fighters: Map<string, DailyFighterSnapshot>,
  dayKey: string,
): DailyFightDoc {
  const a = match.boxerAId;
  const b = match.boxerBId;
  const seed = fightSeed(
    "pelea",
    match.id,
    a ?? "bye",
    b ?? "bye",
    dayKey,
  );
  let boutInput: BoutInput | null = null;
  if (a && b && !a.startsWith("bye:") && !b.startsWith("bye:")) {
    const fa = fighters.get(a);
    const fb = fighters.get(b);
    if (fa && fb) {
      boutInput = {
        rounds: config.rounds,
        seed,
        fighter1: snapshotToBoutFighter(fa),
        fighter2: snapshotToBoutFighter(fb),
      };
    }
  }
  return {
    matchId: match.id,
    roundIndex: match.roundIndex,
    slot: match.slot,
    a,
    b,
    ...(a && fighters.get(a) ? { aName: fighters.get(a)!.name } : {}),
    ...(b && fighters.get(b) ? { bName: fighters.get(b)!.name } : {}),
    seed,
    rounds: config.rounds,
    engineVersion: ENGINE_VERSION,
    boutInput,
    result: null,
  };
}

/**
 * Resolve all scheduled matches with simulateBout (authoritative).
 * Processes rounds in order so winners advance.
 */
export function settleDailyBand(input: {
  tournament: TournamentInstance;
  fights: DailyFightDoc[];
  fighterMap: Map<string, DailyFighterSnapshot>;
  dayKey: string;
}): {
  tournament: TournamentInstance;
  fights: DailyFightDoc[];
} {
  const config = dailyEventConfigOrThrow();
  let tournament = input.tournament;
  const fightByMatch = new Map(input.fights.map((f) => [f.matchId, f]));
  const outFights = [...input.fights];

  let guard = 0;
  while (guard++ < 64) {
    const next = tournament.matches.find(
      (m) =>
        m.status === "scheduled" &&
        m.boxerAId &&
        m.boxerBId &&
        !m.boxerAId.startsWith("bye:") &&
        !m.boxerBId.startsWith("bye:"),
    );
    if (!next || !next.boxerAId || !next.boxerBId) break;

    let fight = fightByMatch.get(next.id);
    const fa = input.fighterMap.get(next.boxerAId);
    const fb = input.fighterMap.get(next.boxerBId);
    if (!fight || !fight.boutInput) {
      fight = buildFightDoc(next, config, input.fighterMap, input.dayKey);
      fightByMatch.set(next.id, fight);
      const idx = outFights.findIndex((f) => f.matchId === next.id);
      if (idx >= 0) outFights[idx] = fight;
      else outFights.push(fight);
    } else if (fa && fb && !fight.boutInput) {
      fight = {
        ...fight,
        boutInput: {
          rounds: config.rounds,
          seed: fight.seed,
          fighter1: snapshotToBoutFighter(fa),
          fighter2: snapshotToBoutFighter(fb),
        },
      };
      fightByMatch.set(next.id, fight);
    }

    const bout = fight.boutInput
      ? simulateBout(fight.boutInput)
      : null;
    let winnerId: string | null = next.boxerAId;
    let draw = false;
    if (bout) {
      if (bout.winner === "draw") {
        // Bracket needs a winner; coin-flip from seed for advancement only.
        const rngBit = fight.seed & 1;
        winnerId = rngBit === 0 ? next.boxerAId : next.boxerBId;
        draw = true;
      } else {
        winnerId =
          bout.winner === "fighter1" ? next.boxerAId : next.boxerBId;
      }
    }

    // Single-elim needs a winner to advance; draw flag is only stored on the fight doc.
    tournament = applyMatchResult(tournament, config, next.id, {
      winnerId: winnerId!,
    });

    const result: DailyFightResult = {
      winnerId,
      draw,
      method: bout?.method ?? "decision",
      engineVersion: ENGINE_VERSION,
    };
    const updated: DailyFightDoc = {
      ...fight,
      result,
      boutInput: fight.boutInput,
    };
    fightByMatch.set(next.id, updated);
    const ix = outFights.findIndex((f) => f.matchId === next.id);
    if (ix >= 0) outFights[ix] = updated;
    else outFights.push(updated);
  }

  // Resolve remaining byes via applyMatchResult path already in bracket gen.
  return {
    tournament: { ...tournament, status: "done" },
    fights: outFights,
  };
}

export function rewardsForHumanEntrants(input: {
  dayKey: string;
  bandKey: string;
  tournament: TournamentInstance;
  entrants: readonly DailyEntrantDoc[];
}): Array<{ uid: string; rewardId: string; doc: DailyRewardDoc }> {
  const config = dailyEventConfigOrThrow();
  const out: Array<{ uid: string; rewardId: string; doc: DailyRewardDoc }> =
    [];
  for (const e of input.entrants) {
    const furthest = furthestRoundReached(input.tournament, e.boxerId);
    if (furthest < 0) continue;
    const prize = prizeForRound(config, furthest);
    if (prize.cash <= 0 && prize.fame <= 0) continue;
    const rewardId = rewardIdFor({
      dayKey: input.dayKey,
      bandKey: input.bandKey,
      boxerId: e.boxerId,
    });
    out.push({
      uid: e.uid,
      rewardId,
      doc: {
        dayKey: input.dayKey,
        bandKey: input.bandKey,
        boxerId: e.boxerId,
        gymId: e.gymId,
        cash: prize.cash,
        fame: prize.fame,
        furthestRound: furthest,
        status: "pending",
        createdAt: new Date().toISOString(),
      },
    });
  }
  return out;
}

export function bandValorBounds(
  valor: number,
  width?: number,
): { bandMin: number; bandMax: number } {
  const w = width ?? dailyEventConfigOrThrow().valorBandWidth ?? 10;
  const bandMin = valorBandMin(valor, w);
  return { bandMin, bandMax: bandMin + w };
}

export {
  SERVER_TIMEZONE,
  DAILY_EVENT_REGISTRATION_CLOSE_TIME,
  DAILY_EVENT_START_TIME,
  PLAYABLE_WEIGHT_CLASS,
  ENGINE_VERSION,
  valorBandMin,
};
