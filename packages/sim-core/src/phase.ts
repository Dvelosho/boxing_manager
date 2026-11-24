import { z } from "zod";
import { tuningCatalog } from "./catalog.js";

export enum Phase {
  INITIAL = "initial",
  MIDDLE = "middle",
  FINAL = "final",
}

export const PhaseModifiersSchema = z.object({
  aggressionBonus: z.number(),
  energyCostMod: z.number().positive(),
  preferredActions: z.array(z.string()),
});
export type PhaseModifiers = z.infer<typeof PhaseModifiersSchema>;

const PhaseWindowSchema = z.object({
  startTick: z.number().int().nonnegative(),
  endTick: z.number().int().nonnegative(),
  name: z.string().min(1),
});

export const CombatPhasesSchema = z.object({
  initial: PhaseWindowSchema,
  middle: PhaseWindowSchema,
  final: PhaseWindowSchema,
});

export const PhaseModifiersMapSchema = z.object({
  initial: PhaseModifiersSchema,
  middle: PhaseModifiersSchema,
  final: PhaseModifiersSchema,
});

/** Closing seconds of the round (tick ≥ 250 with default 300-tick rounds). */
export function isInClosingSeconds(tick: number): boolean {
  const final = tuningCatalog.combat.phases?.final;
  const start = final?.startTick ?? 250;
  return tick >= start;
}

export function getPhase(tick: number): Phase {
  const phases = tuningCatalog.combat.phases;
  if (!phases) {
    if (tick < 50) return Phase.INITIAL;
    if (tick < 250) return Phase.MIDDLE;
    return Phase.FINAL;
  }
  if (tick >= phases.final.startTick && tick <= phases.final.endTick) {
    return Phase.FINAL;
  }
  if (tick >= phases.middle.startTick && tick <= phases.middle.endTick) {
    return Phase.MIDDLE;
  }
  return Phase.INITIAL;
}

export function getPhaseModifiers(phase: Phase): PhaseModifiers {
  const mods = tuningCatalog.combat.phaseModifiers;
  const fallback: PhaseModifiers = {
    aggressionBonus: 0,
    energyCostMod: 1,
    preferredActions: [],
  };
  if (!mods) return fallback;
  const raw = mods[phase] ?? fallback;
  return PhaseModifiersSchema.parse(raw);
}
