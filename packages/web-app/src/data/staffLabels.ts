import type { BonusChannel, BonusRule } from "@boxing-manager/sim-core/bonuses";
import type { FacilityLevelDef } from "@boxing-manager/sim-core/staff";
import { trainingConfig } from "@boxing-manager/sim-core/training";
import { formatMoney } from "./economyLabels";

const CHANNEL_LABELS: Record<BonusChannel, string> = {
  move: "golpes",
  combo: "combos",
  stance: "posturas (retirado)",
  guard: "guardias",
  defense: "defensa",
  stat: "fuerza, agilidad y vitalidad",
};

export function percent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

function list(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

function scopeText(rule: BonusRule): string {
  const channels = rule.channels
    ? list(rule.channels.map((c) => CHANNEL_LABELS[c]))
    : "todo lo entrenado";
  if (!rule.sessions) return channels;
  const sessions = list(
    rule.sessions.map((s) => trainingConfig.sessions[s]?.label ?? s),
  );
  return rule.channels ? `${channels} en ${sessions}` : `${sessions}`;
}

/** "+8% en golpes y combos · +8% de aprendizaje" for each rule. */
export function rulesText(rules: readonly BonusRule[]): string {
  return rules
    .filter((r) => r.gain > 0 || r.learn > 0)
    .map((r) => {
      const parts: string[] = [];
      if (r.gain > 0) parts.push(`+${percent(r.gain)} de ganancia en ${scopeText(r)}`);
      if (r.learn > 0) parts.push(`+${percent(r.learn)} de aprendizaje`);
      return parts.join(" · ");
    })
    .join(" · ");
}

export function pressText(press: NonNullable<FacilityLevelDef["press"]>): string {
  return `Cada semana: +${press.gymPerWeek} popularidad del gym (hasta ${press.gymCeiling}) y +${press.boxerPerWeek} a cada boxeador (hasta ${press.boxerCeiling}).`;
}

/** What a facility level does, or that it has no effect yet. */
export function facilityEffectText(level: FacilityLevelDef): string {
  const parts: string[] = [];
  if (level.rules.length > 0) parts.push(rulesText(level.rules));
  if (level.press) parts.push(pressText(level.press));
  if (level.freeSessions.length > 0) {
    const sessions = level.freeSessions
      .map((s) => trainingConfig.sessions[s]?.label ?? s)
      .join(", ");
    parts.push(`Entrena gratis: ${sessions}`);
  }
  return parts.join(" ");
}

export function upkeepText(upkeep: number): string {
  return upkeep > 0 ? `mantención ${formatMoney(upkeep)}/semana` : "sin mantención";
}
