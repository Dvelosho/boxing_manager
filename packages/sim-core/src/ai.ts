import { actionIdFamily } from "./actionAliases.js";
import {
  actionsCatalog,
  getCatalogAction,
  getStyleEntry,
  type CatalogAction,
} from "./catalog.js";
import {
  availableCombos,
  comboModifiers,
  getCombo,
  isComboAvailable,
  isComboValidAtDistance,
  isExclusiveCombo,
  type ComboDef,
} from "./combos.js";
import {
  footworkDeltaToward,
  isDistanceValidForAction,
  normalizeDistance,
  type CombatDistance,
  type DistanceInput,
} from "./distance.js";
import { calculateEnergyCost } from "./economy.js";
import { getPhase, getPhaseModifiers, Phase } from "./phase.js";
import { ritmoCombosConfig, ritmoMax, type ComboWindow } from "./ritmo.js";
import type { RNG } from "./rng.js";
import {
  defenseWeightsForPlan,
  offenseWeightsForPlan,
  weightedIndex,
} from "./slotPercents.js";
import { normalizeTactic, tacticCombatMods } from "./tactics.js";
import {
  DEFENSE_SLOT_KEYS,
  OFFENSE_SLOT_KEYS,
  type Action,
  type FighterState,
  type RoundPlan,
} from "./types.js";

const ENERGY_CRITICAL = 0.3;
const HP_CRITICAL = 0.4;
const HP_SURVIVAL_BONUS = 0.3;
const PREFERRED_ACTION_BONUS = 0.2;

const OFFENSIVE_IDS = new Set(
  Object.values(actionsCatalog.actions)
    .filter((a) => a.type === "offensive")
    .map((a) => a.id),
);
const DEFENSIVE_IDS = new Set(
  Object.values(actionsCatalog.actions)
    .filter((a) => a.type === "defensive")
    .map((a) => a.id),
);
const FOOTWORK_IDS = new Set(
  Object.values(actionsCatalog.actions)
    .filter((a) => a.type === "movement" || a.category === "footwork")
    .map((a) => a.id),
);
const RECOVERY_IDS = ["respiro", "clinch", "juegoPies"] as const;
const HEAVY_OFFENSE = [
  "uppercut",
  "gancho",
  "hook",
  "directo",
  "cross",
  "jab",
] as const;

export type CombatContext = {
  opponent: FighterState;
  /** Current tick within the round (0-based). */
  tick: number;
  ticksPerRound: number;
  /** Opponent is holding/clinching — offensive slots are not viable. */
  rivalInClinch?: boolean;
  /** Shared bout distance (mid replaces legacy medium). */
  distance?: DistanceInput;
  /** Round phase; when omitted, derived from `tick` via getPhase(). */
  phase?: Phase;
};

function catalogToAction(entry: CatalogAction, skill = 50): Action {
  const type =
    entry.type === "offensive" ||
    entry.type === "defensive" ||
    entry.type === "special" ||
    entry.type === "movement" ||
    entry.type === "utility" ||
    entry.type === "idle"
      ? entry.type
      : "idle";

  return {
    id: entry.id,
    type,
    cost: entry.baseEnergyCost ?? 0,
    ticks: entry.baseTicks ?? 1,
    skill,
    kFue: entry.kFue ?? 0,
    baseDamage: entry.baseDamage ?? 0,
    accuracy: entry.accuracy ?? 0.5,
    equilibriumDamage: entry.equilibriumDamage ?? 0,
    recoveryTicks: entry.recoveryTicks,
    category: entry.category as Action["category"],
    target: type === "defensive" && entry.id === "respiro" ? "self" : "opponent",
    punchTarget: entry.punchTarget,
    validDistances: entry.validDistances,
    distanceDelta: entry.distanceDelta,
    ...(entry.ritmoBonus !== undefined ? { ritmoBonus: entry.ritmoBonus } : {}),
    tier: entry.tier,
  };
}

function idleAction(): Action {
  return {
    id: "idle",
    type: "idle",
    cost: 0,
    ticks: 1,
    skill: 0,
    kFue: 0,
    baseDamage: 0,
    accuracy: 0,
    equilibriumDamage: 0,
    target: "self",
  };
}

function resolvePhase(context: CombatContext): Phase {
  return context.phase ?? getPhase(context.tick);
}

