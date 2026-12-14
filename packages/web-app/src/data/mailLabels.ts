import type { BoxerDeparture, MailItem } from "@boxing-manager/sim-core/mail";
import { formatMoney } from "./economyLabels";
import { reportSender } from "./scoutLabels";
import { gymAlertText, gymAlertTitle } from "./gymLabels";
import { formatGameDate } from "./trainingLabels";

/** What happened to the sponsors and offers of a boxer who left. */
export function departureSummary(d: BoxerDeparture): string {
  const contracts = d.endedContracts.length;
  const parts = [
    contracts === 0
      ? "Sin contratos activos"
      : `${contracts} ${contracts === 1 ? "contrato terminado" : "contratos terminados"} sin multa`,
    d.deletedOffers === 0
      ? "sin ofertas pendientes"
      : `${d.deletedOffers} ${d.deletedOffers === 1 ? "oferta borrada" : "ofertas borradas"}`,
  ];
  return parts.join(" · ");
}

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
    case "ojeador":
      return reportSender(m.report);
    case "mafia":
    case "historia":
    case "tutorial":
    case "marketing":
    case "pelea":
    case "entreno":
    case "evento":
      return m.sender;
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
    case "baja":
      return m.departure.reason === "despedido"
        ? `Despediste a ${m.departure.boxerName}`
        : `${m.departure.boxerName} dejó el gym`;
    case "ojeador":
      return m.status === "fichado"
        ? `Fichaste a ${m.report.prospect.name}`
        : m.status === "perdido"
          ? m.report.source === "gym"
            ? "El boxeador de tu gym se fue a otro gym"
            : "El prospecto del ojeador firmó con otro gym"
          : m.report.source === "gym"
            ? "Búsqueda en tu gym: encontraste un boxeador"
            : "Informe del ojeador: encontré un prospecto";
    case "contrato":
      return m.entry.outcome === "finalizado"
        ? `Terminó el contrato con ${m.entry.brandName}`
        : m.entry.outcome === "inactividad"
          ? `${m.entry.brandName} rescindió el contrato por inactividad`
          : `${m.entry.brandName} terminó el contrato: ${m.entry.boxerName} dejó el gym`;
    case "mafia":
    case "historia":
    case "tutorial":
    case "marketing":
    case "pelea":
    case "entreno":
    case "evento":
      return m.subject;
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
    case "baja":
      return departureSummary(m.departure);
    case "ojeador":
      return m.report.description;
    case "contrato":
      return `${m.entry.boxerName} · cobrado ${formatMoney(m.entry.totalEarned)}`;
    case "mafia":
      return m.status === "gameover"
        ? m.payload.body
        : `Cobro ${formatMoney(m.payload.amountDue)} · vence ${formatGameDate(m.payload.dueDate)}`;
    case "historia":
      return m.payload.price > 0
        ? `${m.payload.body.slice(0, 80)}… · ${formatMoney(m.payload.price)}`
        : m.payload.body.slice(0, 100);
    case "tutorial":
      return m.payload.tournamentLabel;
    case "marketing":
      return m.offer.body.slice(0, 100);
    case "pelea":
      return m.report.summary;
    case "entreno":
      return m.payload.body.slice(0, 100);
    case "evento":
      return m.payload.eventLabel;
  }
}
