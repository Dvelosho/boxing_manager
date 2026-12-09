/**
 * Canonical action ids for prep / training / plans.
 * Legacy Spanish ids (`directo`, `gancho`) remain in the catalog for old logs
 * and AI data; new plans and saves use `cross` / `hook`.
 */

/** Legacy plan/skill id → preferred catalog id. */
export const ACTION_ID_ALIASES: Readonly<Record<string, string>> = {
  directo: "cross",
  gancho: "hook",
};

/** Map a stored action id to the preferred catalog id (identity if unknown). */
export function canonicalActionId(id: string): string {
  return ACTION_ID_ALIASES[id] ?? id;
}

/** Null-safe slot / plan remapping. */
export function canonicalActionIdOrNull(
  id: string | null | undefined,
): string | null {
  if (id == null) return null;
  return canonicalActionId(id);
}

/**
 * All catalog ids that share combat identity with `id` (self + alias partners).
 * Used so style mods / skills keyed on either name still apply.
 */
export function actionIdFamily(id: string): string[] {
  const canonical = canonicalActionId(id);
  const family = new Set<string>([id, canonical]);
  for (const [legacy, pref] of Object.entries(ACTION_ID_ALIASES)) {
    if (pref === canonical || legacy === id) {
      family.add(legacy);
      family.add(pref);
    }
  }
  return [...family];
}

/**
 * Merge skill maps so legacy `directo`/`gancho` levels fold into
 * `cross`/`hook` (keeping the higher value). Legacy keys are dropped.
 */
export function canonicalizeSkills(
  skills: Record<string, number> | undefined | null,
): Record<string, number> {
  if (!skills) return {};
  const out: Record<string, number> = {};
  for (const [id, value] of Object.entries(skills)) {
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    const key = canonicalActionId(id);
    const prev = out[key];
    out[key] = prev === undefined ? value : Math.max(prev, value);
  }
  return out;
}
