import {
  conditionLabel,
  staffRole,
  tierDef,
  type HistoryOutcome,
  type SponsorCondition,
  type SponsorTerms,
} from "@boxing-manager/sim-core/sponsors";

/** "$1.250": dot as thousands separator, independent of the runtime locale. */
export function formatMoney(n: number): string {
  const rounded = Math.round(n);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}$${String(Math.abs(rounded)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
}

export function formatPopularity(n: number): string {
  return String(Math.round(n));
}

export function formatDelta(n: number): string {
  const v = Math.round(n * 10) / 10;
  return `${v >= 0 ? "+" : "−"}${Math.abs(v)}`;
}

export function tierLabel(tierId: string): string {
  return tierDef(tierId)?.label ?? tierId;
}

export function conditionsText(conditions: readonly SponsorCondition[]): string[] {
  return conditions.length > 0
    ? conditions.map(conditionLabel)
    : ["Sin condiciones: cobras en cada pelea"];
}

export function percentText(pct: number): string {
  return `${Math.round(pct * 100)}%`;
}

export type BenefitLine = { text: string; comingSoon?: string };

/** What a sponsor gives the gym: pay per fight plus extra benefits. */
export function benefitsText(
  terms: Pick<SponsorTerms, "payPerFight" | "benefits">,
): BenefitLine[] {
  const lines: BenefitLine[] = [
    {
      text: `${formatMoney(terms.payPerFight)} por pelea para la caja del gym`,
    },
  ];
  const discount = terms.benefits.trainingDiscount;
  if (discount) {
    lines.push({
      text:
        discount >= 1
          ? "Paga todas las sesiones de pago de entrenamiento"
          : `Paga el ${percentText(discount)} de las sesiones de pago de entrenamiento`,
    });
  }
  const food = terms.benefits.foodDiscount;
  if (food) {
    lines.push({
      text:
        food >= 1
          ? "Paga toda la comida del gym"
          : `Descuento del ${percentText(food)} en la comida del gym`,
    });
  }
  const role = terms.benefits.staff
    ? staffRole(terms.benefits.staff)
    : undefined;
  if (role) {
    lines.push({
      text: `Presta un ${role.label.toLowerCase()} al gym, sin sueldo`,
      ...(role.comingSoon ? { comingSoon: role.comingSoon } : {}),
    });
  }
  return lines;
}

export const HISTORY_LABELS: Record<HistoryOutcome, string> = {
  rechazada: "Oferta rechazada",
  expirada: "Oferta expirada",
  finalizado: "Contrato finalizado",
  inactividad: "Rescindido por inactividad",
  "sin-boxeador": "El boxeador dejó el gym",
  cancelado: "Cancelado por el gym",
};

/** "Quedan 3 días" / "Último día" (days left, today included). */
export function daysLeftText(days: number): string {
  if (days <= 0) return "Vencida";
  return days === 1 ? "Último día" : `Quedan ${days} días`;
}

export const OUTCOME_LABELS = {
  win: "Victoria",
  loss: "Derrota",
  draw: "Empate",
} as const;
