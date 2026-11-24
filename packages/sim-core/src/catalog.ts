import { readFileSync } from "node:fs";
import { z } from "zod";
import { KnockdownRulesSchema } from "./types.js";

export function loadJson<T>(relativeFromCaller: string, callerUrl: string): T {
  const url = new URL(relativeFromCaller, callerUrl);
  return JSON.parse(readFileSync(url, "utf8")) as T;
}

export type ActionMod = {
  damage?: number;
  accuracy?: number;
  energyCost?: number;
  mitigation?: number;
  evasion?: number;
  rivalDrain?: number;
  regen?: number;
};

export type AiBehavior = {
  preferredActions?: string[];
  aggressionThreshold?: number;
  distancePreference?: "long" | "medium" | "close";
  breatheAtEnergy?: number;
  counterDamageBonus?: number;
};

export type StyleEntry = {
  id: string;
  name: string;
  secondaryMods: Record<string, number>;
  actionMods?: Record<string, ActionMod>;
  aiBehavior?: AiBehavior;
};

export type CatalogAction = {
  id: string;
  type: string;
  baseDamage?: number;
  kFue?: number;
  baseEnergyCost?: number;
  baseTicks?: number;
  accuracy?: number;
  equilibriumDamage?: number;
  recoveryTicks?: number;
  category?: string;
  description?: string;
};

export type ActionsCatalog = {
  version: string;
  actions: Record<string, CatalogAction>;
};

export type StylesCatalog = {
  version: string;
  styles: Record<string, StyleEntry>;
};

const PhaseWindowSchema = z.object({
  startTick: z.number().int().nonnegative(),
  endTick: z.number().int().nonnegative(),
  name: z.string().min(1),
});

const PhaseModifiersSchema = z.object({
  aggressionBonus: z.number(),
  energyCostMod: z.number().positive(),
  preferredActions: z.array(z.string()),
});

export const TuningCatalogSchema = z.object({
  version: z.string().optional(),
  combat: z.object({
    tickDurationMs: z.number(),
    roundDurationTicks: z.number(),
    restDurationTicks: z.number(),
    energyRecoveryBetweenRounds: z.number(),
    hpRecoveryBetweenRounds: z.number(),
    equilibriumResetBetweenRounds: z.number(),
    phases: z
      .object({
        initial: PhaseWindowSchema,
        middle: PhaseWindowSchema,
        final: PhaseWindowSchema,
      })
      .optional(),
    phaseModifiers: z
      .object({
        initial: PhaseModifiersSchema,
        middle: PhaseModifiersSchema,
        final: PhaseModifiersSchema,
      })
      .optional(),
    knockdownRules: KnockdownRulesSchema.optional(),
  }),
  stats: z.object({
    hpBase: z.number(),
    hpPerVitalidad: z.number(),
    energyBase: z.number(),
    energyPerSecondary: z.number(),
    equilibriumBase: z.number(),
    equilibriumPerSecondary: z.number(),
  }),
  formulas: z.object({
    accuracy: z.object({
      skillCoefficient: z.number(),
      speedDifferenceCoefficient: z.number(),
      min: z.number(),
      max: z.number(),
    }),
    mitigation: z.object({
      defenseCoefficient: z.number(),
      guardBonus: z.number(),
      guardCap: z.number(),
    }),
    damage: z.object({
      skillFloor: z.number(),
      skillCeiling: z.number(),
    }),
    knockdown: z
      .object({
        baseProbability: z.number(),
        hpFactor: z.number(),
        resistanceCoefficient: z.number(),
        maxAttempts: z.number(),
      })
      .optional(),
  }),
  ai: z.object({
    studyPhaseTicks: z.number(),
    exchangePhaseTicks: z.number(),
    closingPhaseTicks: z.number(),
    closingAggressionBonus: z.number(),
    closingEnergyPenalty: z.number(),
  }),
  judging: z.object({
    effectiveDamage: z.number(),
    cleanPunches: z.number(),
    knockdowns: z.number(),
    ringControl: z.number(),
  }),
});

export type TuningCatalog = z.infer<typeof TuningCatalogSchema>;

export const stylesCatalog = loadJson<StylesCatalog>(
  "../data/styles.json",
  import.meta.url,
);

export const tuningCatalog: TuningCatalog = TuningCatalogSchema.parse(
  loadJson("../data/tuning.json", import.meta.url),
);

export const actionsCatalog = loadJson<ActionsCatalog>(
  "../data/actions.json",
  import.meta.url,
);

export function getCatalogAction(id: string): CatalogAction | undefined {
  return actionsCatalog.actions[id];
}

export function normalizeStyleId(estilo: string): string {
  return estilo.trim().toLowerCase();
}

export function getStyleEntry(estilo: string): StyleEntry | undefined {
  const key = normalizeStyleId(estilo);
  if (!key) return undefined;
  return stylesCatalog.styles[key];
}

export function getStyleActionMods(
  estilo: string,
  actionId: string,
): ActionMod {
  return getStyleEntry(estilo)?.actionMods?.[actionId] ?? {};
}

export function getCounterDamageBonus(estilo: string): number {
  return getStyleEntry(estilo)?.aiBehavior?.counterDamageBonus ?? 0;
}