/**
 * Round-plan + style-driven combat AI.
 * Deterministic given the injected RNG (no Math.random / Date.now).
 */
export class DecisionEngine {
  readonly fighter: FighterState;
  readonly plan: RoundPlan;
  readonly rng: RNG;

  constructor(fighter: FighterState, plan: RoundPlan, rng: RNG) {
    this.fighter = fighter;
    this.plan = plan;
    this.rng = rng;
  }

  /** Slot ids in priority order (slot1 > … > slot7). */
  slotIds(): Array<string | null> {
    return [
      this.plan.slot1,
      this.plan.slot2,
      this.plan.slot3,
      this.plan.slot4 ?? null,
      this.plan.slot5 ?? null,
      this.plan.slot6 ?? null,
      this.plan.slot7 ?? null,
    ];
  }

  chooseAction(context: CombatContext): Action {
    if (this.fighter.cannotAttack || this.fighter.staggerTicks > 0) {
      return this.resolveId("guardia") ?? idleAction();
    }

    const phase = resolvePhase(context);
    const mods = getPhaseModifiers(phase);
    const distance = normalizeDistance(context.distance ?? "mid");

    const energyFrac =
      this.fighter.energyMax > 0
        ? this.fighter.energy / this.fighter.energyMax
        : 0;
    const hpFrac =
      this.fighter.hpMax > 0 ? this.fighter.hp / this.fighter.hpMax : 0;
    const rivalStaggering =
      context.opponent.cannotAttack || context.opponent.staggerTicks > 0;

    // Low energy: ignore offensive slots, prioritize recovery tools
    if (energyFrac < ENERGY_CRITICAL) {
      return this.pickWeighted(RECOVERY_IDS, context, mods) ?? idleAction();
    }

    // Rival staggering: ignore defensive slots, throw the heaviest punch
    if (rivalStaggering) {
      const heavy = this.firstAffordable(HEAVY_OFFENSE, mods, distance);
      if (heavy) return heavy;
    }

    // Survival bias when hurt
    if (hpFrac < HP_CRITICAL && this.rng.next() < HP_SURVIVAL_BONUS) {
      const survival = this.pickWeighted(["clinch", "respiro"], context, mods);
      if (survival) return survival;
    }

    // Percent-weighted selection over plan slots (ENGINE_VERSION 4).
    // Offense vs defense lean uses tactic/phase biases; within a group,
    // slot percents are the selection weights. Unaffordable picks fall back
    // to a cheaper viable move in the same group.
    const picked = this.chooseWeightedSlots(context, phase, mods, distance);
    if (picked) return picked;

    // No viable offensive at this distance → try footwork toward preference
    const footwork = this.chooseFootwork(context, mods, distance);
    if (footwork) return footwork;

    return this.chooseAdaptive(context, mods);
  }

