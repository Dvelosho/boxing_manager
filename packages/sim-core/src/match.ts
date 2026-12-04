import { DecisionEngine } from "./ai.js";
import { initialCombatDistance, tuningCatalog } from "./catalog.js";
import {
  comboModifiers,
  type ComboDef,
  type ComboModifiers,
} from "./combos.js";
import { checkCut, checkKO } from "./critical.js";
import {
  isDistanceValidForAction,
  normalizeDistance,
  shiftDistance,
  type CombatDistance,
} from "./distance.js";
import { calculateEnergyCost } from "./economy.js";
import { EventLog } from "./eventLog.js";
import { ENGINE_VERSION } from "./engineVersion.js";
import { GetupSequence } from "./getupSequence.js";
import {
  resetRoundAccumulators,
  resolveKnockdownRules,
} from "./knockdown.js";
import { getPhase, getPhaseModifiers, Phase } from "./phase.js";
import { PhaseEventEngine } from "./phaseEvents.js";
import { resetRitmo, ritmoMax, spendRitmo } from "./ritmo.js";
import { createRng, type RNG } from "./rng.js";
import { resolveHit } from "./resolve.js";
import { initFighterState } from "./stats.js";
import { normalizeTactic } from "./tactics.js";
import type {
  Action,
  FighterState,
  GameEvent,
  KnockdownRules,
  MatchConfig,
  PreparationSession,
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
  /** Combos opened this round (ritmo spent). */
  combosUsed: number;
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
  /** Optional preparation session for fighter1 → overrides plan1 per round. */
  preparation?: PreparationSession;
  /** Optional preparation session for fighter2 → overrides plan2 per round. */
  preparation2?: PreparationSession;
  /** Stamp `data.vitals` on every event (see SimulateRoundOptions.vitals). */
  vitals?: boolean;
};

/** HP / energy / equilibrium of one fighter right after an event. */
export type FighterVitals = {
  hp: number;
  energy: number;
  equilibrium: number;
};

/** `data.vitals` of an event: fighter id → vitals after the event. */
export type EventVitals = Record<string, FighterVitals>;

export type SimulateMatchResult = {
  winner: FighterSide | "draw";
  method: "ko" | "tko" | "decision";
  roundStats: RoundStats[];
  eventLog: GameEvent[];
  fighter1: FighterState;
  fighter2: FighterState;
  score1: number;
  score2: number;
  /** Engine version the fight was played with (see engineVersion.ts). */
  engineVersion: number;
};

type ActiveCombo = {
  def: ComboDef;
  /** Index of the next punch to throw. */
  step: number;
  modifiers: ComboModifiers;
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
  consecutiveHits: number;
  getup: GetupSequence | null;
  combo: ActiveCombo | null;
  combosUsed: number;
};

function cloneFighter(f: FighterState): FighterState {
  return {
    ...f,
    stats: { ...f.stats },
    skills: { ...f.skills },
    learnedCombos: [...f.learnedCombos],
    ...(f.primaries ? { primaries: { ...f.primaries } } : {}),
  };
}

function canAct(actor: Actor, tick: number): boolean {
  if (actor.state.isDown) return false;
  if (actor.state.cannotAttack || actor.state.staggerTicks > 0) return false;
  if (tick < actor.busyUntil) return false;
  return true;
}

function spendEnergy(
  actor: Actor,
  action: Action,
  phase: Phase,
  energyCostFactor = 1,
): void {
  const mods = getPhaseModifiers(phase);
  const cost = calculateEnergyCost(action, actor.state, {
    phaseEnergyCostMod: mods.energyCostMod,
    energyCostFactor,
  });
  actor.state.energy = Math.max(0, actor.state.energy - cost);
}

/**
 * Marks a clean hit that landed while the defender was in the recovery after
 * their own punch (the counter window the AI already aims at). Purely
 * descriptive: it reads state that was already decided and draws no RNG, so
 * fight outcomes for a seed are unchanged.
 */
