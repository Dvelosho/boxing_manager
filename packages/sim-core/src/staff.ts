/**
 * Trainers and facilities of the gym: catalogs, slots per gym level, wages,
 * upkeep, popularity from the press department and their training bonuses.
 *
 * Leaf module (no gym state): the purchase and hiring rules live in
 * gymStaff.ts. Every number lives in data/trainers.json and
 * data/facilities.json.
 */

import { z } from "zod";
import trainersJson from "../data/trainers.json" with { type: "json" };
import facilitiesJson from "../data/facilities.json" with { type: "json" };
import { BonusRuleSchema, type BonusSource } from "./bonuses.js";
import { daysBetween } from "./training.js";

/* -------------------------------- trainers ---------------------------- */

const TrainerDefSchema = z
  .object({
    id: z.string(),
    kind: z.enum(["general", "specific"]),
    /** Key of `specialties`; required for specific trainers. */
    specialty: z.string().optional(),
    name: z.string(),
    title: z.string(),
    description: z.string(),
    tier: z.number().int().positive(),
    /** Gym popularity needed to hire. */
    minGymPopularity: z.number().nonnegative(),
    weeklyWage: z.number().int().nonnegative(),
    rules: z.array(BonusRuleSchema),
  })
  .superRefine((t, ctx) => {
    if (t.kind === "specific" && !t.specialty) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${t.id}: un entrenador específico necesita specialty`,
      });
    }
  });

const TrainersConfigSchema = z
  .object({
    version: z.string(),
    slots: z.object({
      general: z.number().int().nonnegative(),
      /** Gym level from which specific trainers are allowed. */
      specificFromLevel: z.number().int().positive(),
      specificPerLevel: z.number().int().positive(),
    }),
    specialties: z.record(
      z.string(),
      z.object({ label: z.string(), focus: z.string() }),
    ),
    trainers: z.array(TrainerDefSchema).min(1),
  })
  .superRefine((cfg, ctx) => {
    const ids = new Set<string>();
    for (const t of cfg.trainers) {
      if (ids.has(t.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `entrenador repetido: ${t.id}`,
        });
      }
      ids.add(t.id);
      if (t.specialty && !cfg.specialties[t.specialty]) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${t.id}: especialidad desconocida ${t.specialty}`,
        });
      }
    }
  });

export type TrainersConfig = z.infer<typeof TrainersConfigSchema>;
export type TrainerDef = z.infer<typeof TrainerDefSchema>;
export type TrainerKind = TrainerDef["kind"];

export const trainersConfig: TrainersConfig =
  TrainersConfigSchema.parse(trainersJson);

/** A hired trainer; the wage is owed from `paidUntil` on. */
export type HiredTrainer = {
  id: string;
  hiredOn: string;
  /** Game date up to which the wage is already paid. */
  paidUntil: string;
};

export function listTrainers(): TrainerDef[] {
  return trainersConfig.trainers;
}

export function getTrainer(id: string): TrainerDef | undefined {
  return trainersConfig.trainers.find((t) => t.id === id);
}

export function specialtyLabel(specialty: string | undefined): string {
  return specialty
    ? (trainersConfig.specialties[specialty]?.label ?? specialty)
    : "Entrenador general";
}

/** Trainers a gym of this level may have: 1 general, +1 specific per level from 2. */
export function trainerSlots(level: number): { general: number; specific: number } {
  const { slots } = trainersConfig;
  const steps = Math.max(0, Math.floor(level) - slots.specificFromLevel + 1);
  return { general: slots.general, specific: steps * slots.specificPerLevel };
}

/** Wage owed for the days a trainer worked since the last payment. */
export function accruedWage(
  hired: Pick<HiredTrainer, "id" | "paidUntil">,
  date: string,
  weekDays: number,
): number {
  const def = getTrainer(hired.id);
  if (!def) return 0;
  const days = Math.max(0, daysBetween(hired.paidUntil, date));
  return Math.round((def.weeklyWage * days) / weekDays);
}

export function trainerBonusSource(def: TrainerDef): BonusSource {
  return { id: `trainer:${def.id}`, label: def.name, rules: def.rules };
}

/* ------------------------------- facilities --------------------------- */

const PressSchema = z.object({
  gymPerWeek: z.number().nonnegative(),
  boxerPerWeek: z.number().nonnegative(),
  /** Gym popularity above which the press stops adding. */
  gymCeiling: z.number().nonnegative(),
  /** Boxer popularity above which the press stops adding. */
  boxerCeiling: z.number().nonnegative(),
});

const FacilityLevelSchema = z.object({
  level: z.number().int().positive(),
  label: z.string().optional(),
  /** Price to reach this level from the previous one. */
  price: z.number().int().nonnegative(),
  /** Weekly upkeep while at this level (not cumulative). */
  upkeep: z.number().int().nonnegative(),
  /** Gym level needed to reach this level. */
  minGymLevel: z.number().int().positive().default(1),
  /** Training bonuses at this level (not cumulative). */
  rules: z.array(BonusRuleSchema).default([]),
  press: PressSchema.optional(),
  /** Session types that become free while this level is active. */
  freeSessions: z.array(z.string()).default([]),
});

