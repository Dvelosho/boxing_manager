import { z } from "zod";
import phaseEventsJson from "../data/phaseEvents.json" with { type: "json" };
import { getPhase, Phase } from "./phase.js";
import type { RNG } from "./rng.js";
import type { FighterState, GameEvent } from "./types.js";

const EffectSchema = z
  .object({
    type: z.string(),
  })
  .passthrough();

const PhaseEventDefSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  weight: z.number().nonnegative(),
  condition: z.string(),
  /** Min ticks between firings for the same attacker→defender pair (0 = none). */
  cooldownTicks: z.number().int().nonnegative().default(0),
  template: z.string(),
  effects: z.array(EffectSchema),
});
export type PhaseEventDef = z.infer<typeof PhaseEventDefSchema>;

const PhaseEventsFileSchema = z.object({
  version: z.string(),
  phases: z.object({
    initial: z.object({ events: z.array(PhaseEventDefSchema) }),
    middle: z.object({ events: z.array(PhaseEventDefSchema) }),
    final: z.object({ events: z.array(PhaseEventDefSchema) }),
  }),
});

export type PhaseEventsConfig = z.infer<typeof PhaseEventsFileSchema>;

const defaultConfig: PhaseEventsConfig =
  PhaseEventsFileSchema.parse(phaseEventsJson);

export type PhaseEventContext = {
  tick: number;
  attacker: FighterState;
  defender: FighterState;
  distance?: "long" | "mid" | "medium" | "close";
  consecutiveHits?: number;
  /** Optional forced rng value for condition `rng < x` (tests). */
  conditionRng?: number;
};

export type AppliedPhaseEvent = {
  event: PhaseEventDef;
  message: string;
  forcedActionId: string | null;
  chainActions: string[];
  damageModifier: number;
  accuracyModifier: number;
  energyCostFactor: number;
  pauseTicks: number;
  gameEvent: GameEvent;
};

function frac(n: number, max: number): number {
  return max > 0 ? n / max : 0;
}

/**
 * Evaluate a catalog condition string against the current context.
 * Supports the operators used in data/phaseEvents.json.
 */
export function evaluatePhaseCondition(
  condition: string,
  ctx: PhaseEventContext,
  rng: RNG,
): boolean {
  const c = condition.trim();
  if (c === "true") return true;
  if (c === "false" || c === "never") return false;

  const a = ctx.attacker;
  const d = ctx.defender;
  const energy = frac(a.energy, a.energyMax);
  const hp = frac(a.hp, a.hpMax);
  const equilibrium = frac(a.equilibrium, a.equilibriumMax);
  const style = a.style;
  const tick = ctx.tick;
  const consecutiveHits = ctx.consecutiveHits ?? 0;
  // Normalize legacy "medium" → "mid" for DSL checks.
  const rawDistance = ctx.distance ?? "mid";
  const distance =
    rawDistance === "medium" ? "mid" : rawDistance;
  const hpDifference = Math.abs(frac(a.hp, a.hpMax) - frac(d.hp, d.hpMax));
  const rngValue = ctx.conditionRng ?? rng.next();

  const env: Record<string, unknown> = {
    style,
    energy,
    hp,
    equilibrium,
    tick,
    consecutiveHits,
    rng: rngValue,
    hpDifference,
    distance,
    attacker: {
      inRecovery: a.inRecovery,
      style: a.style,
      energy: frac(a.energy, a.energyMax),
      hp: frac(a.hp, a.hpMax),
    },
    defender: {
      style: d.style,
      energy: frac(d.energy, d.energyMax),
      hp: frac(d.hp, d.hpMax),
    },
    both: {
      energy: Math.min(
        frac(a.energy, a.energyMax),
        frac(d.energy, d.energyMax),
      ),
    },
  };

  // Token-safe evaluation for the small DSL used in phaseEvents.json
  try {
    return evalCondition(c, env, distance);
  } catch {
    return false;
  }
}

