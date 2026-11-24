import {
  getCounterDamageBonus,
  getStyleActionMods,
  tuningCatalog,
} from "./catalog.js";
import { checkKnockdown } from "./critical.js";
import {
  accumulateRoundDamage,
  checkRoundKnockdown,
  getStandingRoom,
  resolveKnockdownRules,
} from "./knockdown.js";
import type { Phase } from "./phase.js";
import type { RNG } from "./rng.js";
import type {
  Action,
  FighterState,
  GameEvent,
  KnockdownRules,
} from "./types.js";

export type ResolveHitOptions = {
  /** COUNTER_HIT pipeline: ×1.35 damage, ×0.5 mitigation. */
  isCounter?: boolean;
  /** Extra damage multiplier (e.g. Contragolpeador +25% → 1.25). */
  damageMultiplier?: number;
  /** Sim tick override for emitted events. */
  tick?: number;
  phase?: Phase | string;
  knockdownRules?: KnockdownRules;
};

export type ResolveHitResult = {
  hit: boolean;
  damage: number;
  equilibriumDamage: number;
  events: GameEvent[];
  /** Hit probability after clamp (exposed for tests / telemetry). */
  hitChance: number;
  knockedDown?: boolean;
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function actionAccuracy(action: Action): number {
  return action.accuracy ?? action.hitChance ?? 0.5;
}

/**
 * Resolve an offensive action against a defender.
 * Mutates `defender` HP / equilibrium on hit. Deterministic given `rng`.
 */
export function resolveHit(
  attacker: FighterState,
  defender: FighterState,
  action: Action,
  rng: RNG,
  options: ResolveHitOptions = {},
): ResolveHitResult {
  const tick = options.tick ?? attacker.tick ?? defender.tick ?? 0;
  const events: GameEvent[] = [];
  const formulas = tuningCatalog.formulas;
  const styleMods = getStyleActionMods(attacker.style, action.id);
  const rules = resolveKnockdownRules(options.knockdownRules);

  const skill = action.skill ?? 50;
  const baseDamage = action.baseDamage ?? 0;
  const kFue = action.kFue ?? 0;
  const eqBase = action.equilibriumDamage ?? 0;

  // factorSkill = 0.5 + 0.5 * (skill / 100)  ∈ [0.5, 1.0]
  const factorSkill =
    formulas.damage.skillFloor +
    (formulas.damage.skillCeiling - formulas.damage.skillFloor) * (skill / 100);

  let dañoBruto = baseDamage * factorSkill + attacker.stats.daño * kFue;

  // Style actionMods.damage (e.g. Fajador gancho +20%)
  if (styleMods.damage !== undefined) {
    dañoBruto *= 1 + styleMods.damage;
  }

  const extraMult = options.damageMultiplier ?? 1;
  if (extraMult !== 1) {
    dañoBruto *= extraMult;
  }

  // Phase-event temporary damage modifier on attacker
  if (attacker.damageModifier && attacker.damageModifier !== 1) {
    dañoBruto *= attacker.damageModifier;
  }

  // Accuracy pipeline
  let p =
    actionAccuracy(action) +
    skill * formulas.accuracy.skillCoefficient +
    (attacker.stats.velocidad - defender.stats.velocidad) *
      formulas.accuracy.speedDifferenceCoefficient -
    defender.evasion -
    attacker.fatiguePenalty;

  if (styleMods.accuracy !== undefined) {
    p += styleMods.accuracy;
  }
  if (attacker.accuracyModifier && attacker.accuracyModifier !== 1) {
    p *= attacker.accuracyModifier;
  }
  if (attacker.momentum) {
    p += attacker.momentum * 0.05;
  }

  p = clamp(p, formulas.accuracy.min, formulas.accuracy.max);

  const hit = rng.next() < p;
  if (!hit) {
    events.push({
      type: "punch_missed",
      tick,
      target: defender.id,
      highlight: "none",
      category: "combat",
      phase: options.phase !== undefined ? String(options.phase) : undefined,
      data: { actionId: action.id, attackerId: attacker.id, p },
    });
    return { hit: false, damage: 0, equilibriumDamage: 0, events, hitChance: p };
  }

  // Mitigation
  let mitigación =
    defender.stats.defensa /
    (defender.stats.defensa + formulas.mitigation.defenseCoefficient);

  if (defender.guarding) {
    mitigación += formulas.mitigation.guardBonus;
  }
  mitigación += defender.mitigationBonus ?? 0;
  mitigación = Math.min(mitigación, formulas.mitigation.guardCap);

  if (options.isCounter) {
    dañoBruto *= 1.35;
    mitigación *= 0.5;
    events.push({
      type: "COUNTER_HIT",
      tick,
      target: defender.id,
      highlight: "major",
      category: "combat",
      phase: options.phase !== undefined ? String(options.phase) : undefined,
      data: {
        actionId: action.id,
        attackerId: attacker.id,
        damageFactor: 1.35,
        mitigationFactor: 0.5,
      },
    });
  }

  const damage = dañoBruto * (1 - mitigación);
  let equilibriumDamage = eqBase;
  if (styleMods.damage !== undefined) {
    equilibriumDamage *= 1 + styleMods.damage;
  }
  if (extraMult !== 1) {
    equilibriumDamage *= extraMult;
  }
  if (options.isCounter) {
    equilibriumDamage *= 1.35;
  }
  equilibriumDamage *= 1 - mitigación;

  defender.hp = Math.max(0, defender.hp - damage);
  defender.equilibrium = Math.max(0, defender.equilibrium - equilibriumDamage);

  // Round-damage knockdown system (REFACTOR v4)
  accumulateRoundDamage(defender, damage, rules);
  const standing = getStandingRoom(defender, rules);

  events.push({
    type: "punch_landed",
    tick,
    target: defender.id,
    highlight: "none",
    category: "combat",
    phase: options.phase !== undefined ? String(options.phase) : undefined,
    data: {
      actionId: action.id,
      attackerId: attacker.id,
      damage,
      equilibriumDamage,
      mitigation: mitigación,
      roundDamage: standing.roundDamage,
      roundDamageThreshold: standing.threshold,
      fightResidualDamage: standing.residual,
      standingRoom: standing.remaining,
      standingRatio: standing.ratio,
    },
  });

  const kd = checkRoundKnockdown(defender, {
    damage,
    attackerId: attacker.id,
    action,
    rng,
    tick,
    rules,
    ...(options.phase !== undefined ? { phase: options.phase } : {}),
  });
  events.push(...kd.events);

  // Legacy equilibrium stagger path (ÉPICA 0–2) when not already downed by round KD
  if (!kd.knockedDown && defender.equilibrium <= 0) {
    defender.equilibrium = 0;
    defender.tick = tick;
    const legacy = checkKnockdown(defender, damage, rng);
    events.push(...legacy.events);
  }

  // Decay one-shot phase modifiers after a landed punch
  attacker.damageModifier = 1;
  attacker.accuracyModifier = 1;

  return {
    hit: true,
    damage,
    equilibriumDamage,
    events,
    hitChance: p,
    knockedDown: kd.knockedDown,
  };
}

/**
 * Counter window: original `attacker` is in recovery, `defender` can counter.
 * Roles swap for the hit resolution; Contragolpeador gets +25% damage.
 */
export function resolveCounter(
  attacker: FighterState,
  defender: FighterState,
  action: Action,
  rng: RNG,
  options: Omit<ResolveHitOptions, "isCounter" | "damageMultiplier"> = {},
): ResolveHitResult | null {
  if (!attacker.inRecovery || !defender.canCounter) {
    return null;
  }

  const counterBonus = getCounterDamageBonus(defender.style);
  const damageMultiplier = 1 + counterBonus;

  return resolveHit(defender, attacker, action, rng, {
    ...options,
    isCounter: true,
    damageMultiplier,
  });
}