const FacilityDefSchema = z.object({
  id: z.string(),
  label: z.string(),
  description: z.string(),
  /** The gym starts with it at level 1. */
  starter: z.boolean().default(false),
  /**
   * Shop grouping: training gear (Finanzas), unlockable areas, or one-shot
   * implementos (Tienda). Defaults to training.
   */
  category: z.enum(["training", "area", "implemento"]).default("training"),
  /**
   * Game weeks of construction for level N (N = target level). Areas use this;
   * training / implementos apply instantly when omitted or 0.
   */
  buildWeeksPerLevel: z.number().int().nonnegative().default(0),
  /** Staff role unlocked once the area is active (not under construction). */
  unlocksHiring: z.enum(["kinesiologo", "nutricionista", "marketing"]).optional(),
  /** Effect reserved for a future system; the text says so. */
  comingSoon: z.string().optional(),
  levels: z.array(FacilityLevelSchema).min(1),
});

const FacilitiesConfigSchema = z
  .object({
    version: z.string(),
    facilities: z.array(FacilityDefSchema).min(1),
  })
  .superRefine((cfg, ctx) => {
    const ids = new Set<string>();
    for (const f of cfg.facilities) {
      if (ids.has(f.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `instalación repetida: ${f.id}`,
        });
      }
      ids.add(f.id);
      f.levels.forEach((l, i) => {
        if (l.level !== i + 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `${f.id}: levels[${i}] debe ser el nivel ${i + 1}`,
          });
        }
      });
      if (f.starter && f.levels[0]!.price !== 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${f.id}: una instalación inicial cuesta 0 en el nivel 1`,
        });
      }
    }
  });

export type FacilitiesConfig = z.infer<typeof FacilitiesConfigSchema>;
export type FacilityDef = z.infer<typeof FacilityDefSchema>;
export type FacilityLevelDef = z.infer<typeof FacilityLevelSchema>;
export type FacilityPress = z.infer<typeof PressSchema>;

export const facilitiesConfig: FacilitiesConfig =
  FacilitiesConfigSchema.parse(facilitiesJson);

/** Facility levels by id; a missing id means not owned. */
export type FacilityLevels = Record<string, number>;

export function listFacilities(): FacilityDef[] {
  return facilitiesConfig.facilities;
}

export function getFacility(id: string): FacilityDef | undefined {
  return facilitiesConfig.facilities.find((f) => f.id === id);
}

export function startingFacilityLevels(): FacilityLevels {
  const out: FacilityLevels = {};
  for (const f of facilitiesConfig.facilities) if (f.starter) out[f.id] = 1;
  return out;
}

export function facilityMaxLevel(def: FacilityDef): number {
  return def.levels.length;
}

/** Level definition of an owned facility (null when not owned). */
export function facilityLevelDef(
  def: FacilityDef,
  level: number,
): FacilityLevelDef | null {
  return level >= 1 ? (def.levels[Math.min(level, def.levels.length) - 1] ?? null) : null;
}

/** Name of the facility at its current level ("Ring reglamentario"). */
export function facilityDisplayName(def: FacilityDef, level: number): string {
  return facilityLevelDef(def, level)?.label ?? def.label;
}

/** Weekly upkeep of every owned facility. */
export function facilitiesUpkeep(levels: FacilityLevels): number {
  let total = 0;
  for (const def of facilitiesConfig.facilities) {
    total += facilityLevelDef(def, levels[def.id] ?? 0)?.upkeep ?? 0;
  }
  return total;
}

/** Per-facility weekly upkeep lines (only owned facilities with upkeep > 0). */
export function facilitiesUpkeepLines(
  levels: FacilityLevels,
): { id: string; label: string; upkeep: number }[] {
  const out: { id: string; label: string; upkeep: number }[] = [];
  for (const def of facilitiesConfig.facilities) {
    const level = levels[def.id] ?? 0;
    const upkeep = facilityLevelDef(def, level)?.upkeep ?? 0;
    if (level > 0 && upkeep > 0) {
      out.push({
        id: def.id,
        label: facilityDisplayName(def, level),
        upkeep,
      });
    }
  }
  return out;
}

export function listFacilitiesByCategory(
  category: FacilityDef["category"],
): FacilityDef[] {
  return facilitiesConfig.facilities.filter((f) => f.category === category);
}

/** Session types made free by owned facilities/implementos. */
export function freeSessionsFromFacilities(levels: FacilityLevels): ReadonlySet<string> {
  const free = new Set<string>();
  for (const def of facilitiesConfig.facilities) {
    const lvl = facilityLevelDef(def, levels[def.id] ?? 0);
    for (const s of lvl?.freeSessions ?? []) free.add(s);
  }
  return free;
}

/** Weeks of construction for reaching `targetLevel` of a facility (0 = instant). */
export function facilityBuildWeeks(def: FacilityDef, targetLevel: number): number {
  if (def.buildWeeksPerLevel <= 0) return 0;
  return def.buildWeeksPerLevel * Math.max(1, targetLevel);
}

export function facilityBonusSources(levels: FacilityLevels): BonusSource[] {
  const out: BonusSource[] = [];
  for (const def of facilitiesConfig.facilities) {
    const lvl = facilityLevelDef(def, levels[def.id] ?? 0);
    if (lvl && lvl.rules.length > 0) {
      out.push({
        id: `facility:${def.id}`,
        label: facilityDisplayName(def, levels[def.id]!),
        rules: lvl.rules,
      });
    }
  }
  return out;
}

/** Press department of the gym at its current level, if any. */
export function pressEffect(levels: FacilityLevels): FacilityPress | null {
  for (const def of facilitiesConfig.facilities) {
    const press = facilityLevelDef(def, levels[def.id] ?? 0)?.press;
    if (press) return press;
  }
  return null;
}
