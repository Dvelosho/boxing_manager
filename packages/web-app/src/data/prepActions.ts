/**
 * Catalog of actions offered in fight prep / move-preset editors.
 */
import { actionPreview } from "@boxing-manager/sim-core/actionPreview";
import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "@boxing-manager/sim-core/unlocks";

export type PrepActionOption = {
  id: string;
  label: string;
  tier: "basic" | "intermediate" | "advanced";
  formula: string;
  damage: number | null;
  energy: number;
};

const LABELS: Record<string, string> = {
  jab: "Jab",
  jab_fuerte: "Jab fuerte",
  cross: "Cross",
  cross_fuerte: "Cross fuerte",
  hook: "Gancho",
  hook_fuerte: "Gancho fuerte",
  uppercut: "Uppercut",
  uppercut_fuerte: "Uppercut fuerte",
  directo: "Directo",
  gancho: "Gancho izq.",
  overhand: "Overhand",
  esquiva: "Esquiva",
  esquiva_adelante: "Esquiva adelante",
  guardia: "Guardia",
  juegoPies: "Juego de pies",
  juegoPies_atras: "Juego de pies atrás",
  clinch: "Clinch",
  respiro: "Respiro",
  footwork_in: "Entrar",
  footwork_out: "Salir",
  jab_body: "Jab al cuerpo",
  hook_body: "Gancho al cuerpo",
};

/** Ordered list shown in the slot picker. */
export const PREP_ACTION_IDS = [
  "jab",
  "jab_fuerte",
  "cross",
  "cross_fuerte",
  "hook",
  "hook_fuerte",
  "uppercut",
  "uppercut_fuerte",
  "directo",
  "gancho",
  "overhand",
  "esquiva",
  "esquiva_adelante",
  "guardia",
  "juegoPies",
  "juegoPies_atras",
  "footwork_in",
  "footwork_out",
  "clinch",
  "respiro",
] as const;

export function actionLabel(id: string): string {
  return LABELS[id] ?? id;
}

const INTERMEDIATE_IDS = new Set([
  "jab_fuerte",
  "cross_fuerte",
  "hook_fuerte",
  "uppercut_fuerte",
  "overhand",
]);

export function prepActionOption(id: string): PrepActionOption | null {
  const preview = actionPreview(id);
  if (!preview) return null;
  const tier = INTERMEDIATE_IDS.has(id) ? "intermediate" : "basic";
  return {
    id,
    label: actionLabel(id),
    tier,
    formula: preview.formula,
    damage: preview.damage,
    energy: preview.energy,
  };
}

export function allPrepActions(): PrepActionOption[] {
  return PREP_ACTION_IDS.map(prepActionOption).filter(
    (a): a is PrepActionOption => a !== null,
  );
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
