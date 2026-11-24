import { attemptGetup, resolveKnockdownRules } from "./knockdown.js";
import type { Phase } from "./phase.js";
import type { RNG } from "./rng.js";
import type { FighterState, GameEvent, KnockdownRules } from "./types.js";

export type GetupSequenceResult = {
  finished: boolean;
  isKO: boolean;
  events: GameEvent[];
};

/**
 * Referee count / get-up loop while a fighter is down.
 * Call once per tick; skips normal AI while `fighter.isDown`.
 */
export class GetupSequence {
  readonly fighter: FighterState;
  readonly rng: RNG;
  readonly rules: KnockdownRules;
  readonly countDurationTicks: number;
  private started = false;

  constructor(
    fighter: FighterState,
    rng: RNG,
    opts: {
      rules?: KnockdownRules;
      countDurationTicks?: number;
    } = {},
  ) {
    this.fighter = fighter;
    this.rng = rng;
    this.rules = resolveKnockdownRules(opts.rules);
    this.countDurationTicks =
      opts.countDurationTicks ?? this.rules.countDurationTicks;
  }

  /** Advance one tick of the count. Returns finished when stand or KO. */
  tick(tick: number, phase?: Phase | string): GetupSequenceResult {
    if (!this.fighter.isDown) {
      return { finished: true, isKO: false, events: [] };
    }

    this.started = true;
    this.fighter.downTicks = (this.fighter.downTicks ?? 0) + 1;
    this.fighter.cannotAttack = true;

    // Attempt get-up at the end of the count window (and each subsequent tick).
    if (this.fighter.downTicks < this.countDurationTicks) {
      return { finished: false, isKO: false, events: [] };
    }

    const result = attemptGetup(this.fighter, {
      rng: this.rng,
      tick,
      rules: this.rules,
      ...(phase !== undefined ? { phase } : {}),
    });

    if (result.success) {
      return { finished: true, isKO: false, events: result.events };
    }

    if (result.isKO) {
      return { finished: true, isKO: true, events: result.events };
    }

    // Failed but attempts remain — keep counting one more tick window
    this.fighter.downTicks = 0;
    return { finished: false, isKO: false, events: result.events };
  }

  get isActive(): boolean {
    return this.started && this.fighter.isDown;
  }
}
