import { DecisionEngine, type RoundPhase } from "./ai.js";
import { tuningCatalog } from "./catalog.js";
import { checkCut, checkKO } from "./critical.js";
import { createRng, type RNG } from "./rng.js";
import { resolveCounter, resolveHit } from "./resolve.js";
import { initFighterState } from "./stats.js";
import type {
  Action,
  FighterState,
  GameEvent,
  MatchConfig,
  RoundPlan,
} from "./types.js";

const DEFAULT_PRIMARIES = { fuerza: 55, agilidad: 55, vitalidad: 55 } as const;

export type FighterSide = "fighter1" | "fighter2";

export type FighterRoundStats = {
  id: string;
  style: string;
  damageDealt: number;
  punchesThrown: number;
  punchesLanded: number;
  knockdownsScored: number;
  actions: Record<string, number>;
  hpEnd: number;
  hpMax: number;
  energyEnd: number;
  energyMax: number;
  equilibriumEnd: number;
  score: number;
};

/** Round snapshot shaped for React UI consumption. */
export type RoundStats = {
  round: number;
  durationTicks: number;
  endedEarly: boolean;
  method: "ko" | "tko" | "decision" | null;
  winner: FighterSide | "draw" | null;
  fighter1: FighterRoundStats;
  fighter2: FighterRoundStats;
};

export type SimulateRoundResult = {
  eventLog: GameEvent[];
  finalStats: RoundStats;
  duration: number;
  fighter1: FighterState;
  fighter2: FighterState;
  endedEarly: boolean;
  method: "ko" | "tko" | null;
  winner: FighterSide | null;
};

export type RestResult = {
  fighter1: FighterState;
  fighter2: FighterState;
  /** Compact rest summary for UI. */
  summary: {
    energyRecovered1: number;
    energyRecovered2: number;
    hpRecovered1: number;
    hpRecovered2: number;
    cutHealed1: boolean;
    cutHealed2: boolean;
  };
};

export type MatchRoundPlans = {
  plan1: RoundPlan;
  plan2: RoundPlan;
};

export type SimulateMatchOptions = {
  fighter1?: FighterState;
  fighter2?: FighterState;
  style1?: string;
  style2?: string;
};

export type SimulateMatchResult = {
  winner: FighterSide | "draw";
  method: "ko" | "tko" | "decision";
  roundStats: RoundStats[];
  eventLog: GameEvent[];
  fighter1: FighterState;
  fighter2: FighterState;
  score1: number;
  score2: number;
};

type Actor = {
  state: FighterState;
  busyUntil: number;
  recoveryUntil: number;
  clinchingUntil: number;
  engine: DecisionEngine;
  side: FighterSide;
  damageDealt: number;
  punchesThrown: number;
  punchesLanded: number;
  knockdownsScored: number;
  actions: Record<string, number>;
};

function cloneFighter(f: FighterState): FighterState {
  return {
    ...f,
    stats: { ...f.stats },
    ...(f.primaries ? { primaries: { ...f.primaries } } : {}),
  };
}

function phaseForTick(tick: number): RoundPhase {
  const study = tuningCatalog.ai.studyPhaseTicks;
  const closingStart =
    tuningCatalog.combat.roundDurationTicks - tuningCatalog.ai.closingPhaseTicks;
  if (tick < study) return "study";
  if (tick >= closingStart) return "closing";
  return "exchange";
}

function canAct(actor: Actor, tick: number): boolean {
  if (actor.state.cannotAttack || actor.state.staggerTicks > 0) return false;
  if (tick < actor.busyUntil) return false;
  return true;
}

function spendEnergy(actor: Actor, action: Action, phase: RoundPhase): void {
  let cost = action.cost;
  if (phase === "closing") {
    cost *= 1 + tuningCatalog.ai.closingEnergyPenalty;
  }
  actor.state.energy = Math.max(0, actor.state.energy - cost);
}

