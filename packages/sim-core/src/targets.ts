import { getGuardEntry, tuningCatalog } from "./catalog.js";
import type { Action, FighterState } from "./types.js";

/** Punch landing zone (distinct from Action.target opponent|self). */
export type PunchTarget = "head" | "body" | "guard";

export type GuardInterceptResult = {
  intercepted: boolean;
  /** Multiplier applied to HP / equilibrium damage after mitigation. */
  damageMult: number;
  reason: string;
};

function punchTargetOf(action: Action): PunchTarget {
  return action.punchTarget ?? "head";
}

/**
 * Whether the defender's current guard covers a punch target.
 * Active `guarding` covers head+body; catalog covers[] also apply.
 */
export function guardCoversTarget(
  defender: FighterState,
  punchTarget: PunchTarget,
): boolean {
  if (punchTarget === "guard") return true;
  if (defender.guarding) return true;
  const entry = getGuardEntry(defender.guard);
  const covers = entry?.covers ?? [];
  return covers.includes(punchTarget);
}

/**
 * Hit-to-guard: damage annulled or heavily reduced.
 * Intercepts when:
 * - punch is aimed at the guard itself, or
 * - defender is actively holding guard (`guarding`), or
 * - punch lands on a zone listed in the catalog guard's covers[] (partial,
 *   ENGINE_VERSION 5 — milder than active guard).
 */
export function resolveGuardIntercept(
  defender: FighterState,
  action: Action,
): GuardInterceptResult {
  const punchTarget = punchTargetOf(action);
  const tuning = tuningCatalog.formulas.guardIntercept ?? {
    damageMult: 0.05,
    alwaysInterceptGuarding: true,
    passiveCoverMult: 0.55,
  };
  const passiveMult = tuning.passiveCoverMult ?? 0.55;

  if (punchTarget === "guard") {
    return {
      intercepted: true,
      damageMult: tuning.damageMult,
      reason: "aimed_guard",
    };
  }

  if (defender.guarding && tuning.alwaysInterceptGuarding) {
    return {
      intercepted: true,
      damageMult: tuning.damageMult,
      reason: "active_guard",
    };
  }

  if (defender.guarding && guardCoversTarget(defender, punchTarget)) {
    return {
      intercepted: true,
      damageMult: tuning.damageMult,
      reason: "active_guard",
    };
  }

  // ENGINE_VERSION 5: catalog covers blunt damage without full block /
  // ritmo-guard semantics (keeps punch_landed so the sim is not starved).
  if (!defender.guarding) {
    const entry = getGuardEntry(defender.guard);
    const covers = entry?.covers ?? [];
    if (covers.includes(punchTarget)) {
      return {
        intercepted: false,
        damageMult: passiveMult,
        reason: "catalog_cover",
      };
    }
  }

  return { intercepted: false, damageMult: 1, reason: "open" };
}

/**
 * Passive mitigation from the catalog guard id (scaled). Always on while that
 * guard is equipped — stacks lightly with active `guardBonus`.
 */
export function catalogGuardMitigation(guardId: string | null | undefined): number {
  if (!guardId) return 0;
  const entry = getGuardEntry(guardId);
  if (!entry) return 0;
  const scale =
    tuningCatalog.formulas.guardIntercept?.catalogMitigationScale ?? 0.4;
  return entry.mitigation * scale;
}
