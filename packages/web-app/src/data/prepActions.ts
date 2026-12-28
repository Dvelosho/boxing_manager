/**
 * Catalog of actions offered in fight prep / move-preset editors.
 * Lote 3: offense/defense lists come from skill trees; only learned moves show.
 */
import { actionPreview } from "@boxing-manager/sim-core/actionPreview";
import {
  skillTreeKind,
  skillTreeMoveIdsByKind,
} from "@boxing-manager/sim-core/skillTrees";
import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "@boxing-manager/sim-core/unlocks";
import { MOVE_LABELS } from "./trainingLabels";

export type PrepActionOption = {
  id: string;
  label: string;
  tier: "basic" | "intermediate" | "advanced";
  kind: "offense" | "defense";
  formula: string;
  damage: number | null;
  energy: number;
  /** Distances where the move works. Empty means every distance. */
  validDistances: string[];
};

const INTERMEDIATE_IDS = new Set([
  "jab_fuerte",
  "jab_doble",
  "jab_body",
  "cross_fuerte",
  "cross_body",
  "hook_fuerte",
  "hook_body",
  "uppercut_fuerte",
  "uppercut_body",
  "uppercut_short",
  "overhand",
  "esquiva_adelante",
  "juegoPies_atras",
  "footwork_in",
  "footwork_pivot",
  "footwork_circle",
  "footwork_reset",
  "clinch_work",
  "clinch_break",
  "clinch_dirty",
]);

/** Ordered offense ids from skill trees (roots first, then branches). */
export const PREP_OFFENSE_IDS = skillTreeMoveIdsByKind("offense");

/** Ordered defense ids from skill trees. */
export const PREP_DEFENSE_IDS = skillTreeMoveIdsByKind("defense");

/** All action ids offered in prep (offense + defense trees). */
export const PREP_ACTION_IDS = [
  ...PREP_OFFENSE_IDS,
  ...PREP_DEFENSE_IDS,
] as const;

export function actionLabel(id: string): string {
  return MOVE_LABELS[id] ?? id;
}

export function prepActionOption(id: string): PrepActionOption | null {
  const preview = actionPreview(id);
  if (!preview) return null;
  const kind = skillTreeKind(id);
  if (!kind) return null;
  const tier = INTERMEDIATE_IDS.has(id) ? "intermediate" : "basic";
  return {
    id,
    label: actionLabel(id),
    tier,
    kind,
    formula: preview.formula,
    damage: preview.damage,
    energy: preview.energy,
    validDistances: preview.validDistances,
  };
}

export function allPrepActions(): PrepActionOption[] {
  return PREP_ACTION_IDS.map(prepActionOption).filter(
    (a): a is PrepActionOption => a !== null,
  );
}

export function prepActionsByKind(
  kind: "offense" | "defense",
): PrepActionOption[] {
  return allPrepActions().filter((a) => a.kind === kind);
}

export function isPrepActionAvailable(
  actionId: string,
  skills: Record<string, number>,
  primaries: { fuerza: number; agilidad: number; vitalidad: number },
  style: string,
  availableStyles: string[],
  learnedStances: string[],
  learnedGuards: string[],
): boolean {
  const profile = createFighterProfile({
    skills,
    baseStats: primaries,
    style,
    availableStyles,
    learnedStances,
    learnedGuards,
  });
  if (DEFAULT_SKILL_CONFIG.actions[actionId]) {
    return isActionUnlocked(actionId, profile, DEFAULT_SKILL_CONFIG).status ===
      "learned";
  }
  return actionId in skills;
}
