import {
  getStyleEntry,
  normalizeStyleId,
  tuningCatalog,
} from "./catalog.js";
import { comboPunchIds, listCombos } from "./combos.js";
import { ritmoCombosConfig } from "./ritmo.js";
import type { FighterState, GuardId, StanceId, StyleId } from "./types.js";

/** Primary attributes allocated on the boxer. */
export type PrimaryStats = {
  fuerza: number;
  agilidad: number;
  vitalidad: number;
};

/** Derived combat secondaries (pre / post style mods). */
export type SecondaryStats = {
  daño: number;
  defensa: number;
  velocidad: number;
  equilibrio: number;
  resistencia: number;
  energia: number;
};

export type SecondaryModKey = keyof SecondaryStats;

/** Fractional modifiers keyed like styles.json secondaryMods. */
export type SecondaryMods = Partial<Record<SecondaryModKey, number>>;

export const SECONDARY_KEYS: readonly SecondaryModKey[] = [
  "daño",
  "defensa",
  "velocidad",
  "equilibrio",
  "resistencia",
  "energia",
];

/**
 * Weight of each primary in every secondary, before style mods. Terms are
 * summed in this order (float sums are order-sensitive and the sim must stay
 * bit-identical).
 */
export const SECONDARY_FORMULAS: Readonly<
  Record<SecondaryModKey, readonly (readonly [keyof PrimaryStats, number])[]>
> = {
  daño: [["fuerza", 0.65], ["agilidad", 0.15]],
  defensa: [["agilidad", 0.5], ["vitalidad", 0.3]],
  velocidad: [["agilidad", 0.8], ["fuerza", 0.1]],
  equilibrio: [["vitalidad", 0.45], ["fuerza", 0.25], ["agilidad", 0.2]],
  resistencia: [["vitalidad", 0.6], ["fuerza", 0.15]],
  energia: [["vitalidad", 0.5], ["fuerza", 0.25]],
};

/** Resolve style secondaryMods from styles.json; empty/unknown → {}. */
export function getStyleSecondaryMods(estilo: string): SecondaryMods {
  const entry = getStyleEntry(estilo);
  if (!entry) return {};
  return entry.secondaryMods as SecondaryMods;
}

function applyMods(base: SecondaryStats, mods: SecondaryMods): SecondaryStats {
  const out = { ...base };
  for (const key of SECONDARY_KEYS) {
    const m = mods[key];
    if (m !== undefined) {
      out[key] = base[key] * (1 + m);
    }
  }
  return out;
}

/**
 * Derive secondary combat stats from primaries, then apply style + optional mods.
 * Style mods come from packages/sim-core/data/styles.json.
 */
export function deriveSecondaries(
  base: PrimaryStats,
  estilo: string,
  mods?: SecondaryMods,
): SecondaryStats {
  const raw = Object.fromEntries(
    SECONDARY_KEYS.map((key) => {
      const [first, ...rest] = SECONDARY_FORMULAS[key];
      let value = base[first![0]] * first![1];
      for (const [stat, weight] of rest) value += base[stat] * weight;
      return [key, value];
    }),
  ) as SecondaryStats;

  const styleMods = getStyleSecondaryMods(estilo);
  const afterStyle = applyMods(raw, styleMods);
  if (!mods || Object.keys(mods).length === 0) {
    return afterStyle;
  }
  return applyMods(afterStyle, mods);
}

/** Move skills + combos progression carried into a bout. */
export type FighterCombatProfile = {
  skills?: Record<string, number>;
  combosSkill?: number;
  learnedCombos?: string[];
};

/**
 * Fighters built without a profile (default sims, balance harness) know every
 * combo at combos.defaultSimSkill — the same flat skill the sim uses for punches.
 */
function defaultCombatProfile(): Required<FighterCombatProfile> {
  const skill = ritmoCombosConfig.combos.defaultSimSkill;
  return {
    skills: Object.fromEntries(comboPunchIds().map((id) => [id, skill])),
    combosSkill: skill,
    learnedCombos: listCombos().map((c) => c.id),
  };
}

/**
 * Build a full initial FighterState from primaries + style + stance/guard.
 * Max vitals use data/tuning.json coefficients.
 */
export function initFighterState(
  base: PrimaryStats,
  estilo: string,
  postura: StanceId,
  guardia: GuardId,
  id = "fighter",
  combat?: FighterCombatProfile,
): FighterState {
  const progression = combat
    ? {
        skills: { ...(combat.skills ?? {}) },
        combosSkill: combat.combosSkill ?? 0,
        learnedCombos: [...(combat.learnedCombos ?? [])],
      }
    : defaultCombatProfile();
  const secondaries = deriveSecondaries(base, estilo);
  const t = tuningCatalog.stats;

  const hpMax = t.hpBase + base.vitalidad * t.hpPerVitalidad;
  const energyMax = t.energyBase + secondaries.energia * t.energyPerSecondary;
  const equilibriumMax =
    t.equilibriumBase + secondaries.equilibrio * t.equilibriumPerSecondary;

  const resistencia = secondaries.resistencia;
  const kd = tuningCatalog.combat.knockdownRules;
  const baseThreshold = kd?.baseThreshold ?? 35;
  const resistCoef = kd?.resistenciaCoefficient ?? 0.4;
  const vitCoef = kd?.vitalidadCoefficient ?? 0.2;
  const fueCoef = kd?.fuerzaCoefficient ?? 0.12;
  const minT = kd?.minThreshold ?? 20;
  const maxT = kd?.maxThreshold ?? 80;
  const threshold = Math.min(
    maxT,
    Math.max(
      minT,
      baseThreshold +
        resistencia * resistCoef +
        base.vitalidad * vitCoef +
        base.fuerza * fueCoef,
    ),
  );

  return {
    id,
    hp: hpMax,
    hpMax,
    energy: energyMax,
    energyMax,
    equilibrium: equilibriumMax,
    equilibriumMax,
    stance: postura,
    guard: guardia,
    style: normalizeStyleId(estilo) as StyleId,
    stats: secondaries,
    primaries: { ...base },
    evasion: 0,
    lastDefenseId: null,
    fatiguePenalty: 0,
    guarding: false,
    inRecovery: false,
    tick: 0,
    staggerTicks: 0,
    cannotAttack: false,
    knockdownsThisRound: 0,
    knockdownsTotal: 0,
    roundDamage: 0,
    roundDamageThreshold: threshold,
    fightResidualDamage: 0,
    getupAttemptsRemaining:
      tuningCatalog.combat.knockdownRules?.maxGetupAttempts ?? 3,
    isDown: false,
    downTicks: 0,
    getupRolls: 0,
    lastKnockdownEvent: null,
    visual: null,
    bleedPerTick: 0,
    damageModifier: 1,
    accuracyModifier: 1,
    mitigationBonus: 0,
    momentum: 0,
    preventKnockdownTicks: 0,
    getupPenalty: 0,
    ritmo: 0,
    ritmoStreak: 0,
    lastEvadeTick: -1,
    ...progression,
  };
}
