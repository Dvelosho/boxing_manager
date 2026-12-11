import type {
  SessionTypeId,
  TargetOption,
  TrainingTargetKind,
} from "@boxing-manager/sim-core/training";

export type TrainingCategoryId = "stats" | "movimientos" | "guardia";

export type TrainingCategory = {
  id: TrainingCategoryId;
  label: string;
  description: string;
  /** Session types offered, in display order. */
  types: SessionTypeId[];
  /** Targets shown for sessions with a target; others are hidden. */
  targetKinds: TrainingTargetKind[];
};

export const TRAINING_CATEGORIES: readonly TrainingCategory[] = [
  {
    id: "stats",
    label: "Mejorar estadísticas base",
    description: "Fuerza, agilidad y vitalidad.",
    types: ["pesas", "cuerda", "cardio"],
    targetKinds: [],
  },
  {
    id: "movimientos",
    label: "Movimientos",
    description: "Golpes, combos y movimientos defensivos.",
    types: ["saco", "sparring", "defensivo"],
    targetKinds: ["move", "combo"],
  },
  {
    id: "guardia",
    label: "Guardia",
    description: "Guardias y aptitudes defensivas.",
    types: ["defensivo", "sparring", "sombra"],
    targetKinds: ["guard"],
  },
];

export function trainingCategory(
  id: TrainingCategoryId,
): TrainingCategory {
  return TRAINING_CATEGORIES.find((c) => c.id === id)!;
}

export function categoryTargets(
  category: TrainingCategory,
  options: readonly TargetOption[],
): TargetOption[] {
  return options.filter((o) => category.targetKinds.includes(o.kind));
}
