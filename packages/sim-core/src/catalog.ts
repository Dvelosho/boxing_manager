import { readFileSync } from "node:fs";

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

export type TuningCatalog = {
  combat: {
    tickDurationMs: number;
    roundDurationTicks: number;
    restDurationTicks: number;
    energyRecoveryBetweenRounds: number;
    hpRecoveryBetweenRounds: number;
    equilibriumResetBetweenRounds: number;
  };
  stats: {
    hpBase: number;
    hpPerVitalidad: number;
    energyBase: number;
    energyPerSecondary: number;
    equilibriumBase: number;
    equilibriumPerSecondary: number;
  };
  formulas: {
    accuracy: { skillCoefficient: number; speedDifferenceCoefficient: number; min: number; max: number };
    mitigation: { defenseCoefficient: number; guardBonus: number; guardCap: number };
    damage: { skillFloor: number; skillCeiling: number };
    knockdown?: {
      baseProbability: number;
      hpFactor: number;
      resistanceCoefficient: number;
      maxAttempts: number;
    };
  };
  ai: {
    studyPhaseTicks: number;
    exchangePhaseTicks: number;
    closingPhaseTicks: number;
    closingAggressionBonus: number;
    closingEnergyPenalty: number;
  };
  judging: {
    effectiveDamage: number;
    cleanPunches: number;
    knockdowns: number;
    ringControl: number;
  };
};

export const stylesCatalog = loadJson<StylesCatalog>(
  "../data/styles.json",
  import.meta.url,
);

export const tuningCatalog = loadJson<TuningCatalog>(
  "../data/tuning.json",
  import.meta.url,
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