  /**
   * Combo decision (deterministic, no RNG). Returns the combo to open now or null.
   * - Needs: not staggered, rival not clinching/down, energy ≥ ai.minEnergyFraction.
   * - Candidates: learned, style allowed and requirements met, ritmo ≥ cost,
   *   valid at the current distance, total discounted energy affordable.
   * - Common combos: style trigger ("affordable" fires as soon as paid;
   *   "rivalInRecovery" waits for the rival's post-punch recovery unless ritmo
   *   reached fireAnywayAtRitmo, default max) and, for styles with
   *   preferredPunches, at least one preferred punch.
   * - Exclusive combos (own style only): skip the trigger and the punch filter;
   *   if the combo has a `window` (rivalInRecovery / rivalGuarding /
   *   afterEvade) it only opens while that situation holds.
   * - Pick: exclusive first (ai.exclusiveScoreBonus), then most preferred
   *   punches, then the higher ritmo cost, then catalog order.
   */
  chooseCombo(context: CombatContext): ComboDef | null {
    const f = this.fighter;
    if (f.cannotAttack || f.staggerTicks > 0) return null;
    if (context.rivalInClinch || context.opponent.isDown) return null;
    const ai = ritmoCombosConfig.combos.ai;
    const energyFrac = f.energyMax > 0 ? f.energy / f.energyMax : 0;
    if (energyFrac < ai.minEnergyFraction) return null;

    const styleAi = ai.styles[f.style] ?? ai.styles.default;
    const commonOpen =
      styleAi?.trigger !== "rivalInRecovery" ||
      context.opponent.inRecovery ||
      f.ritmo >= (styleAi.fireAnywayAtRitmo ?? ritmoMax());
    const windowOpen = (w: ComboWindow | undefined): boolean => {
      if (w === "rivalInRecovery") return context.opponent.inRecovery;
      if (w === "rivalGuarding") return context.opponent.guarding;
      if (w === "afterEvade") {
        return (
          f.lastEvadeTick >= 0 &&
          context.tick - f.lastEvadeTick <= ai.afterEvadeTicks
        );
      }
      return true;
    };
    const preferred = new Set(styleAi?.preferredPunches ?? []);
    const mods = getPhaseModifiers(resolvePhase(context));
    const distance = normalizeDistance(context.distance ?? "mid");

    const comboEnergyOk = (combo: ComboDef): boolean => {
      const { energyFactor } = comboModifiers(combo, f.combosSkill);
      let energy = 0;
      for (const id of combo.punches) {
        const action = this.resolveId(id);
        if (!action) return false;
        energy += calculateEnergyCost(action, f, {
          phaseEnergyCostMod: mods.energyCostMod,
          energyCostFactor: energyFactor,
        });
      }
      return energy <= f.energy;
    };

    // Prep combo slot: prefer the planned combo when it is still usable.
    const plannedId = this.plan.combo ?? null;
    if (plannedId && isComboAvailable(plannedId, f)) {
      const planned = getCombo(plannedId);
      if (
        planned &&
        planned.ritmoCost <= f.ritmo &&
        isComboValidAtDistance(planned, distance) &&
        comboEnergyOk(planned)
      ) {
        return planned;
      }
    }

    let best: ComboDef | null = null;
    let bestScore = -1;
    for (const combo of availableCombos(f)) {
      if (combo.ritmoCost > f.ritmo) continue;
      const exclusive = isExclusiveCombo(combo);
      if (exclusive ? !windowOpen(combo.window) : !commonOpen) continue;
      if (!isComboValidAtDistance(combo, distance)) continue;
      if (!comboEnergyOk(combo)) continue;
      const affinity = combo.punches.filter((p) => preferred.has(p)).length;
      if (!exclusive && preferred.size > 0 && affinity === 0) continue;
      const score =
        affinity * 100 +
        combo.ritmoCost +
        (exclusive ? ai.exclusiveScoreBonus : 0);
      if (score > bestScore) {
        best = combo;
        bestScore = score;
      }
    }
    return best;
  }

  /** Effective energy cost after phase modifiers. */
  effectiveCost(action: Action, mods = getPhaseModifiers(Phase.MIDDLE)): number {
    return calculateEnergyCost(action, this.fighter, {
      phaseEnergyCostMod: mods.energyCostMod,
    });
  }

  /**
   * Pick from plan slots using per-group percentages as weights.
   * Returns null when no plan slots are usable (caller falls back to adaptive).
   */
  private chooseWeightedSlots(
    context: CombatContext,
    phase: Phase,
    mods: ReturnType<typeof getPhaseModifiers>,
    distance: CombatDistance,
  ): Action | null {
    const tacticMods = tacticCombatMods(
      normalizeTactic(this.plan.tactica),
      normalizeTactic("normal"),
    );
    const offenseIds = OFFENSE_SLOT_KEYS.map((k) => this.plan[k]);
    const defenseIds = DEFENSE_SLOT_KEYS.map((k) => this.plan[k]);
    const offenseWeights = offenseWeightsForPlan(this.plan);
    const defenseWeights = defenseWeightsForPlan(this.plan);

    const offenseViable = this.viableWeighted(
      offenseIds,
      offenseWeights,
      context,
      mods,
      distance,
      "offense",
    );
    const defenseViable = this.viableWeighted(
      defenseIds,
      defenseWeights,
      context,
      mods,
      distance,
      "defense",
    );

    if (offenseViable.length === 0 && defenseViable.length === 0) {
      return null;
    }

    let offenseBias =
      1 + mods.aggressionBonus + tacticMods.offenseBias + PREFERRED_ACTION_BONUS * 0.25;
    let defenseBias = 1 + tacticMods.defenseBias;
    if (phase === Phase.FINAL) offenseBias += 0.15;
    if (phase === Phase.INITIAL) defenseBias += 0.05;
    offenseBias = Math.max(0.05, offenseBias);
    defenseBias = Math.max(0.05, defenseBias);

    const canOffense = offenseViable.length > 0;
    const canDefense = defenseViable.length > 0;
    let pickOffense = canOffense;
    if (canOffense && canDefense) {
      const total = offenseBias + defenseBias;
      pickOffense = this.rng.next() * total < offenseBias;
    } else if (!canOffense) {
      pickOffense = false;
    }

    const pool = pickOffense ? offenseViable : defenseViable;
    return this.pickFromWeightedPool(pool, mods);
  }

