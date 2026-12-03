/**
 * Pokémon-like move matchups: offensive category vs active defensive category.
 * Numbers live in data/moveMatchups.json.
 */

import { z } from "zod";
import matchupsJson from "../data/moveMatchups.json" with { type: "json" };
import { actionsCatalog } from "./catalog.js";

const RelationSchema = z.enum(["advantage", "neutral", "disadvantage"]);

const MatchupsConfigSchema = z.object({
  version: z.string(),
  advantageMult: z.number().positive(),
  disadvantageMult: z.number().positive(),
  chart: z.record(z.string(), z.record(z.string(), RelationSchema)),
  offensiveAlias: z.record(z.string(), z.string()),
});

export type MatchupsConfig = z.infer<typeof MatchupsConfigSchema>;
export type MatchupRelation = z.infer<typeof RelationSchema>;

export const matchupsConfig: MatchupsConfig =
  MatchupsConfigSchema.parse(matchupsJson);

export function offensiveCategory(actionId: string): string | null {
  const alias = matchupsConfig.offensiveAlias[actionId];
  if (alias) return alias;
  const cat = actionsCatalog.actions[actionId]?.category;
  return cat ?? null;
}

export function defensiveCategory(actionId: string | null | undefined): string | null {
  if (!actionId) return null;
  const entry = actionsCatalog.actions[actionId];
  if (!entry) return null;
  if (entry.type !== "defensive" && entry.type !== "movement") return null;
  return entry.category ?? null;
}

export function matchupRelation(
  attackId: string,
  defenseId: string | null | undefined,
): MatchupRelation {
  const off = offensiveCategory(attackId);
  const def = defensiveCategory(defenseId);
  if (!off || !def) return "neutral";
  return matchupsConfig.chart[off]?.[def] ?? "neutral";
}

export function matchupMultiplier(
  attackId: string,
  defenseId: string | null | undefined,
): number {
  const rel = matchupRelation(attackId, defenseId);
  if (rel === "advantage") return matchupsConfig.advantageMult;
  if (rel === "disadvantage") return matchupsConfig.disadvantageMult;
  return 1;
}

export function matchupLabel(rel: MatchupRelation): string {
  if (rel === "advantage") return "Ventaja";
  if (rel === "disadvantage") return "Desventaja";
  return "Neutro";
}
