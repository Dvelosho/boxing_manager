import {
  getCounterDamageBonus,
  getStyleActionMods,
  tuningCatalog,
} from "./catalog.js";
import type { RNG } from "./rng.js";
import type { Action, FighterState, GameEvent } from "./types.js";

export type ResolveHitOptions = {
  /** COUNTER_HIT pipeline: ×1.35 damage, ×0.5 mitigation. */
  isCounter?: boolean;
  /** Extra damage multiplier (e.g. Contragolpeador +25% → 1.25). */
  damageMultiplier?: number;
  /** Sim tick override for emitted events. */
  tick?: number;
};

export type ResolveHitResult = {
  hit: boolean;
  damage: number;
  equilibriumDamage: number;
  events: GameEvent[];
  /** Hit probability after clamp (exposed for tests / telemetry). */
  hitChance: number;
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

  p = clamp(p, formulas.accuracy.min, formulas.accuracy.max);

  const hit = rng.next() < p;
  if (!hit) {
    events.push({
      type: "punch_missed",
      tick,
      target: defender.id,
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
  mitigación = Math.min(mitigación, formulas.mitigation.guardCap);

  if (options.isCounter) {
    dañoBruto *= 1.35;
    mitigación *= 0.5;
    events.push({
      type: "COUNTER_HIT",
      tick,
      target: defender.id,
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

  events.push({
    type: "punch_landed",
    tick,
    target: defender.id,
    data: {
      actionId: action.id,
      attackerId: attacker.id,
      damage,
      equilibriumDamage,
      mitigation: mitigación,
    },
  });

  if (defender.equilibrium <= 0) {
    defender.equilibrium = 0;
    events.push({
      type: "STAGGER",
      tick,
      target: defender.id,
      data: {
        condition: "equilibrium <= 0",
        effects: [
          { type: "setEvasion", modifier: -0.5 },
          { type: "disableAttack", durationTicks: 18 },
        ],
      },
    });
    // Apply STAGGER evasion effect immediately
    defender.evasion = Math.max(-1, defender.evasion - 0.5);
  }

  return { hit: true, damage, equilibriumDamage, events, hitChance: p };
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
