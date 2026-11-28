/**
 * The six combat stats of the radar, derived by sim-core from the primaries
 * and the style exactly as the fight engine does.
 */
import {
  deriveSecondaries,
  getStyleSecondaryMods,
  SECONDARY_FORMULAS,
  SECONDARY_KEYS,
  type PrimaryStats,
  type SecondaryModKey,
} from "@boxing-manager/sim-core/stats";
import { trainingConfig } from "@boxing-manager/sim-core/training";
import { DEFAULT_BOXER_STYLE } from "./boxerCreate";
import type { ManagerBoxer } from "./types";

/** Radar scale: the primaries' training cap, which also bounds the secondaries (± style). */
export const RADAR_MAX = trainingConfig.statGain.maxStat;

export const SECONDARY_LABEL: Record<SecondaryModKey, string> = {
  daño: "Daño",
  defensa: "Defensa",
  velocidad: "Velocidad",
  equilibrio: "Equilibrio",
  resistencia: "Resistencia",
  energia: "Energía",
};

const PRIMARY_SHORT: Record<keyof PrimaryStats, string> = {
  fuerza: "FUE",
  agilidad: "AGI",
  vitalidad: "VIT",
};

export type StatAxis = {
  key: SecondaryModKey;
  label: string;
  value: number;
  /** "FUE×0,65 + AGI×0,15 · fajador +8 %" */
  formula: string;
};

function decimal(n: number): string {
  return String(n).replace(".", ",");
}

function styleModText(style: string, mod: number | undefined): string {
  if (!mod) return "";
  const pct = Math.round(mod * 100);
  return ` · ${style} ${pct > 0 ? "+" : "−"}${Math.abs(pct)} %`;
}

export function radarStats(
  boxer: Pick<ManagerBoxer, "fuerza" | "agilidad" | "vitalidad" | "style">,
): StatAxis[] {
  const style = boxer.style || DEFAULT_BOXER_STYLE;
  const derived = deriveSecondaries(
    { fuerza: boxer.fuerza, agilidad: boxer.agilidad, vitalidad: boxer.vitalidad },
    style,
  );
  const mods = getStyleSecondaryMods(style);
  return SECONDARY_KEYS.map((key) => ({
    key,
    label: SECONDARY_LABEL[key],
    value: derived[key],
    formula:
      SECONDARY_FORMULAS[key]
        .map(([stat, weight]) => `${PRIMARY_SHORT[stat]}×${decimal(weight)}`)
        .join(" + ") + styleModText(style, mods[key]),
  }));
}
