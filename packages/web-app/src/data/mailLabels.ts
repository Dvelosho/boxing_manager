import type { MailItem } from "@boxing-manager/sim-core/mail";
import { formatMoney } from "./economyLabels";
import { gymAlertText, gymAlertTitle } from "./gymLabels";
import { formatGameDate } from "./trainingLabels";

const GYM_OFFICE = "Administración del gym";

export function mailPath(id: string): string {
  return `/correo/${encodeURIComponent(id)}`;
}

export function mailSender(m: MailItem): string {
  switch (m.kind) {
    case "oferta":
      return m.offer.brandName;
    case "contrato":
      return m.entry.brandName;
    default:
      return GYM_OFFICE;
  }
}

export function mailSubject(m: MailItem): string {
  switch (m.kind) {
    case "oferta":
      return m.offer.kind === "renovacion"
        ? `${m.offer.brandName} quiere renovar el contrato`
        : `${m.offer.brandName} te busca ${m.offer.reason.text}`;
    case "informe":
      return `Informe semanal: ${m.report.net >= 0 ? "+" : ""}${formatMoney(m.report.net)}`;
    case "aviso":
      return gymAlertTitle(m.alert);
    case "contrato":
      return m.entry.outcome === "finalizado"
        ? `Terminó el contrato con ${m.entry.brandName}`
        : m.entry.outcome === "inactividad"
          ? `${m.entry.brandName} rescindió el contrato por inactividad`
          : `${m.entry.brandName} terminó el contrato: ${m.entry.boxerName} dejó el gym`;
  }
}

/** One-line preview under the subject. */
export function mailPreview(m: MailItem): string {
  switch (m.kind) {
    case "oferta":
      return m.offer.kind === "renovacion"
        ? `Por ${m.offer.boxerName} · ${m.offer.durationDays} días más`
        : `Por ${m.offer.boxerName} · ${formatMoney(m.offer.payPerFight)} por pelea`;
    case "informe":
      return `Semana ${formatGameDate(m.report.weekStart)} → ${formatGameDate(m.report.weekEnd)} · caja ${formatMoney(m.report.balanceEnd)}`;
    case "aviso":
      return gymAlertText(m.alert);
    case "contrato":
      return `${m.entry.boxerName} · cobrado ${formatMoney(m.entry.totalEarned)}`;
  }
}