function withCounterHit(
  events: GameEvent[],
  attackerId: string,
  actionId: string,
): GameEvent[] {
  const landed = events.findIndex((e) => e.type === "punch_landed");
  if (landed < 0) return events;
  const hit = events[landed]!;
  const counter: GameEvent = {
    type: "COUNTER_HIT",
    tick: hit.tick,
    target: hit.target,
    highlight: "none",
    category: "combat",
    ...(hit.phase !== undefined ? { phase: hit.phase } : {}),
    data: {
      attackerId,
      actionId,
      punchTarget: hit.data.punchTarget,
      damage: hit.data.damage,
    },
  };
  return [...events.slice(0, landed + 1), counter, ...events.slice(landed + 1)];
}

function applyDefensive(
  actor: Actor,
  opponent: Actor,
  action: Action,
  tick: number,
  phase: Phase,
): GameEvent[] {
  const events: GameEvent[] = [];
  actor.state.lastDefenseId = action.id;
  switch (action.id) {
    case "guardia":
      actor.state.guarding = true;
      break;
    case "esquiva":
    case "esquiva_adelante":
      actor.state.evasion = Math.min(0.9, actor.state.evasion + 0.35);
      break;
    case "juegoPies":
    case "juegoPies_atras":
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
    highlight: "none",
    category: "combat",
    phase,
    data: { actionId: action.id, kind: "defensive" },
  });
  return events;
}

function applyFootwork(
  action: Action,
  distance: CombatDistance,
  tick: number,
  phase: Phase,
  actorId: string,
): { distance: CombatDistance; events: GameEvent[] } {
  const events: GameEvent[] = [];
  const delta = action.distanceDelta ?? 0;
  if (!delta) {
    return { distance, events };
  }
  const next = shiftDistance(distance, delta);
  events.push({
    type: "info",
    tick,
    target: actorId,
    highlight: "none",
    category: "combat",
    phase,
    data: {
      actionId: action.id,
      kind: "footwork",
      distanceBefore: distance,
      distanceAfter: next,
      distanceDelta: delta,
    },
  });
  return { distance: next, events };
}

function resolveAction(
  actor: Actor,
  opponent: Actor,
  action: Action,
  rng: RNG,
  tick: number,
  phase: Phase,
  rules: KnockdownRules,
  energyCostFactor = 1,
  distance: CombatDistance,
  combo?: { id: string; step: number; modifiers: ComboModifiers },
): { events: GameEvent[]; distance: CombatDistance } {
  const events: GameEvent[] = [];
  let nextDistance = distance;
  actor.actions[action.id] = (actor.actions[action.id] ?? 0) + 1;
  spendEnergy(actor, action, phase, energyCostFactor);

  actor.state.tick = tick;
  opponent.state.tick = tick;
  actor.state.guarding = action.id === "guardia";

  // Counter window is only the recovery after a thrown punch, never the
  // punch's own execution; tickRegen opens it at busyUntil.
  const recovery =
    action.type === "offensive" ? (action.recoveryTicks ?? 0) : 0;
  actor.busyUntil = tick + action.ticks;
  actor.recoveryUntil = actor.busyUntil + recovery;
  actor.state.inRecovery = false;

  if (action.type === "offensive") {
    actor.punchesThrown += 1;
    const counterWindow = opponent.state.inRecovery;
    const result = resolveHit(actor.state, opponent.state, action, rng, {
      tick,
      phase,
      knockdownRules: rules,
      distance,
      tacticSelf: normalizeTactic(actor.engine.plan.tactica),
      tacticRival: normalizeTactic(opponent.engine.plan.tactica),
      ...(combo ? { combo } : {}),
    });

    events.push(
      ...(counterWindow
        ? withCounterHit(result.events, actor.state.id, action.id)
        : result.events),
    );
    if (result.hit && !result.hitToGuard) {
      actor.punchesLanded += 1;
      actor.damageDealt += result.damage;
      actor.consecutiveHits += 1;
      const cut = checkCut(opponent.state, result.damage, rng);
      events.push(...cut.events);
      if (result.knockedDown || result.events.some((e) => e.type === "KNOCKDOWN")) {
        actor.knockdownsScored += 1;
        opponent.getup = new GetupSequence(opponent.state, rng.fork(), {
          rules,
          countDurationTicks:
            typeof result.events.find((e) => e.type === "KNOCKDOWN")?.data
              ?.countDurationTicks === "number"
              ? (result.events.find((e) => e.type === "KNOCKDOWN")!.data
                  .countDurationTicks as number)
              : rules.countDurationTicks,
        });
      }
    } else if (result.hit && result.hitToGuard) {
      actor.consecutiveHits = 0;
    } else {
      actor.consecutiveHits = 0;
    }
  } else if (action.type === "defensive") {
    actor.consecutiveHits = 0;
    events.push(...applyDefensive(actor, opponent, action, tick, phase));
    if (action.distanceDelta) {
      const fw = applyFootwork(action, nextDistance, tick, phase, actor.state.id);
      nextDistance = fw.distance;
      events.push(...fw.events);
    }
  } else if (action.type === "movement" || action.distanceDelta) {
    actor.consecutiveHits = 0;
    const fw = applyFootwork(action, nextDistance, tick, phase, actor.state.id);
    nextDistance = fw.distance;
    events.push(...fw.events);
  } else {
    actor.consecutiveHits = 0;
    events.push({
      type: "info",
      tick,
      target: actor.state.id,
      highlight: "none",
      category: "combat",
      phase,
      data: { actionId: action.id, kind: action.type },
    });
  }

  return { events, distance: nextDistance };
}

