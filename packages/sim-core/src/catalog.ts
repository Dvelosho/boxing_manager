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
  /** Preferred bout distance (mid replaces legacy medium). */
  distancePreference?: "long" | "mid" | "medium" | "close";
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
  punchTarget?: "head" | "body" | "guard";
  validDistances?: Array<"close" | "mid" | "long">;
  distanceDelta?: number;
  tier?: "basic" | "intermediate" | "advanced";
  aliasOf?: string;
  unlockRequirements?: Record<string, number | string>;
  evasionBonus?: number;
  energyRegenBonus?: number;
  rivalEnergyDrain?: number;
  selfEnergyRegen?: number;
  energyRegen?: number;
  resistenciaBonus?: number;
  defensePenalty?: number;
  mitigationBonus?: number;
  equilibriumDrain?: number;
};

export type ActionsCatalog = {
  version: string;
  actions: Record<string, CatalogAction>;
};

export type StylesCatalog = {
  version: string;
  styles: Record<string, StyleEntry>;
};

export type GuardEntry = {
  id: string;
  name: string;
  mitigation: number;
  vision: number;
  energyCostPerTick: number;
  covers?: Array<"head" | "body">;
};

export type GuardsCatalog = {
  version: string;
  guards: Record<string, GuardEntry>;
};

export type StanceEntry = {
  id: string;
  name: string;
  tier?: string;
  range: number;
  headDefense: number;
  bodyDefense: number;
  speed: number;
  skillKey?: string;
};

export type StancesCatalog = {
  version: string;
  stances: Record<string, StanceEntry>;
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

const RitmoBandModsSchema = z.object({
  damage: z.number(),
  accuracy: z.number(),
  cost: z.number(),
  evasion: z.number(),
});

const RitmoScaledGainSchema = z.object({
  factor: z.number(),
  max: z.number(),
});

export const RitmoTuningSchema = z.object({
  frozen: z.boolean().optional().default(false),
  initial: z.number(),
  max: z.number().positive(),
  recoveryBetweenRounds: z.number(),
  winRoundBonus: z.number(),
  thresholds: z.object({
    dominant: z.number(),
    neutral: z.number(),
    pressed: z.number(),
  }),
  modifiers: z.object({
    dominant: RitmoBandModsSchema,
    pressed: RitmoBandModsSchema,
    desperate: RitmoBandModsSchema,
  }),
  gains: z.object({
    hitConnected: RitmoScaledGainSchema,
    hitReceived: RitmoScaledGainSchema,
    blocked: z.number(),
    evaded: z.number(),
    knockdownInflicted: z.number(),
    knockdownReceived: z.number(),
    counterHit: z.number(),
    missed: z.number(),
  }),
});
export type RitmoTuning = z.infer<typeof RitmoTuningSchema>;

const SkillCurveSchema = z.object({
  pivot: z.number(),
  below: z.object({
    accuracyMin: z.number(),
    damageMin: z.number(),
    costMax: z.number(),
  }),
  above: z.object({
    damageBonusMax: z.number(),
    costReductionMax: z.number(),
    accuracyBonusMax: z.number(),
  }),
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
    skillCurve: SkillCurveSchema.optional(),
    guardIntercept: z
      .object({
        damageMult: z.number().min(0).max(1),
        alwaysInterceptGuarding: z.boolean(),
      })
      .optional(),
    invalidDistance: z
      .object({
        mode: z.enum(["miss", "ineligible"]),
      })
      .optional(),
    energyCost: z
      .object({
        vitalityCoefficient: z.number(),
        skillReduction: z.number(),
        floor: z.number(),
      })
      .optional(),
    knockdown: z
      .object({
        baseProbability: z.number(),
        hpFactor: z.number(),
        resistanceCoefficient: z.number(),
        maxAttempts: z.number(),
      })
      .optional(),
  }),
  distance: z
    .object({
      initial: z.enum(["close", "mid", "long"]),
      footworkEnergyScale: z.number().positive(),
    })
    .optional(),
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
  ritmo: RitmoTuningSchema,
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

export const guardsCatalog = loadJson<GuardsCatalog>(
  "../data/guards.json",
  import.meta.url,
);

export const stancesCatalog = loadJson<StancesCatalog>(
  "../data/stances.json",
  import.meta.url,
);

export function getCatalogAction(id: string): CatalogAction | undefined {
  return actionsCatalog.actions[id];
}

export function getGuardEntry(id: string): GuardEntry | undefined {
  return guardsCatalog.guards[id];
}

export function getStanceEntry(id: string): StanceEntry | undefined {
  return stancesCatalog.stances[id];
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

/** Initial shared bout distance from tuning (default mid). */
export function initialCombatDistance(): "close" | "mid" | "long" {
  return tuningCatalog.distance?.initial ?? "mid";
}
