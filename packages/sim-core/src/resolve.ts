import { getStyleActionMods, tuningCatalog } from "./catalog.js";
import { reachAccuracyBonus } from "./body.js";
import {
  isDistanceValidForAction,
  normalizeDistance,
  type DistanceInput,
} from "./distance.js";
import {
  accumulateRoundDamage,
  checkRoundKnockdown,
  getStandingRoom,
  resolveKnockdownRules,
} from "./knockdown.js";
import type { ComboModifiers } from "./combos.js";
import type { Phase } from "./phase.js";
import {
  applyRitmoDelta,
  registerRitmoReceived,
  registerRitmoSuccess,
} from "./ritmo.js";
import type { RNG } from "./rng.js";
import {
  guardStyleAccuracyDelta,
  guardStyleDamageTakenMult,
  guardVsStyleRelation,
} from "./guardStyleMatchups.js";
import { matchupMultiplier, matchupRelation } from "./moveMatchups.js";
import { skillMultipliers } from "./skills.js";
import {
  normalizeTactic,
  tacticCombatMods,
  type TacticId,
} from "./tactics.js";
import {
  catalogGuardMitigation,
  resolveGuardIntercept,
} from "./targets.js";
import type {
  Action,
  FighterState,
  GameEvent,
  KnockdownRules,
} from "./types.js";

export type ResolveHitOptions = {
  /** Sim tick override for emitted events. */
  tick?: number;
  phase?: Phase | string;
  knockdownRules?: KnockdownRules;
  /** Shared bout distance; invalid → automatic miss. */
  distance?: DistanceInput;
  /** Set when this punch is step `step` (0-based) of a combo. */
  combo?: { id: string; step: number; modifiers: ComboModifiers };
  /** Attacker round tactic (defaults to normal). */
  tacticSelf?: TacticId;
  /** Defender round tactic (defaults to normal). */
  tacticRival?: TacticId;
};

