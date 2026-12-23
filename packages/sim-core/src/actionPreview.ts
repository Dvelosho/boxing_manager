/**
 * Human-readable damage / energy preview for prep and profile UIs.
 * Pure catalog read — no fighter stats (those vary per boxer).
 */
import { getCatalogAction, type CatalogAction } from "./catalog.js";
import type { CombatDistance } from "./distance.js";

export type ActionPreview = {
  id: string;
  damage: number | null;
  energy: number;
  kFue: number | null;
  ritmoBonus: number;
  distanceDelta: number;
  /** Distances where the move can be used. Empty means every distance. */
  validDistances: CombatDistance[];
  formula: string;
};

function previewFromEntry(entry: CatalogAction): ActionPreview {
  const damage =
    entry.type === "offensive" && entry.baseDamage !== undefined
      ? entry.baseDamage
      : null;
  const energy = entry.baseEnergyCost ?? 0;
  const kFue =
    entry.type === "offensive" && entry.kFue !== undefined ? entry.kFue : null;
  const ritmoBonus = entry.ritmoBonus ?? 0;
  const distanceDelta = entry.distanceDelta ?? 0;
  const validDistances = [...(entry.validDistances ?? [])];

  let formula: string;
  if (entry.type === "offensive") {
    const parts = [
      `daño ${damage ?? 0}`,
      kFue !== null ? `+ daño×${kFue}` : null,
      `energía ${energy}`,
    ].filter(Boolean);
    if (ritmoBonus > 0) parts.push(`ritmo +${ritmoBonus}`);
    formula = parts.join(" · ");
  } else if (entry.category === "evasion") {
    const evade = entry.evasionBonus ?? 0;
    formula = `evasión +${Math.round(evade * 100)}% · energía ${energy}`;
    if (distanceDelta !== 0) {
      formula += distanceDelta < 0 ? " · adelanta" : " · retrocede";
    }
  } else if (entry.category === "block") {
    formula = `mitigación +${Math.round((entry.mitigationBonus ?? 0) * 100)}% · energía ${energy}`;
  } else if (entry.category === "footwork" || distanceDelta !== 0) {
    formula = `energía ${energy}${distanceDelta < 0 ? " · acerca" : distanceDelta > 0 ? " · aleja" : ""}`;
  } else if (entry.category === "recovery") {
    formula = `recupera ${entry.energyRegen ?? 0} energía`;
  } else {
    formula = `energía ${energy}`;
  }

  return {
    id: entry.id,
    damage,
    energy,
    kFue,
    ritmoBonus,
    distanceDelta,
    validDistances,
    formula,
  };
}

/** Preview for a catalog action id; null if unknown. */
export function actionPreview(actionId: string): ActionPreview | null {
  const entry = getCatalogAction(actionId);
  if (!entry || entry.id === "adaptativo") return null;
  return previewFromEntry(entry);
}
