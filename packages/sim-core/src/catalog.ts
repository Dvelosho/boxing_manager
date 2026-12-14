import { z } from "zod";
import actionsJson from "../data/actions.json" with { type: "json" };
import guardsJson from "../data/guards.json" with { type: "json" };
import stancesJson from "../data/stances.json" with { type: "json" };
import stylesJson from "../data/styles.json" with { type: "json" };
import tuningJson from "../data/tuning.json" with { type: "json" };
import { KnockdownRulesSchema } from "./types.js";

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
  /** Parent move this is a strong/defense variant of (shares skill / unlock). */
  variantOf?: string;
  /** Extra ritmo applied on a successful hit (strong variants). */
  ritmoBonus?: number;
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
        /** Damage mult when catalog covers[] catch a punch without active guarding. */
        passiveCoverMult: z.number().min(0).max(1).optional(),
        /** Scale applied to guards.json mitigation (passive). */
        catalogMitigationScale: z.number().min(0).max(1).optional(),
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
  }),
  distance: z
    .object({
      initial: z.enum(["close", "mid", "long"]),
      footworkEnergyScale: z.number().positive(),
    })
    .optional(),
  judging: z.object({
    effectiveDamage: z.number(),
    cleanPunches: z.number(),
    knockdowns: z.number(),
  }),
});

export type TuningCatalog = z.infer<typeof TuningCatalogSchema>;

export const stylesCatalog = stylesJson as StylesCatalog;

export const tuningCatalog: TuningCatalog =
  TuningCatalogSchema.parse(tuningJson);

export const actionsCatalog = actionsJson as ActionsCatalog;

export const guardsCatalog = guardsJson as GuardsCatalog;

export const stancesCatalog = stancesJson as StancesCatalog;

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
  const mods = getStyleEntry(estilo)?.actionMods;
  if (!mods) return {};
  // Prefer the exact id, then alias-family partners (cross↔directo, hook↔gancho).
  if (mods[actionId]) return mods[actionId]!;
  const entry = getCatalogAction(actionId);
  if (entry?.aliasOf && mods[entry.aliasOf]) return mods[entry.aliasOf]!;
  for (const other of Object.values(actionsCatalog.actions)) {
    if (other.aliasOf === actionId && mods[other.id]) return mods[other.id]!;
  }
  return {};
}

/** Initial shared bout distance from tuning (default mid). */
export function initialCombatDistance(): "close" | "mid" | "long" {
  return tuningCatalog.distance?.initial ?? "mid";
}
