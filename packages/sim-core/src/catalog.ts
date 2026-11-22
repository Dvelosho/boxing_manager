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

export type StyleEntry = {
  id: string;
  name: string;
  secondaryMods: Record<string, number>;
  actionMods?: Record<string, ActionMod>;
  aiBehavior?: {
    counterDamageBonus?: number;
    [key: string]: unknown;
  };
};

export type StylesCatalog = {
  version: string;
  styles: Record<string, StyleEntry>;
};

export type TuningCatalog = {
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
};

export const stylesCatalog = loadJson<StylesCatalog>(
  "../data/styles.json",
  import.meta.url,
);

export const tuningCatalog = loadJson<TuningCatalog>(
  "../data/tuning.json",
  import.meta.url,
);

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
