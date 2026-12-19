import { withResolvedPercents } from "@boxing-manager/sim-core/slotPercents";
import type { RoundPlan, RoundPlanSlotKey } from "@boxing-manager/sim-core/types";
import { PREP_DEFENSE_IDS, PREP_OFFENSE_IDS } from "./prepActions";

function learned(ids: readonly string[], skills: Record<string, number>): string[] {
  return ids.filter((id) => (skills[id] ?? 0) > 0);
}

function fillGroup(
  plan: RoundPlan,
  keys: readonly RoundPlanSlotKey[],
  ids: string[],
): void {
  const used = new Set(
    keys.map((key) => plan[key]).filter((id): id is string => typeof id === "string"),
  );
  for (const key of keys) {
    if (plan[key]) continue;
    const next = ids.find((id) => !used.has(id));
    if (!next) return;
    plan[key] = next;
    used.add(next);
  }
}

/** Fill empty offense and defense slots with the boxer's learned moves. */
export function withDefaultFightMoves(
  plan: RoundPlan,
  skills: Record<string, number>,
): RoundPlan {
  const next = { ...plan };
  fillGroup(next, ["slot1", "slot2", "slot3", "slot4"], learned(PREP_OFFENSE_IDS, skills));
  fillGroup(next, ["slot5", "slot6"], learned(PREP_DEFENSE_IDS, skills));
  return withResolvedPercents(next);
}

export function fillPlansWithDefaultMoves(
  plans: Record<string, RoundPlan>,
  skills: Record<string, number>,
): Record<string, RoundPlan> {
  const out: Record<string, RoundPlan> = {};
  for (const [round, plan] of Object.entries(plans)) {
    out[round] = withDefaultFightMoves(plan, skills);
  }
  return out;
}
