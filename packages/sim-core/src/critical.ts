import type { RNG } from "./rng.js";
import type { FighterState, GameEvent } from "./types.js";

const CUT_DAMAGE_THRESHOLD = 25;
const CUT_CHANCE = 0.15;
const BLEED_PER_TICK = 0.5;
const TKO_KNOCKDOWNS = 3;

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