  private viableWeighted(
    ids: Array<string | null | undefined>,
    weights: number[],
    context: CombatContext,
    mods: ReturnType<typeof getPhaseModifiers>,
    _distance: CombatDistance,
    _group: "offense" | "defense",
  ): Array<{ action: Action; weight: number; cost: number }> {
    const out: Array<{ action: Action; weight: number; cost: number }> = [];
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (!id || id === "adaptativo") continue;
      if (
        !this.isSlotViable(id, context, {
          rivalStaggering: false,
          energyCostMod: mods.energyCostMod,
          ignoreEnergy: true,
        })
      ) {
        continue;
      }
      const action = this.resolveId(id);
      if (!action) continue;
      const cost = calculateEnergyCost(action, this.fighter, {
        phaseEnergyCostMod: mods.energyCostMod,
      });
      out.push({
        action,
        weight: Math.max(0, weights[i] ?? 0),
        cost,
      });
    }
    return out;
  }

  private pickFromWeightedPool(
    pool: Array<{ action: Action; weight: number; cost: number }>,
    _mods: ReturnType<typeof getPhaseModifiers>,
  ): Action | null {
    if (pool.length === 0) return null;
    const affordable = pool.filter((c) => this.fighter.energy >= c.cost);
    if (affordable.length === 0) {
      // Nothing in the group is affordable — let caller try footwork/adaptive.
      return null;
    }
    const idx = weightedIndex(
      affordable.map((c) => c.weight),
      this.rng.next(),
    );
    return (affordable[idx] ?? affordable[0]!).action;
  }

  private chooseFootwork(
    context: CombatContext,
    mods: ReturnType<typeof getPhaseModifiers>,
    distance: CombatDistance,
  ): Action | null {
    const style = getStyleEntry(this.fighter.style);
    const want = footworkDeltaToward(
      distance,
      style?.aiBehavior?.distancePreference,
    );
    if (want === 0) return null;
    const id = want < 0 ? "footwork_in" : "footwork_out";
    if (
      !this.isSlotViable(id, context, {
        rivalStaggering: false,
        energyCostMod: mods.energyCostMod,
      })
    ) {
      return null;
    }
    return this.resolveId(id);
  }

  /** Free choice driven by styles.json aiBehavior. */
  chooseAdaptive(
    context: CombatContext,
    mods = getPhaseModifiers(resolvePhase(context)),
  ): Action {
    const preferred = this.stylePreferred();
    const style = getStyleEntry(this.fighter.style);
    const distance = normalizeDistance(
      context.distance ?? style?.aiBehavior?.distancePreference ?? "mid",
    );

    let pool = preferred.length > 0 ? [...preferred] : ["jab", "guardia"];

    switch (this.fighter.style) {
      case "estilista":
        pool = this.biasPool(pool, ["jab", "directo", "esquiva", "juegoPies"], 2);
        if (distance === "close") {
          pool = this.biasPool(pool, ["juegoPies", "esquiva", "footwork_out"], 2);
        }
        break;
      case "fajador":
        pool = this.biasPool(
          pool,
          ["gancho", "uppercut", "clinch", "guardia", "footwork_in"],
          2,
        );
        break;
      case "contragolpeador":
        if (context.opponent.inRecovery) {
          pool = this.biasPool(pool, ["jab", "directo"], 2);
        } else {
          pool = this.biasPool(pool, ["esquiva", "guardia", "jab"], 1);
        }
        break;
      case "presionador":
        pool = this.biasPool(
          pool,
          ["jab", "hook", "peek_pressure", "footwork_in"],
          2,
        );
        break;
      case "movil":
        pool = this.biasPool(
          pool,
          ["jab", "esquiva", "juegoPies", "footwork_out", "respiro"],
          2,
        );
        break;
      default:
        break;
    }

    for (const p of mods.preferredActions) {
      pool.push(p);
    }

    const viable = pool.filter((id) =>
      this.isSlotViable(id, context, {
        rivalStaggering: false,
        energyCostMod: mods.energyCostMod,
      }),
    );
    const pickFrom = viable.length > 0 ? viable : pool;
    return this.pickWeighted(pickFrom, context, mods) ?? idleAction();
  }

  isSlotViable(
    slotId: string,
    context: CombatContext,
    opts: {
      rivalStaggering: boolean;
      energyCostMod?: number;
      /** When true, skip the energy affordability check (fallback path). */
      ignoreEnergy?: boolean;
    },
  ): boolean {
    if (slotId === "adaptativo") return true;
    const entry = getCatalogAction(slotId);
    if (!entry) return false;

    if (!opts.ignoreEnergy) {
      const probe = this.resolveId(slotId);
      const cost = probe
        ? calculateEnergyCost(probe, this.fighter, {
            phaseEnergyCostMod: opts.energyCostMod ?? 1,
          })
        : (entry.baseEnergyCost ?? 0) * (opts.energyCostMod ?? 1);
      if (this.fighter.energy < cost) return false;
    }

    if (context.rivalInClinch && OFFENSIVE_IDS.has(slotId)) {
      return false;
    }

    if (opts.rivalStaggering && DEFENSIVE_IDS.has(slotId)) {
      return false;
    }

    const distance = normalizeDistance(context.distance ?? "mid");
    if (!isDistanceValidForAction(entry.validDistances, distance)) {
      return false;
    }

    // Footwork that would not change distance (already at edge)
    if (entry.distanceDelta) {
      if (entry.distanceDelta < 0 && distance === "close") return false;
      if (entry.distanceDelta > 0 && distance === "long") return false;
    }

    return true;
  }

  resolveId(id: string): Action | null {
    const entry = getCatalogAction(id);
    if (!entry || entry.id === "adaptativo") return null;
    const skills = this.fighter.skills;
    let fromProfile: number | undefined;
    if (skills) {
      for (const key of actionIdFamily(id)) {
        const value = skills[key];
        if (typeof value === "number") {
          fromProfile = value;
          break;
        }
      }
    }
    const skill =
      typeof fromProfile === "number"
        ? fromProfile
        : ritmoCombosConfig.combos.defaultSimSkill;
    return catalogToAction(entry, skill);
  }

  private stylePreferred(): string[] {
    const pref = getStyleEntry(this.fighter.style)?.aiBehavior?.preferredActions;
    return pref ? [...pref] : [];
  }

  private firstAffordable(
    ids: readonly string[],
    mods: ReturnType<typeof getPhaseModifiers>,
    distance: CombatDistance,
  ): Action | null {
    for (const id of ids) {
      const action = this.resolveId(id);
      if (!action) continue;
      if (!isDistanceValidForAction(action.validDistances, distance)) continue;
      const cost = calculateEnergyCost(action, this.fighter, {
        phaseEnergyCostMod: mods.energyCostMod,
      });
      if (this.fighter.energy < cost) continue;
      return action;
    }
    return null;
  }

  private biasPool(
    pool: string[],
    favorites: string[],
    copies: number,
  ): string[] {
    const out = [...pool];
    for (const fav of favorites) {
      for (let i = 0; i < copies; i++) out.push(fav);
    }
    return out;
  }

  private pickWeighted(
    ids: readonly string[],
    context: CombatContext,
    mods: ReturnType<typeof getPhaseModifiers>,
  ): Action | null {
    const candidates: Action[] = [];
    const distance = normalizeDistance(context.distance ?? "mid");
    for (const id of ids) {
      const action = this.resolveId(id);
      if (!action) continue;
      const cost = calculateEnergyCost(action, this.fighter, {
        phaseEnergyCostMod: mods.energyCostMod,
      });
      if (this.fighter.energy < cost) continue;
      if (context.rivalInClinch && OFFENSIVE_IDS.has(id)) continue;
      if (!isDistanceValidForAction(action.validDistances, distance)) continue;
      candidates.push(action);
    }
    if (candidates.length === 0) return null;
    const idx = Math.floor(this.rng.next() * candidates.length);
    return candidates[Math.min(idx, candidates.length - 1)] ?? null;
  }
}

/** All catalog action ids (excluding adaptativo meta). */
export function listCatalogActionIds(): string[] {
  return Object.keys(actionsCatalog.actions).filter((id) => id !== "adaptativo");
}