function applyDefensive(
  actor: Actor,
  opponent: Actor,
  action: Action,
  tick: number,
): GameEvent[] {
  const events: GameEvent[] = [];
  switch (action.id) {
    case "guardia":
      actor.state.guarding = true;
      break;
    case "esquiva":
      actor.state.evasion = Math.min(0.9, actor.state.evasion + 0.35);
      break;
    case "juegoPies":
      actor.state.evasion = Math.min(0.9, actor.state.evasion + 0.15);
      actor.state.energy = Math.min(
        actor.state.energyMax,
        actor.state.energy + 2,
      );
      break;
    case "clinch":
      actor.clinchingUntil = tick + action.ticks;
      opponent.state.energy = Math.max(0, opponent.state.energy - 4);
      actor.state.energy = Math.min(
        actor.state.energyMax,
        actor.state.energy + 3,
      );
      break;
    case "respiro":
      actor.state.energy = Math.min(
        actor.state.energyMax,
        actor.state.energy + 12,
      );
      actor.state.guarding = false;
      break;
    default:
      break;
  }
  events.push({
    type: "info",
    tick,
    target: actor.state.id,
    data: { actionId: action.id, kind: "defensive" },
  });
  return events;
}

function resolveAction(
  actor: Actor,
  opponent: Actor,
  action: Action,
  rng: RNG,
  tick: number,
  phase: RoundPhase,
): GameEvent[] {
  const events: GameEvent[] = [];
  actor.actions[action.id] = (actor.actions[action.id] ?? 0) + 1;
  spendEnergy(actor, action, phase);

  actor.state.tick = tick;
  opponent.state.tick = tick;
  actor.state.guarding = action.id === "guardia";

  const recovery = action.recoveryTicks ?? 0;
  actor.busyUntil = tick + action.ticks;
  actor.recoveryUntil = tick + action.ticks + recovery;
  actor.state.inRecovery = recovery > 0;

  if (action.type === "offensive") {
    actor.punchesThrown += 1;
    // Counter window: if actor is punching while opponent is recovering… handled
    // when the recovering fighter is the one who just finished — here check if
    // we (opponent) can counter the actor? Spec: resolveAction then check counter
    // from opponent against actor when actor enters recovery is next-tick.
    // Immediate: if opponent is in recovery and actor canCounter — unusual.
    // Standard: actor attacks; if opponent.inRecovery is false and actor was
    // recoverable… Actually COUNTER is when attacker.inRecovery && defender.canCounter
    // so after opponent acted and is in recovery, actor counters.
    let result;
    if (opponent.state.inRecovery && actor.state.canCounter) {
      // Role names in resolveCounter: original attacker=opponent, defender=actor
      const counter = resolveCounter(opponent.state, actor.state, action, rng, {
        tick,
      });
      result =
        counter ??
        resolveHit(actor.state, opponent.state, action, rng, { tick });
    } else {
      result = resolveHit(actor.state, opponent.state, action, rng, { tick });
    }

    events.push(...result.events);
    if (result.hit) {
      actor.punchesLanded += 1;
      actor.damageDealt += result.damage;
      const cut = checkCut(opponent.state, result.damage, rng);
      events.push(...cut.events);
      if (result.events.some((e) => e.type === "KNOCKDOWN")) {
        actor.knockdownsScored += 1;
      }
    }
  } else if (action.type === "defensive") {
    events.push(...applyDefensive(actor, opponent, action, tick));
  } else {
    events.push({
      type: "info",
      tick,
      target: actor.state.id,
      data: { actionId: action.id, kind: action.type },
    });
  }

  return events;
}