function evalCondition(
  expr: string,
  env: Record<string, unknown>,
  distance: string,
): boolean {
  // Handle && / || at top level
  if (expr.includes("||")) {
    return expr.split("||").some((part) => evalCondition(part.trim(), env, distance));
  }
  if (expr.includes("&&")) {
    return expr.split("&&").every((part) => evalCondition(part.trim(), env, distance));
  }

  const e = expr.trim();

  // distance.close / mid / long (medium accepted as mid)
  if (e === "distance.close") return distance === "close";
  if (e === "distance.mid" || e === "distance.medium") {
    return distance === "mid" || distance === "medium";
  }
  if (e === "distance.long") return distance === "long";

  // style == 'x' / style != 'x'
  let m = e.match(/^style\s*(==|!=)\s*'([^']+)'$/);
  if (m) {
    const ok = env.style === m[2];
    return m[1] === "==" ? ok : !ok;
  }

  // defender.style == 'x'
  m = e.match(/^defender\.style\s*(==|!=)\s*'([^']+)'$/);
  if (m) {
    const def = env.defender as { style: string };
    const ok = def.style === m[2];
    return m[1] === "==" ? ok : !ok;
  }

  // attacker.inRecovery
  if (e === "attacker.inRecovery") {
    return Boolean((env.attacker as { inRecovery: boolean }).inRecovery);
  }
  if (e === "!attacker.inRecovery") {
    return !(env.attacker as { inRecovery: boolean }).inRecovery;
  }

  // both.energy < 0.30
  m = e.match(/^both\.energy\s*(<|>|<=|>=|==)\s*([0-9.]+)$/);
  if (m) {
    const both = env.both as { energy: number };
    return cmp(both.energy, m[1]!, Number(m[2]));
  }

  // numeric: energy|hp|equilibrium|tick|consecutiveHits|rng|hpDifference
  m = e.match(
    /^(energy|hp|equilibrium|tick|consecutiveHits|rng|hpDifference)\s*(<|>|<=|>=|==)\s*([0-9.]+)$/,
  );
  if (m) {
    const left = Number(env[m[1]!]);
    return cmp(left, m[2]!, Number(m[3]));
  }

  return false;
}

function cmp(left: number, op: string, right: number): boolean {
  switch (op) {
    case "<":
      return left < right;
    case ">":
      return left > right;
    case "<=":
      return left <= right;
    case ">=":
      return left >= right;
    case "==":
      return Math.abs(left - right) < 1e-9;
    default:
      return false;
  }
}

function effectRecipient(
  effect: PhaseEventDef["effects"][number],
  context: PhaseEventContext,
): FighterState {
  return (effect as { target?: string }).target === "defender"
    ? context.defender
    : context.attacker;
}

function renderTemplate(
  template: string,
  ctx: PhaseEventContext,
): string {
  return template
    .replaceAll("{attacker}", ctx.attacker.id)
    .replaceAll("{defender}", ctx.defender.id);
}

function cooldownKey(event: PhaseEventDef, ctx: PhaseEventContext): string {
  return `${event.id}|${ctx.attacker.id}|${ctx.defender.id}`;
}

export class PhaseEventEngine {
  readonly rng: RNG;
  readonly config: PhaseEventsConfig;
  /** cooldownKey → last fired tick */
  private readonly lastFired = new Map<string, number>();

  constructor(rng: RNG, config: PhaseEventsConfig = defaultConfig) {
    this.rng = rng;
    this.config = PhaseEventsFileSchema.parse(config);
  }

  poolFor(phase: Phase): PhaseEventDef[] {
    return this.config.phases[phase].events;
  }

  /**
   * Roll a weighted phase event for the current tick pool.
   * Returns null when no eligible event fires.
   */
  rollPhaseEvent(context: PhaseEventContext): AppliedPhaseEvent | null {
    const phase = getPhase(context.tick);
    const pool = this.poolFor(phase);
    const eligible: PhaseEventDef[] = [];
    for (const ev of pool) {
      if (ev.cooldownTicks > 0) {
        const last = this.lastFired.get(cooldownKey(ev, context));
        if (last !== undefined && context.tick - last < ev.cooldownTicks) {
          continue;
        }
      }
      if (evaluatePhaseCondition(ev.condition, context, this.rng)) {
        eligible.push(ev);
      }
    }
    if (eligible.length === 0) return null;

    const totalWeight = eligible.reduce((s, e) => s + e.weight, 0);
    if (totalWeight <= 0) return null;

    let roll = this.rng.next() * totalWeight;
    let chosen = eligible[eligible.length - 1]!;
    for (const ev of eligible) {
      roll -= ev.weight;
      if (roll <= 0) {
        chosen = ev;
        break;
      }
    }

    if (chosen.cooldownTicks > 0) {
      this.lastFired.set(cooldownKey(chosen, context), context.tick);
    }
    return this.applyEffects(chosen, context);
  }