function tickRegen(actor: Actor, tick: number): void {
  if (actor.state.preventKnockdownTicks > 0) {
    actor.state.preventKnockdownTicks -= 1;
  }

  if (actor.state.staggerTicks > 0 && !actor.state.isDown) {
    actor.state.staggerTicks -= 1;
    if (actor.state.staggerTicks <= 0) {
      actor.state.staggerTicks = 0;
      actor.state.cannotAttack = false;
    }
  }

  actor.state.inRecovery =
    tick >= actor.busyUntil && tick < actor.recoveryUntil;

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

  // Decay mitigation bonus / momentum slowly
  if (actor.state.mitigationBonus > 0) {
    actor.state.mitigationBonus = Math.max(0, actor.state.mitigationBonus - 0.005);
  }
  if (actor.state.momentum > 0) {
    actor.state.momentum = Math.max(0, actor.state.momentum - 0.01);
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
    combosUsed: actor.combosUsed,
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
    consecutiveHits: 0,
    getup: null,
    combo: null,
    combosUsed: 0,
  };
}

function comboEvent(
  actor: Actor,
  opponent: Actor,
  def: ComboDef,
  tick: number,
  phase: Phase,
): GameEvent {
  return {
    type: "combo",
    tick,
    target: actor.state.id,
    highlight: "major",
    category: "combat",
    phase,
    data: {
      comboId: def.id,
      name: def.name,
      punches: [...def.punches],
      exclusive: def.styles.length > 0,
      ritmoCost: def.ritmoCost,
      attackerId: actor.state.id,
      defenderId: opponent.state.id,
      ritmo: {
        [actor.state.id]: actor.state.ritmo,
        [opponent.state.id]: opponent.state.ritmo,
      },
    },
  };
}

/**
 * Next combo punch for an actor mid-combo, or null (combo dropped) when the
 * punch no longer reaches at this distance or energy does not cover it.
 */
function nextComboPunch(
  actor: Actor,
  distance: CombatDistance,
  phase: Phase,
): Action | null {
  const combo = actor.combo;
  if (!combo) return null;
  const id = combo.def.punches[combo.step];
  const action = id ? actor.engine.resolveId(id) : null;
  const ok =
    action !== null &&
    isDistanceValidForAction(action.validDistances, distance) &&
    actor.state.energy >=
      calculateEnergyCost(action, actor.state, {
        phaseEnergyCostMod: getPhaseModifiers(phase).energyCostMod,
        energyCostFactor: combo.modifiers.energyFactor,
      });
  if (!ok) {
    actor.combo = null;
    return null;
  }
  return action;
}

