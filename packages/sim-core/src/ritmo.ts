import { tuningCatalog } from "./catalog.js";
import type { FighterState } from "./types.js";

/** Fractional combat modifiers driven by ritmo band. */
export type RitmoMod = {
  damage: number;
  accuracy: number;
  cost: number;
  evasion: number;
};

export type RitmoBand = "dominant" | "neutral" | "pressed" | "desperate";

export type RitmoHUD = {
  value: number;
  max: number;
  band: RitmoBand;
  /** HUD color token: gold / blue / orange / red. */
  color: "gold" | "blue" | "orange" | "red";
  label: string;
  /** When true, HUD should hide / ignore ritmo display. */
  frozen: boolean;
};

const ZERO_MOD: RitmoMod = {
  damage: 0,
  accuracy: 0,
  cost: 0,
  evasion: 0,
};

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** True while ritmo effects are disabled (orden: frozen at 50). */
export function isRitmoFrozen(): boolean {
  return tuningCatalog.ritmo.frozen === true;
}

/** Initial ritmo value from tuning (50). */
export function initRitmo(): number {
  return tuningCatalog.ritmo.initial;
}

/** Band for a raw ritmo value. */
export function getRitmoBand(ritmo: number): RitmoBand {
  const t = tuningCatalog.ritmo.thresholds;
  if (ritmo >= t.dominant) return "dominant";
  if (ritmo < t.pressed) return "desperate";
  if (ritmo < t.neutral) return "pressed";
  return "neutral";
}

/**
 * Apply a signed ritmo delta, clamped to [0, ritmoMax].
 * When frozen: force 50 and apply no change.
 * Returns the actual change applied.
 */
export function applyRitmoGain(fighter: FighterState, delta: number): number {
  if (isRitmoFrozen()) {
    fighter.ritmo = tuningCatalog.ritmo.initial;
    return 0;
  }
  const max = fighter.ritmoMax > 0 ? fighter.ritmoMax : tuningCatalog.ritmo.max;
  const before = fighter.ritmo;
  fighter.ritmo = clamp(before + delta, 0, max);
  return fighter.ritmo - before;
}

/**
 * Combat modifiers for the fighter's current ritmo band.
 * Frozen → all multipliers neutral (0 additive = ×1.0).
 */
export function getRitmoModifier(ritmo: number): RitmoMod {
  if (isRitmoFrozen()) return { ...ZERO_MOD };
  const mods = tuningCatalog.ritmo.modifiers;
  const band = getRitmoBand(ritmo);
  if (band === "dominant") return { ...mods.dominant };
  if (band === "pressed") return { ...mods.pressed };
  if (band === "desperate") return { ...mods.desperate };
  return { ...ZERO_MOD };
}

/**
 * Between-round ritmo recovery.
 * Always adds recoveryBetweenRounds; winners also get winRoundBonus.
 * Frozen → no-op (stays at initial).
 */
export function recoverRitmoBetweenRounds(
  fighter: FighterState,
  wonRound = false,
): number {
  if (isRitmoFrozen()) {
    fighter.ritmo = tuningCatalog.ritmo.initial;
    return 0;
  }
  const t = tuningCatalog.ritmo;
  let gain = t.recoveryBetweenRounds;
  if (wonRound) gain += t.winRoundBonus;
  return applyRitmoGain(fighter, gain);
}

/** Scaled hit-connected gain: min(damage * factor, max). */
export function ritmoGainHitConnected(damage: number): number {
  if (isRitmoFrozen()) return 0;
  const g = tuningCatalog.ritmo.gains.hitConnected;
  return Math.min(damage * g.factor, g.max);
}

/** Scaled hit-received change: max(damage * factor, max) with negative factor. */
export function ritmoGainHitReceived(damage: number): number {
  if (isRitmoFrozen()) return 0;
  const g = tuningCatalog.ritmo.gains.hitReceived;
  return Math.max(damage * g.factor, g.max);
}

/** HUD snapshot for UI (gold / blue / orange / red). */
export function getRitmoHUD(fighter: FighterState): RitmoHUD {
  const frozen = isRitmoFrozen();
  const value = frozen ? tuningCatalog.ritmo.initial : fighter.ritmo;
  const max = fighter.ritmoMax > 0 ? fighter.ritmoMax : tuningCatalog.ritmo.max;
  const band = getRitmoBand(value);
  const base = (() => {
    switch (band) {
      case "dominant":
        return { value, max, band, color: "gold" as const, label: "Dominante" };
      case "pressed":
        return {
          value,
          max,
          band,
          color: "orange" as const,
          label: "Presionado",
        };
      case "desperate":
        return {
          value,
          max,
          band,
          color: "red" as const,
          label: "Desesperado",
        };
      default:
        return { value, max, band, color: "blue" as const, label: "Neutro" };
    }
  })();
  return { ...base, frozen };
}