  applyEffects(
    event: PhaseEventDef,
    context: PhaseEventContext,
  ): AppliedPhaseEvent {
    const phase = getPhase(context.tick);
    let forcedActionId: string | null = null;
    const chainActions: string[] = [];
    let damageModifier = 1;
    let accuracyModifier = 1;
    let energyCostFactor = 1;
    let pauseTicks = 0;

    for (const effect of event.effects) {
      const type = String(effect.type);
      switch (type) {
        case "forceAction": {
          const action = String((effect as { action?: string }).action ?? "");
          const target = String((effect as { target?: string }).target ?? "attacker");
          if (target === "attacker" && action) forcedActionId = action;
          break;
        }
        case "chainActions": {
          const actions = (effect as { actions?: string[] }).actions ?? [];
          chainActions.push(...actions);
          if (!forcedActionId && actions[0]) forcedActionId = actions[0];
          break;
        }
        // One-shot modifiers (consumed by the recipient's next landed punch):
        // a new event replaces a pending one instead of compounding with it.
        case "applyDamageModifier": {
          const factor = Number((effect as { factor?: number }).factor ?? 1);
          damageModifier *= factor;
          effectRecipient(effect, context).damageModifier = factor;
          break;
        }
        case "applyAccuracyModifier": {
          const factor = Number((effect as { factor?: number }).factor ?? 1);
          accuracyModifier *= factor;
          effectRecipient(effect, context).accuracyModifier = factor;
          break;
        }
        case "applyEnergyCost": {
          const amount = Number(
            (effect as { amount?: number; factor?: number }).amount ??
              (effect as { factor?: number }).factor ??
              1,
          );
          energyCostFactor *= amount;
          break;
        }
        case "applyMitigationBonus":
          context.attacker.mitigationBonus =
            (context.attacker.mitigationBonus || 0) +
            Number((effect as { amount?: number }).amount ?? 0);
          break;
        case "applyMomentum":
          context.attacker.momentum =
            (context.attacker.momentum || 0) +
            Number((effect as { amount?: number }).amount ?? 0);
          break;
        case "drainEnergy": {
          const amount = Number((effect as { amount?: number }).amount ?? 0);
          const target = String((effect as { target?: string }).target ?? "attacker");
          const drain = (f: FighterState) => {
            f.energy = Math.max(0, f.energy - f.energyMax * amount);
          };
          if (target === "both") {
            drain(context.attacker);
            drain(context.defender);
          } else if (target === "defender") {
            drain(context.defender);
          } else {
            drain(context.attacker);
          }
          break;
        }
        case "applyFatigue": {
          const amount = Number((effect as { amount?: number }).amount ?? 0);
          const target = String((effect as { target?: string }).target ?? "defender");
          const f = target === "attacker" ? context.attacker : context.defender;
          f.fatiguePenalty = (f.fatiguePenalty || 0) + amount;
          break;
        }
        case "applyEnergyRegen": {
          const amount = Number((effect as { amount?: number }).amount ?? 0);
          context.attacker.energy = Math.min(
            context.attacker.energyMax,
            context.attacker.energy + context.attacker.energyMax * amount,
          );
          break;
        }
        case "pauseCombat":
          pauseTicks = Math.max(
            pauseTicks,
            Number((effect as { durationTicks?: number }).durationTicks ?? 0),
          );
          break;
        case "preventKnockdown":
          context.defender.preventKnockdownTicks = Math.max(
            context.defender.preventKnockdownTicks || 0,
            Number((effect as { durationTicks?: number }).durationTicks ?? 0),
          );
          break;
        case "reduceDistance":
        case "targetBody":
          // Informational / distance hint — match layer may consume via data.
          break;
        default:
          break;
      }
    }

    const message = renderTemplate(event.template, context);
    const gameEvent: GameEvent = {
      type: "phase_event",
      tick: context.tick,
      target: context.attacker.id,
      highlight: "phase",
      category: "phase",
      phase,
      data: {
        eventId: event.id,
        name: event.name,
        message,
        forcedActionId,
        chainActions,
        damageModifier,
        accuracyModifier,
        energyCostFactor,
        pauseTicks,
      },
    };

    return {
      event,
      message,
      forcedActionId,
      chainActions,
      damageModifier,
      accuracyModifier,
      energyCostFactor,
      pauseTicks,
      gameEvent,
    };
  }
}
