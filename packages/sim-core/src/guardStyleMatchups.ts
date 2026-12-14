/**
 * Style ↔ catalog-guard RPS (ENGINE_VERSION 5).
 * Defender's `plan.guardia` vs attacker's fighting style moves damage taken
 * and hit chance. Numbers live in data/guardStyleMatchups.json.
 */

import { z } from "zod";
import matchupsJson from "../data/guardStyleMatchups.json" with { type: "json" };
import { normalizeStyleId } from "./catalog.js";

const RelationSchema = z.enum(["advantage", "neutral", "disadvantage"]);

const StyleGuardsSchema = z.object({
  advantage: z.array(z.string()).min(1),
  disadvantage: z.array(z.string()).min(1),
});

const GuardStyleConfigSchema = z.object({
  version: z.string(),
  advantageDamageTakenMult: z.number().positive(),
  disadvantageDamageTakenMult: z.number().positive(),
  advantageAccuracyPenalty: z.number(),
  disadvantageAccuracyBonus: z.number(),
  byStyle: z.record(z.string(), StyleGuardsSchema),
});

export type GuardStyleRelation = z.infer<typeof RelationSchema>;
export type GuardStyleConfig = z.infer<typeof GuardStyleConfigSchema>;

export const guardStyleConfig: GuardStyleConfig =
  GuardStyleConfigSchema.parse(matchupsJson);

/** How well `guardId` fares against punches from `attackerStyle`. */
export function guardVsStyleRelation(
  guardId: string | null | undefined,
  attackerStyle: string | null | undefined,
): GuardStyleRelation {
  if (!guardId || !attackerStyle) return "neutral";
  const style = normalizeStyleId(attackerStyle);
  const entry = guardStyleConfig.byStyle[style];
  if (!entry) return "neutral";
  if (entry.advantage.includes(guardId)) return "advantage";
  if (entry.disadvantage.includes(guardId)) return "disadvantage";
  return "neutral";
}

/** Multiplier on damage the defender takes (advantage → less). */
export function guardStyleDamageTakenMult(
  guardId: string | null | undefined,
  attackerStyle: string | null | undefined,
): number {
  const rel = guardVsStyleRelation(guardId, attackerStyle);
  if (rel === "advantage") return guardStyleConfig.advantageDamageTakenMult;
  if (rel === "disadvantage") return guardStyleConfig.disadvantageDamageTakenMult;
  return 1;
}

/** Additive accuracy delta for the attacker vs this guard. */
export function guardStyleAccuracyDelta(
  guardId: string | null | undefined,
  attackerStyle: string | null | undefined,
): number {
  const rel = guardVsStyleRelation(guardId, attackerStyle);
  if (rel === "advantage") return guardStyleConfig.advantageAccuracyPenalty;
  if (rel === "disadvantage") return guardStyleConfig.disadvantageAccuracyBonus;
  return 0;
}

/** Guard ids that work well against a rival style (for prep UI). */
export function recommendedGuardsAgainst(rivalStyle: string): string[] {
  const style = normalizeStyleId(rivalStyle);
  return [...(guardStyleConfig.byStyle[style]?.advantage ?? [])];
}

const GUARD_TIP_LABELS: Record<string, string> = {
  alta: "alta",
  media: "media",
  baja: "baja",
  flexible: "flexible",
  philly_shell: "Philly Shell",
  peek_a_boo: "Peek-a-Boo",
  cruzada: "cruzada",
  larga: "larga",
};

const STYLE_TIP_LABELS: Record<string, string> = {
  estilista: "estilista",
  fajador: "fajador",
  contragolpeador: "contragolpeador",
  presionador: "presionador",
  movil: "móvil",
};

/** Short Spanish tip for prep: which guards counter the rival style. */
export function guardStyleTip(rivalStyle: string): string | null {
  const recs = recommendedGuardsAgainst(rivalStyle);
  if (recs.length === 0) return null;
  const style = normalizeStyleId(rivalStyle);
  const styleLabel = STYLE_TIP_LABELS[style] ?? style;
  const names = recs
    .slice(0, 2)
    .map((id) => GUARD_TIP_LABELS[id] ?? id)
    .join(" o ");
  return `Contra ${styleLabel}: ${names} suele aguantar mejor.`;
}

export function guardStyleLabel(rel: GuardStyleRelation): string {
  if (rel === "advantage") return "Ventaja";
  if (rel === "disadvantage") return "Desventaja";
  return "Neutro";
}