function tickRegen(actor: Actor, tick: number): void {
  if (actor.state.staggerTicks > 0) {
    actor.state.staggerTicks -= 1;
    if (actor.state.staggerTicks <= 0) {
      actor.state.staggerTicks = 0;
      actor.state.cannotAttack = false;
    }
  }

  if (tick >= actor.recoveryUntil) {
    actor.state.inRecovery = false;
  }

  if (tick >= actor.clinchingUntil && actor.clinchingUntil > 0) {
    actor.clinchingUntil = 0;
  }

  // Passive energy drip
  actor.state.energy = Math.min(
    actor.state.energyMax,
    actor.state.energy + 0.05,
  );

  // Bleed
  if (actor.state.bleedPerTick > 0) {
    actor.state.hp = Math.max(0, actor.state.hp - actor.state.bleedPerTick);
  }

  // Decay temporary evasion boost slowly toward 0
  if (actor.state.evasion > 0) {
    actor.state.evasion = Math.max(0, actor.state.evasion - 0.01);
  }
}

function buildFighterRoundStats(
  actor: Actor,
  score: number,
): FighterRoundStats {
  return {
    id: actor.state.id,
    style: actor.state.style,
    damageDealt: actor.damageDealt,
    punchesThrown: actor.punchesThrown,
    punchesLanded: actor.punchesLanded,
    knockdownsScored: actor.knockdownsScored,
    actions: { ...actor.actions },
    hpEnd: actor.state.hp,
    hpMax: actor.state.hpMax,
    energyEnd: actor.state.energy,
    energyMax: actor.state.energyMax,
    equilibriumEnd: actor.state.equilibrium,
    score,
  };
}

/** 10-point must system for a single round. */
export function scoreRound(
  a: Actor,
  b: Actor,
): { score1: number; score2: number; winner: FighterSide | "draw" } {
  const j = tuningCatalog.judging;
  const metric = (x: Actor) =>
    x.damageDealt * j.effectiveDamage +
    x.punchesLanded * j.cleanPunches +
    x.knockdownsScored * 20 * j.knockdowns;

  const ma = metric(a);
  const mb = metric(b);

  if (Math.abs(ma - mb) < 1e-6) {
    return { score1: 10, score2: 10, winner: "draw" };
  }

  if (ma > mb) {
    const loserScore = b.knockdownsScored >= 1 ? 8 : 9;
    return { score1: 10, score2: loserScore, winner: "fighter1" };
  }
  const loserScore = a.knockdownsScored >= 1 ? 8 : 9;
  return { score1: loserScore, score2: 10, winner: "fighter2" };
}

export function calculateRoundStats(
  result: SimulateRoundResult,
  round: number,
): RoundStats {
  return {
    ...result.finalStats,
    round,
  };
}

function makeActor(
  state: FighterState,
  plan: RoundPlan,
  rng: RNG,
  side: FighterSide,
): Actor {
  return {
    state,
    busyUntil: 0,
    recoveryUntil: 0,
    clinchingUntil: 0,
    engine: new DecisionEngine(state, plan, rng),
    side,
    damageDealt: 0,
    punchesThrown: 0,
    punchesLanded: 0,
    knockdownsScored: 0,
    actions: {},
  };
}

export type SimulateRoundOptions = {
  fighter1?: FighterState;
  fighter2?: FighterState;
  style1?: string;
  style2?: string;
  round?: number;
};

/**
 * Simulate one round (default 300 ticks). Deterministic for a given seed.
 */
