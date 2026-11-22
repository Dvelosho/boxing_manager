import { readFileSync } from "node:fs";
import type { FighterState, GuardId, StanceId, StyleId } from "./types.js";

/** Primary attributes allocated on the boxer. */
export type PrimaryStats = {
  fuerza: number;
  agilidad: number;
  vitalidad: number;
};

/** Derived combat secondaries (pre / post style mods). */
export type SecondaryStats = {
  daño: number;
  defensa: number;
  velocidad: number;
  equilibrio: number;
  resistencia: number;
  energia: number;
};

export type SecondaryModKey = keyof SecondaryStats;

/** Fractional modifiers keyed like styles.json secondaryMods. */
export type SecondaryMods = Partial<Record<SecondaryModKey, number>>;

type StyleEntry = {
  id: string;
  name: string;
  secondaryMods: SecondaryMods;
};

type StylesCatalog = {
  version: string;
  styles: Record<string, StyleEntry>;
};

type TuningStats = {
  hpBase: number;
  hpPerVitalidad: number;
  energyBase: number;
  energyPerSecondary: number;
  equilibriumBase: number;
  equilibriumPerSecondary: number;
};

type TuningCatalog = {
  stats: TuningStats;
};

function loadJson<T>(relativeFromThisModule: string): T {
  const url = new URL(relativeFromThisModule, import.meta.url);
  return JSON.parse(readFileSync(url, "utf8")) as T;
}

const stylesCatalog = loadJson<StylesCatalog>("../data/styles.json");
const tuningCatalog = loadJson<TuningCatalog>("../data/tuning.json");

const SECONDARY_KEYS: SecondaryModKey[] = [
  "daño",
  "defensa",
  "velocidad",
  "equilibrio",
  "resistencia",
  "energia",
];

function normalizeStyleId(estilo: string): string {
  return estilo.trim().toLowerCase();
}

/** Resolve style secondaryMods from styles.json; empty/unknown → {}. */
export function getStyleSecondaryMods(estilo: string): SecondaryMods {
  const key = normalizeStyleId(estilo);
  if (!key) return {};
  return stylesCatalog.styles[key]?.secondaryMods ?? {};
}

function applyMods(base: SecondaryStats, mods: SecondaryMods): SecondaryStats {
  const out = { ...base };
  for (const key of SECONDARY_KEYS) {
    const m = mods[key];
    if (m !== undefined) {
      out[key] = base[key] * (1 + m);
    }
  }
  return out;
}

/**
 * Derive secondary combat stats from primaries, then apply style + optional mods.
 * Style mods come from packages/sim-core/data/styles.json.
 */
export function deriveSecondaries(
  base: PrimaryStats,
  estilo: string,
  mods?: SecondaryMods,
): SecondaryStats {
  const { fuerza: FUE, agilidad: AGI, vitalidad: VIT } = base;

  const raw: SecondaryStats = {
    daño: FUE * 0.65 + AGI * 0.15,
    defensa: AGI * 0.5 + VIT * 0.3,
    velocidad: AGI * 0.8 + FUE * 0.1,
    equilibrio: VIT * 0.45 + FUE * 0.25 + AGI * 0.2,
    resistencia: VIT * 0.6 + FUE * 0.15,
    energia: VIT * 0.5 + FUE * 0.25,
  };

  const styleMods = getStyleSecondaryMods(estilo);
  const afterStyle = applyMods(raw, styleMods);
  if (!mods || Object.keys(mods).length === 0) {
    return afterStyle;
  }
  return applyMods(afterStyle, mods);
}

/**
 * Build a full initial FighterState from primaries + style + stance/guard.
 * Max vitals use data/tuning.json coefficients.
 */
export function initFighterState(
  base: PrimaryStats,
  estilo: string,
  postura: StanceId,
  guardia: GuardId,
  id = "fighter",
): FighterState {
  const secondaries = deriveSecondaries(base, estilo);
  const t = tuningCatalog.stats;

  const hpMax = t.hpBase + base.vitalidad * t.hpPerVitalidad;
  const energyMax = t.energyBase + secondaries.energia * t.energyPerSecondary;
  const equilibriumMax =
    t.equilibriumBase + secondaries.equilibrio * t.equilibriumPerSecondary;

  return {
    id,
    hp: hpMax,
    hpMax,
    energy: energyMax,
    energyMax,
    equilibrium: equilibriumMax,
    equilibriumMax,
    stance: postura,
    guard: guardia,
    style: normalizeStyleId(estilo) as StyleId,
    stats: secondaries,
    primaries: { ...base },
  };
}