export type SimulateRoundOptions = {
  fighter1?: FighterState;
  fighter2?: FighterState;
  style1?: string;
  style2?: string;
  round?: number;
  /**
   * When true every event carries `data.vitals` (both fighters' HP, energy
   * and equilibrium right after it) so a player can draw the HUD from the
   * log. Read-only: results are identical with or without it.
   */
  vitals?: boolean;
};

function vitalsOf(f: FighterState): FighterVitals {
  return { hp: f.hp, energy: f.energy, equilibrium: f.equilibrium };
}

function stampVitals(
  events: readonly GameEvent[],
  fighters: readonly FighterState[],
): readonly GameEvent[] {
  const vitals: EventVitals = {};
  for (const f of fighters) vitals[f.id] = vitalsOf(f);
  for (const e of events) e.data = { ...e.data, vitals };
  return events;
}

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
  const rules = resolveKnockdownRules(config.knockdownRules);
  const rng = createRng(seed);
  const rng1 = rng.fork();
  const rng2 = rng.fork();
  const phaseRng = rng.fork();
  const phaseEngine = new PhaseEventEngine(phaseRng);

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
  resetRoundAccumulators(f1, rules);
  resetRoundAccumulators(f2, rules);
  resetRitmo(f1);
  resetRitmo(f2);

  const a = makeActor(f1, plan1, rng1, "fighter1");
  const b = makeActor(f2, plan2, rng2, "fighter2");

  let distance: CombatDistance = initialCombatDistance();

  const log = new EventLog();
  const emit = (...events: GameEvent[]): void => {
    log.pushMany(options.vitals ? stampVitals(events, [a.state, b.state]) : events);
  };
  emit({
    type: "round_start",
    tick: 0,
    target: "match",
    highlight: "none",
    category: "system",
    phase: Phase.INITIAL,
    data: { round: options.round ?? 1, seed, distance, ritmoMax: ritmoMax() },
  });

  let endedEarly = false;
  let method: "ko" | "tko" | null = null;
  let winner: FighterSide | null = null;
  let duration = ticks;
  let pauseUntil = 0;

  for (let tick = 0; tick < ticks; tick++) {
    const phase = getPhase(tick);
    a.state.tick = tick;
    b.state.tick = tick;

    tickRegen(a, tick);
    tickRegen(b, tick);

    // Get-up sequences — skip normal AI while down
    for (const actor of [a, b]) {
      if (actor.state.isDown) {
        if (!actor.getup) {
          actor.getup = new GetupSequence(actor.state, rng.fork(), { rules });
        }
        const gu = actor.getup.tick(tick, phase);
        emit(...gu.events);
        if (gu.finished) {
          actor.getup = null;
          if (gu.isKO) {
            endedEarly = true;
            method = "ko";
            winner = actor === a ? b.side : a.side;
            duration = tick + 1;
          }
        }
      }
    }
    if (endedEarly) break;

    if (tick < pauseUntil) {
      continue;
    }

    const order: Actor[] = rng.next() < 0.5 ? [a, b] : [b, a];

    for (const actor of order) {
      if (
        actor.state.isDown ||
        actor.state.cannotAttack ||
        actor.state.staggerTicks > 0
      ) {
        actor.combo = null;
      }
      if (actor.state.isDown) continue;
      if (!canAct(actor, tick)) continue;

      const opponent = actor === a ? b : a;

      // A downed boxer cannot be hit: the other waits out the count.
      if (opponent.state.isDown) {
        actor.combo = null;
        continue;
      }

      // Phase event before AI (shared bout distance)
      const applied = phaseEngine.rollPhaseEvent({
        tick,
        attacker: actor.state,
        defender: opponent.state,
        distance,
        consecutiveHits: actor.consecutiveHits,
      });

      let forcedAction: Action | null = null;
      let energyCostFactor = 1;
      if (applied) {
        emit(applied.gameEvent);
        if (applied.pauseTicks > 0) {
          pauseUntil = Math.max(pauseUntil, tick + applied.pauseTicks);
        }
        energyCostFactor = applied.energyCostFactor;
        if (applied.forcedActionId) {
          forcedAction = actor.engine.resolveId(applied.forcedActionId);
        }
      }

      const context = {
        opponent: opponent.state,
        tick,
        ticksPerRound: ticks,
        rivalInClinch: tick < opponent.clinchingUntil,
        phase,
        distance,
      };

      // An open combo keeps its order over forced phase actions; a new one
      // only opens when the AI is free to choose.
      let action = nextComboPunch(actor, distance, phase);
      if (!action && !forcedAction) {
        const def = actor.engine.chooseCombo(context);
        if (def && spendRitmo(actor.state, def.ritmoCost)) {
          actor.combo = {
            def,
            step: 0,
            modifiers: comboModifiers(def, actor.state.combosSkill),
          };
          actor.combosUsed += 1;
          emit(comboEvent(actor, opponent, def, tick, phase));
          action = nextComboPunch(actor, distance, phase);
        }
      }
      const combo = action ? actor.combo : null;
      if (!action) action = forcedAction ?? actor.engine.chooseAction(context);
      const resolved = resolveAction(
        actor,
        opponent,
        action,
        rng,
        tick,
        phase,
        rules,
        combo ? energyCostFactor * combo.modifiers.energyFactor : energyCostFactor,
        distance,
        combo
          ? { id: combo.def.id, step: combo.step, modifiers: combo.modifiers }
          : undefined,
      );
      if (combo) {
        combo.step += 1;
        if (combo.step >= combo.def.punches.length) actor.combo = null;
      }
      distance = normalizeDistance(resolved.distance);
      emit(...resolved.events);
    }

    // Terminal checks
    for (const [self, other] of [
      [a, b],
      [b, a],
    ] as const) {
      const ko = checkKO(self.state);
      emit(...ko.events);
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

  emit({
    type: endedEarly ? "match_end" : "round_end",
    tick: duration - 1,
    target: "match",
    highlight: endedEarly ? "epic" : "none",
    category: "system",
    phase: getPhase(Math.max(0, duration - 1)),
    data: { round: options.round ?? 1, method, winner, duration },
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
    eventLog: log.toJSON(),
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
  const rules = resolveKnockdownRules(_config.knockdownRules);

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
    resetRitmo(f);
    resetRoundAccumulators(f, rules);
    // Preserve lifetime knockdownsTotal across rounds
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

function planFromPreparation(
  prep: PreparationSession | undefined,
  roundIndex0: number,
  fallback: RoundPlan,
): RoundPlan {
  if (!prep) return fallback;
  const plan = prep.plansByRound[String(roundIndex0 + 1)];
  return plan ?? fallback;
}

/**
 * Full match simulation across `config.rounds`.
 * `plans[i]` supplies both fighters' RoundPlans for round i.
 * Optional `preparation` / `preparation2` override plans per round.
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
    const plan1 = planFromPreparation(options.preparation, r, pair.plan1);
    const plan2 = planFromPreparation(options.preparation2, r, pair.plan2);
    const result = simulateRound(config, plan1, plan2, roundSeed, {
      fighter1: cloneFighter(f1),
      fighter2: cloneFighter(f2),
      round: r + 1,
      ...(options.vitals ? { vitals: true } : {}),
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

  const finalEvent: GameEvent = {
    type: "match_end",
    tick: 0,
    target: "match",
    highlight: "epic",
    category: "system",
    data: {
      winner: matchWinner,
      method: matchMethod,
      score1: total1,
      score2: total2,
      engineVersion: ENGINE_VERSION,
    },
  };
  eventLog.push(
    ...(options.vitals ? stampVitals([finalEvent], [f1, f2]) : [finalEvent]),
  );

  return {
    winner: matchWinner,
    method: matchMethod,
    roundStats,
    eventLog,
    fighter1: f1,
    fighter2: f2,
    score1: total1,
    score2: total2,
    engineVersion: ENGINE_VERSION,
  };
}