export function simulateRound(
  config: MatchConfig,
  plan1: RoundPlan,
  plan2: RoundPlan,
  seed: number,
  options: SimulateRoundOptions = {},
): SimulateRoundResult {
  const ticks = config.ticksPerRound;
  const rng = createRng(seed);
  const rng1 = rng.fork();
  const rng2 = rng.fork();

  const f1 =
    options.fighter1 ??
    initFighterState(
      DEFAULT_PRIMARIES,
      options.style1 ?? "estilista",
      plan1.postura,
      plan1.guardia,
      "fighter1",
    );
  const f2 =
    options.fighter2 ??
    initFighterState(
      DEFAULT_PRIMARIES,
      options.style2 ?? "fajador",
      plan2.postura,
      plan2.guardia,
      "fighter2",
    );

  // Apply plan stance/guard each round
  f1.stance = plan1.postura;
  f1.guard = plan1.guardia;
  f2.stance = plan2.postura;
  f2.guard = plan2.guardia;
  f1.knockdownsThisRound = 0;
  f2.knockdownsThisRound = 0;

  const a = makeActor(f1, plan1, rng1, "fighter1");
  const b = makeActor(f2, plan2, rng2, "fighter2");
  // Counter readiness: both can counter when opportunity arises
  a.state.canCounter = true;
  b.state.canCounter = true;

  const eventLog: GameEvent[] = [
    {
      type: "round_start",
      tick: 0,
      target: "match",
      data: { round: options.round ?? 1, seed },
    },
  ];

  let endedEarly = false;
  let method: "ko" | "tko" | null = null;
  let winner: FighterSide | null = null;
  let duration = ticks;

  for (let tick = 0; tick < ticks; tick++) {
    const phase = phaseForTick(tick);
    a.state.tick = tick;
    b.state.tick = tick;

    tickRegen(a, tick);
    tickRegen(b, tick);

    const order: Actor[] =
      rng.next() < 0.5 ? [a, b] : [b, a];

    for (const actor of order) {
      if (!canAct(actor, tick)) continue;

      const opponent = actor === a ? b : a;
      const context = {
        opponent: opponent.state,
        tick,
        ticksPerRound: ticks,
        rivalInClinch: tick < opponent.clinchingUntil,
        phase,
        distance:
          actor.state.style === "fajador"
            ? ("close" as const)
            : actor.state.style === "estilista"
              ? ("long" as const)
              : ("medium" as const),
      };

      const action = actor.engine.chooseAction(context);
      const ev = resolveAction(actor, opponent, action, rng, tick, phase);
      eventLog.push(...ev);
    }

    // Terminal checks
    for (const [self, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const ko = checkKO(self.state);
      eventLog.push(...ko.events);
      if (ko.ko || ko.tko) {
        endedEarly = true;
        method = ko.ko ? "ko" : "tko";
        winner = other.side;
        duration = tick + 1;
        break;
      }
    }
    if (endedEarly) break;
  }

  eventLog.push({
    type: endedEarly ? "match_end" : "round_end",
    tick: duration - 1,
    target: "match",
    data: { method, winner, duration },
  });

  const scores = scoreRound(a, b);
  const finalStats: RoundStats = {
    round: options.round ?? 1,
    durationTicks: duration,
    endedEarly,
    method: method ?? "decision",
    winner: winner ?? scores.winner,
    fighter1: buildFighterRoundStats(
      a,
      method ? (winner === "fighter1" ? 10 : 0) : scores.score1,
    ),
    fighter2: buildFighterRoundStats(
      b,
      method ? (winner === "fighter2" ? 10 : 0) : scores.score2,
    ),
  };

  return {
    eventLog,
    finalStats,
    duration,
    fighter1: a.state,
    fighter2: b.state,
    endedEarly,
    method,
    winner,
  };
}

/**
 * Between-round recovery. Mutates and returns fighter states.
 */
export function simulateRest(
  fighter1: FighterState,
  fighter2: FighterState,
  _config: MatchConfig,
): RestResult {
  const combat = tuningCatalog.combat;

  const recover = (f: FighterState) => {
    const energyBefore = f.energy;
    const hpBefore = f.hp;
    const missingEnergy = f.energyMax - f.energy;
    const resistBonus = f.stats.resistencia * 0.01;
    f.energy = Math.min(
      f.energyMax,
      f.energy +
        missingEnergy * (combat.energyRecoveryBetweenRounds + resistBonus),
    );
    const missingHp = f.hpMax - f.hp;
    f.hp = Math.min(
      f.hpMax,
      f.hp + missingHp * combat.hpRecoveryBetweenRounds,
    );
    f.equilibrium = f.equilibriumMax * combat.equilibriumResetBetweenRounds;
    const cutHealed = f.visual === "cut" || f.bleedPerTick > 0;
    f.visual = null;
    f.bleedPerTick = 0;
    f.staggerTicks = 0;
    f.cannotAttack = false;
    f.guarding = false;
    f.inRecovery = false;
    f.evasion = Math.max(0, f.evasion);
    f.knockdownsThisRound = 0;
    return {
      energyRecovered: f.energy - energyBefore,
      hpRecovered: f.hp - hpBefore,
      cutHealed,
    };
  };

  const r1 = recover(fighter1);
  const r2 = recover(fighter2);

  return {
    fighter1,
    fighter2,
    summary: {
      energyRecovered1: r1.energyRecovered,
      energyRecovered2: r2.energyRecovered,
      hpRecovered1: r1.hpRecovered,
      hpRecovered2: r2.hpRecovered,
      cutHealed1: r1.cutHealed,
      cutHealed2: r2.cutHealed,
    },
  };
}

/**
 * Full match simulation across `config.rounds`.
 * `plans[i]` supplies both fighters' RoundPlans for round i.
 */
export function simulateMatch(
  config: MatchConfig,
  plans: MatchRoundPlans[],
  seed: number,
  options: SimulateMatchOptions = {},
): SimulateMatchResult {
  if (plans.length < config.rounds) {
    throw new Error(
      `plans length (${plans.length}) < config.rounds (${config.rounds})`,
    );
  }

  let f1 =
    options.fighter1 ??
    initFighterState(
      DEFAULT_PRIMARIES,
      options.style1 ?? "estilista",
      plans[0]!.plan1.postura,
      plans[0]!.plan1.guardia,
      "fighter1",
    );
  let f2 =
    options.fighter2 ??
    initFighterState(
      DEFAULT_PRIMARIES,
      options.style2 ?? "fajador",
      plans[0]!.plan2.postura,
      plans[0]!.plan2.guardia,
      "fighter2",
    );

  const roundStats: RoundStats[] = [];
  const eventLog: GameEvent[] = [];
  let total1 = 0;
  let total2 = 0;
  let matchWinner: FighterSide | "draw" = "draw";
  let matchMethod: "ko" | "tko" | "decision" = "decision";

  const matchRng = createRng(seed);

  for (let r = 0; r < config.rounds; r++) {
    const roundSeed = (matchRng.next() * 0x100000000) >>> 0;
    const pair = plans[r]!;
    const result = simulateRound(config, pair.plan1, pair.plan2, roundSeed, {
      fighter1: cloneFighter(f1),
      fighter2: cloneFighter(f2),
      round: r + 1,
    });

    eventLog.push(...result.eventLog);
    const stats = calculateRoundStats(result, r + 1);
    roundStats.push(stats);

    f1 = result.fighter1;
    f2 = result.fighter2;

    if (result.endedEarly && result.method && result.winner) {
      matchWinner = result.winner;
      matchMethod = result.method;
      break;
    }

    total1 += stats.fighter1.score;
    total2 += stats.fighter2.score;

    if (r < config.rounds - 1) {
      const rest = simulateRest(f1, f2, config);
      f1 = rest.fighter1;
      f2 = rest.fighter2;
    }
  }

  if (matchMethod === "decision") {
    if (total1 > total2) matchWinner = "fighter1";
    else if (total2 > total1) matchWinner = "fighter2";
    else matchWinner = "draw";
  }

  eventLog.push({
    type: "match_end",
    tick: 0,
    target: "match",
    data: {
      winner: matchWinner,
      method: matchMethod,
      score1: total1,
      score2: total2,
    },
  });

  return {
    winner: matchWinner,
    method: matchMethod,
    roundStats,
    eventLog,
    fighter1: f1,
    fighter2: f2,
    score1: total1,
    score2: total2,
  };
}
