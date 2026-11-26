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
 * - defender is actively holding guard (`guarding`) and cover applies.
 * Passive covers[] are metadata for AI / future accuracy — they do not
 * auto-absorb every punch (that starved the sim of damage).
 */
export function resolveGuardIntercept(
  defender: FighterState,
  action: Action,
): GuardInterceptResult {
  const punchTarget = punchTargetOf(action);
  const tuning = tuningCatalog.formulas.guardIntercept ?? {
    damageMult: 0.05,
    alwaysInterceptGuarding: true,
  };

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

  return { intercepted: false, damageMult: 1, reason: "open" };
}
