import { tuningCatalog } from "./catalog.js";
import type { RNG } from "./rng.js";
import type { FighterState, GameEvent } from "./types.js";

const STAGGER_TICKS = 18;
const STAGGER_EVASION = -0.5;
const EQUILIBRIUM_RESET_FRACTION = 0.5;
const CUT_DAMAGE_THRESHOLD = 25;
const CUT_CHANCE = 0.15;
const BLEED_PER_TICK = 0.5;
const TKO_KNOCKDOWNS = 3;

export type CheckKnockdownResult = {
  staggered: boolean;
  knockedDown: boolean;
  probability: number;
  events: GameEvent[];
};

export type CheckKoResult = {
  ko: boolean;
  tko: boolean;
  events: GameEvent[];
};

export type CheckCutResult = {
  cut: boolean;
  bleed: number;
  events: GameEvent[];
};

/**
 * When equilibrium is depleted: apply STAGGER, reset pool to 50%, roll KNOCKDOWN.
 * Mutates `fighter`.
 */
export function checkKnockdown(
  fighter: FighterState,
  damage: number,
  rng: RNG,
): CheckKnockdownResult {
  const events: GameEvent[] = [];

  if (fighter.equilibrium > 0) {
    return { staggered: false, knockedDown: false, probability: 0, events };
  }

  const tick = fighter.tick;

  // STAGGER: 18 ticks, evasion -50%, cannot attack
  fighter.staggerTicks = STAGGER_TICKS;
  fighter.cannotAttack = true;
  fighter.evasion = Math.max(-1, fighter.evasion + STAGGER_EVASION);

  // Reset equilibrium to 50% of max (events.json KNOCKDOWN setEquilibrium 0.5)
  fighter.equilibrium = fighter.equilibriumMax * EQUILIBRIUM_RESET_FRACTION;

  events.push({
    type: "STAGGER",
    tick,
    target: fighter.id,
    highlight: "major",
    category: "combat",
    data: {
      durationTicks: STAGGER_TICKS,
      evasionModifier: STAGGER_EVASION,
      cannotAttack: true,
    },
  });

  const hpFrac = fighter.hpMax > 0 ? fighter.hp / fighter.hpMax : 0;
  const resistCoef =
    tuningCatalog.formulas.knockdown?.resistanceCoefficient ?? 0.004;
  const probability =
    (damage / fighter.hpMax) *
    (1 + (1 - hpFrac)) *
    (1 - fighter.stats.resistencia * resistCoef);

  const knockedDown = rng.next() < probability;
  if (knockedDown) {
    fighter.knockdownsThisRound += 1;
    events.push({
      type: "KNOCKDOWN",
      tick,
      target: fighter.id,
      highlight: "critical",
      category: "knockdown",
      data: {
        damage,
        probability,
        knockdownsThisRound: fighter.knockdownsThisRound,
        equilibriumReset: EQUILIBRIUM_RESET_FRACTION,
      },
    });
  }

  return { staggered: true, knockedDown, probability, events };
}

/**
 * Terminal outcomes: HP ≤ 0 → KO; 3 knockdowns in the round → TKO.
 */
export function checkKO(fighter: FighterState): CheckKoResult {
  const events: GameEvent[] = [];
  const tick = fighter.tick;

  if (fighter.hp <= 0) {
    fighter.hp = 0;
    events.push({
      type: "KO",
      tick,
      target: fighter.id,
      highlight: "epic",
      category: "system",
      data: { reason: "hp <= 0" },
    });
    return { ko: true, tko: false, events };
  }

  if (fighter.knockdownsThisRound >= TKO_KNOCKDOWNS) {
    events.push({
      type: "TKO",
      tick,
      target: fighter.id,
      highlight: "epic",
      category: "system",
      data: {
        reason: "knockdownsThisRound >= 3",
        knockdownsThisRound: fighter.knockdownsThisRound,
      },
    });
    return { ko: false, tko: true, events };
  }

  return { ko: false, tko: false, events };
}

/**
 * Chance for a cut when damage is heavy: bleed 0.5 HP/tick + visual "cut".
 */
export function checkCut(
  fighter: FighterState,
  damage: number,
  rng: RNG,
): CheckCutResult {
  const events: GameEvent[] = [];

  if (damage <= CUT_DAMAGE_THRESHOLD || rng.next() >= CUT_CHANCE) {
    return { cut: false, bleed: fighter.bleedPerTick, events };
  }

  fighter.bleedPerTick = BLEED_PER_TICK;
  fighter.visual = "cut";

  events.push({
    type: "CUT",
    tick: fighter.tick,
    target: fighter.id,
    highlight: "major",
    category: "combat",
    data: {
      damage,
      bleedPerTick: BLEED_PER_TICK,
      visual: "cut",
    },
  });

  return { cut: true, bleed: BLEED_PER_TICK, events };
}
