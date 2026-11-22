import {
  actionsCatalog,
  getCatalogAction,
  getStyleEntry,
  type CatalogAction,
} from "./catalog.js";
import type { RNG } from "./rng.js";
import type { Action, FighterState, RoundPlan } from "./types.js";

const ENERGY_CRITICAL = 0.3;
const HP_CRITICAL = 0.4;
const HP_SURVIVAL_BONUS = 0.3;
const CLOSING_AGGRESSION_BONUS = 0.2;
/** Last 6 real-time seconds → 60 ticks at 100ms/tick. */
const CLOSING_TICKS = 60;

const OFFENSIVE_IDS = new Set(["jab", "directo", "gancho", "uppercut"]);
const DEFENSIVE_IDS = new Set([
  "esquiva",
  "guardia",
  "juegoPies",
  "clinch",
  "respiro",
]);
const RECOVERY_IDS = ["respiro", "clinch", "juegoPies"] as const;
const HEAVY_OFFENSE = ["uppercut", "gancho", "directo", "jab"] as const;

export type RoundPhase = "study" | "exchange" | "closing";

export type CombatContext = {
  opponent: FighterState;
  /** Current tick within the round (0-based). */
  tick: number;
  ticksPerRound: number;
  /** Opponent is holding/clinching — offensive slots are not viable. */
  rivalInClinch?: boolean;
  distance?: "long" | "medium" | "close";
  /** Round phase from tuning.ai study/exchange/closing windows. */
  phase?: RoundPhase;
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

  /** Slot ids in priority order (slot1 > slot2 > slot3). */
  slotIds(): Array<string | null> {
    return [this.plan.slot1, this.plan.slot2, this.plan.slot3];
  }

  chooseAction(context: CombatContext): Action {
    if (this.fighter.cannotAttack || this.fighter.staggerTicks > 0) {
      return this.resolveId("guardia") ?? idleAction();
    }

    const energyFrac =
      this.fighter.energyMax > 0
        ? this.fighter.energy / this.fighter.energyMax
        : 0;
    const hpFrac =
      this.fighter.hpMax > 0 ? this.fighter.hp / this.fighter.hpMax : 0;
    const rivalStaggering =
      context.opponent.cannotAttack || context.opponent.staggerTicks > 0;
    const closing =
      context.phase === "closing" ||
      context.ticksPerRound - context.tick <= CLOSING_TICKS;

    // Study phase: jab / footwork only
    if (context.phase === "study") {
      return (
        this.pickWeighted(["jab", "juegoPies"], context) ??
        this.resolveId("jab") ??
        idleAction()
      );
    }

    // Low energy: ignore offensive slots, prioritize recovery tools
    if (energyFrac < ENERGY_CRITICAL) {
      return this.pickWeighted(RECOVERY_IDS, context) ?? idleAction();
    }

    // Rival staggering: ignore defensive slots, throw the heaviest punch
    if (rivalStaggering) {
      const heavy = this.firstAffordable(HEAVY_OFFENSE);
      if (heavy) return heavy;
    }

    // Survival bias when hurt
    if (hpFrac < HP_CRITICAL && this.rng.next() < HP_SURVIVAL_BONUS) {
      const survival = this.pickWeighted(["clinch", "respiro"], context);
      if (survival) return survival;
    }

    // Closing aggression: bias toward preferred offense
    if (closing && this.rng.next() < CLOSING_AGGRESSION_BONUS) {
      const styleOffense = this.stylePreferred().filter((id) =>
        OFFENSIVE_IDS.has(id),
      );
      const pick =
        this.pickWeighted(
          styleOffense.length > 0 ? styleOffense : [...HEAVY_OFFENSE],
          context,
        ) ?? this.firstAffordable(HEAVY_OFFENSE);
      if (pick) return pick;
    }

    // Walk slots in priority order
    for (const slot of this.slotIds()) {
      if (!slot) continue;
      if (slot === "adaptativo") {
        return this.chooseAdaptive(context);
      }
      if (!this.isSlotViable(slot, context, { rivalStaggering })) {
        continue;
      }
      const action = this.resolveId(slot);
      if (action) return action;
    }

    return this.chooseAdaptive(context);
  }

  /** Free choice driven by styles.json aiBehavior. */
  chooseAdaptive(context: CombatContext): Action {
    const preferred = this.stylePreferred();
    const style = getStyleEntry(this.fighter.style);
    const distance = context.distance ?? style?.aiBehavior?.distancePreference;

    let pool = preferred.length > 0 ? [...preferred] : ["jab", "guardia"];

    // Style-specific shaping
    switch (this.fighter.style) {
      case "estilista":
        // jab/directo, keep distance, esquiva
        pool = this.biasPool(pool, ["jab", "directo", "esquiva", "juegoPies"], 2);
        if (distance === "close") {
          pool = this.biasPool(pool, ["juegoPies", "esquiva"], 2);
        }
        break;
      case "fajador":
        // hooks/uppercuts, clinch, guard
        pool = this.biasPool(pool, ["gancho", "uppercut", "clinch", "guardia"], 2);
        break;
      case "contragolpeador":
        // Mix defense with light offense; lean into counters when rival recovers
        if (context.opponent.inRecovery) {
          pool = this.biasPool(pool, ["jab", "directo"], 2);
        } else {
          pool = this.biasPool(pool, ["esquiva", "guardia", "jab"], 1);
        }
        break;
      default:
        break;
    }

    // Filter unaffordable / blocked
    const viable = pool.filter((id) =>
      this.isSlotViable(id, context, { rivalStaggering: false }),
    );
    const pickFrom = viable.length > 0 ? viable : pool;
    return this.pickWeighted(pickFrom, context) ?? idleAction();
  }

  isSlotViable(
    slotId: string,
    context: CombatContext,
    opts: { rivalStaggering: boolean },
  ): boolean {
    if (slotId === "adaptativo") return true;
    const entry = getCatalogAction(slotId);
    if (!entry) return false;

    const cost = entry.baseEnergyCost ?? 0;
    if (this.fighter.energy < cost) return false;

    if (context.rivalInClinch && OFFENSIVE_IDS.has(slotId)) {
      return false;
    }

    // While hunting a staggered rival, skip defensive slots
    if (opts.rivalStaggering && DEFENSIVE_IDS.has(slotId)) {
      return false;
    }

    return true;
  }

  resolveId(id: string): Action | null {
    const entry = getCatalogAction(id);
    if (!entry || entry.id === "adaptativo") return null;
    return catalogToAction(entry);
  }

  private stylePreferred(): string[] {
    const pref = getStyleEntry(this.fighter.style)?.aiBehavior?.preferredActions;
    return pref ? [...pref] : [];
  }

  private firstAffordable(ids: readonly string[]): Action | null {
    for (const id of ids) {
      const entry = getCatalogAction(id);
      if (!entry) continue;
      if (this.fighter.energy < (entry.baseEnergyCost ?? 0)) continue;
      return catalogToAction(entry);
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
  ): Action | null {
    const candidates: Action[] = [];
    for (const id of ids) {
      const action = this.resolveId(id);
      if (!action) continue;
      if (this.fighter.energy < action.cost) continue;
      if (context.rivalInClinch && OFFENSIVE_IDS.has(id)) continue;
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