export type ResolveHitResult = {
  hit: boolean;
  damage: number;
  equilibriumDamage: number;
  events: GameEvent[];
  /** Hit probability after clamp (exposed for tests / telemetry). */
  hitChance: number;
  knockedDown?: boolean;
  /** True when the punch was absorbed on a high guard. */
  blocked?: boolean;
  /** True when defender guard intercepted (hit-to-guard). */
  hitToGuard?: boolean;
  /** True when the miss was aided by defender evasion. */
  evaded?: boolean;
  /** True when action was invalid at current distance. */
  invalidDistance?: boolean;
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function actionAccuracy(action: Action): number {
  return action.accuracy ?? 0.5;
}

/** Post-punch ritmo of both fighters, keyed by id (HUD / log consumers). */
function ritmoSnapshot(
  attacker: FighterState,
  defender: FighterState,
): Record<string, number> {
  return { [attacker.id]: attacker.ritmo, [defender.id]: defender.ritmo };
}

function comboData(
  options: ResolveHitOptions,
): Record<string, unknown> {
  return options.combo
    ? { comboId: options.combo.id, comboStep: options.combo.step }
    : {};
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
  const distance = normalizeDistance(options.distance ?? "mid");

  // A downed boxer cannot be hit.
  if (defender.isDown) {
    return { hit: false, damage: 0, equilibriumDamage: 0, events, hitChance: 0 };
  }

  // Invalid distance → automatic miss (or ineligible if mode says so — same outcome).
  if (!isDistanceValidForAction(action.validDistances, distance)) {
    events.push({
      type: "punch_missed",
      tick,
      target: defender.id,
      highlight: "none",
      category: "combat",
      phase: options.phase !== undefined ? String(options.phase) : undefined,
      data: {
        actionId: action.id,
        attackerId: attacker.id,
        p: 0,
        invalidDistance: true,
        distance,
        punchTarget: action.punchTarget ?? "head",
        ritmo: ritmoSnapshot(attacker, defender),
        ...comboData(options),
      },
    });
    return {
      hit: false,
      damage: 0,
      equilibriumDamage: 0,
      events,
      hitChance: 0,
      invalidDistance: true,
    };
  }

  const skill = action.skill ?? 50;
  const curve = skillMultipliers(skill);
  const baseDamage = action.baseDamage ?? 0;
  const kFue = action.kFue ?? 0;
  const eqBase = action.equilibriumDamage ?? 0;

  // Legacy factorSkill kept as soft floor; skillCurve is the primary mult.
  const factorSkill =
    formulas.damage.skillFloor +
    (formulas.damage.skillCeiling - formulas.damage.skillFloor) * (skill / 100);

  let dañoBruto =
    baseDamage * factorSkill * curve.damageMult + attacker.stats.daño * kFue;

  // Style actionMods.damage (e.g. Fajador gancho +20%)
  if (styleMods.damage !== undefined) {
    dañoBruto *= 1 + styleMods.damage;
  }

  if (options.combo) {
    dañoBruto *= options.combo.modifiers.damageMult;
  }

  // Phase-event temporary damage modifier on attacker
  if (attacker.damageModifier && attacker.damageModifier !== 1) {
    dañoBruto *= attacker.damageModifier;
  }

  // Pokémon-like matchup vs last defensive stance.
  const defenseId = defender.lastDefenseId;
  const matchup = matchupRelation(action.id, defenseId);
  const matchupMult = matchupMultiplier(action.id, defenseId);
  dañoBruto *= matchupMult;

  const tacticMods = tacticCombatMods(
    normalizeTactic(options.tacticSelf),
    normalizeTactic(options.tacticRival),
  );
  dañoBruto *= tacticMods.damageMult;

  // Accuracy pipeline
  let p =
    actionAccuracy(action) * curve.accuracyMult +
    skill * formulas.accuracy.skillCoefficient +
    (attacker.stats.velocidad - defender.stats.velocidad) *
      formulas.accuracy.speedDifferenceCoefficient -
    defender.evasion -
    attacker.fatiguePenalty;
  if (matchup === "advantage") p += 0.04;
  if (matchup === "disadvantage") p -= 0.04;

  if (styleMods.accuracy !== undefined) {
    p += styleMods.accuracy;
  }
  // Catalog guard vs attacker style (ENGINE_VERSION 5).
  const guardStyleRel = guardVsStyleRelation(defender.guard, attacker.style);
  p += guardStyleAccuracyDelta(defender.guard, attacker.style);
  p += reachAccuracyBonus(action.id, distance, attacker.reachCm, defender.reachCm);
  if (options.combo) {
    p = (p + options.combo.modifiers.accuracyBonus) *
      options.combo.modifiers.accuracyMult;
  }
  if (attacker.accuracyModifier && attacker.accuracyModifier !== 1) {
    p *= attacker.accuracyModifier;
  }
  if (attacker.momentum) {
    p += attacker.momentum * 0.05;
  }
  p *= tacticMods.accuracyMult;

  p = clamp(p, formulas.accuracy.min, formulas.accuracy.max);

  const hit = rng.next() < p;
  if (!hit) {
    const evaded = defender.evasion > 0;
    if (evaded) {
      registerRitmoSuccess(defender, "evaded");
      defender.lastEvadeTick = tick;
    }
    events.push({
      type: "punch_missed",
      tick,
      target: defender.id,
      highlight: "none",
      category: "combat",
      phase: options.phase !== undefined ? String(options.phase) : undefined,
      data: {
        actionId: action.id,
        attackerId: attacker.id,
        p,
        evaded,
        distance,
        punchTarget: action.punchTarget ?? "head",
        matchup,
        matchupMult,
        defenseId,
        guardStyle: guardStyleRel,
        guardId: defender.guard,
        ritmo: ritmoSnapshot(attacker, defender),
        ...comboData(options),
      },
    });
    return {
      hit: false,
      damage: 0,
      equilibriumDamage: 0,
      events,
      hitChance: p,
      evaded,
    };
  }

  // Mitigation (defender absolute tactic helps; attacker RPS already in damage)
  const defenderTacticMods = tacticCombatMods(
    normalizeTactic(options.tacticRival),
    normalizeTactic(options.tacticSelf),
  );
  let mitigación =
    defender.stats.defensa /
    (defender.stats.defensa + formulas.mitigation.defenseCoefficient);

  if (defender.guarding) {
    mitigación += formulas.mitigation.guardBonus;
  }
  // Passive catalog mitigation (ENGINE_VERSION 5) — scaled so it does not
  // stack past a sensible feel with active guardBonus.
  mitigación += catalogGuardMitigation(defender.guard);
  mitigación += defender.mitigationBonus ?? 0;
  mitigación += defenderTacticMods.mitigationBonus;
  mitigación = Math.min(mitigación, formulas.mitigation.guardCap);

  const intercept = resolveGuardIntercept(defender, action);
  const styleDmgMult = guardStyleDamageTakenMult(defender.guard, attacker.style);
  let damage =
    dañoBruto * (1 - mitigación) * intercept.damageMult * styleDmgMult;
  let equilibriumDamage = eqBase;
  if (styleMods.damage !== undefined) {
    equilibriumDamage *= 1 + styleMods.damage;
  }
  equilibriumDamage *= 1 - mitigación;
  equilibriumDamage *= intercept.damageMult;
  equilibriumDamage *= styleDmgMult;

  defender.hp = Math.max(0, defender.hp - damage);
  defender.equilibrium = Math.max(0, defender.equilibrium - equilibriumDamage);

  // Round-damage knockdown system (REFACTOR v4)
  accumulateRoundDamage(defender, damage, rules);
  const standing = getStandingRoom(defender, rules);

  if (intercept.intercepted) {
    registerRitmoSuccess(attacker, "guardHit");
    registerRitmoReceived(defender, "guard");
  } else {
    registerRitmoSuccess(attacker, "hitLanded");
    registerRitmoReceived(defender, action.punchTarget === "body" ? "body" : "head");
  }
  // Strong variants only: extra ritmo on contact. New action ids → no ENGINE_VERSION bump.
  if (action.ritmoBonus && action.ritmoBonus > 0) {
    applyRitmoDelta(attacker, action.ritmoBonus);
  }

  const blocked = Boolean(defender.guarding) || intercept.intercepted;
  const eventType = intercept.intercepted ? "punch_blocked" : "punch_landed";
  events.push({
    type: eventType,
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
      blocked,
      hitToGuard: intercept.intercepted,
      interceptReason: intercept.reason,
      punchTarget: action.punchTarget ?? "head",
      distance,
      matchup,
      matchupMult,
      defenseId,
      guardStyle: guardStyleRel,
      guardId: defender.guard,
      guardStyleDamageMult: styleDmgMult,
      ritmo: ritmoSnapshot(attacker, defender),
      ...comboData(options),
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
    blocked,
    hitToGuard: intercept.intercepted,
  };
}
