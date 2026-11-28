import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { OfferMail } from "@boxing-manager/sim-core/mail";
import {
  daysToAnswer,
  gymContracts,
  sponsorsConfig,
} from "@boxing-manager/sim-core/sponsors";
import {
  daysLeftText,
  formatMoney,
  HISTORY_LABELS,
} from "../../data/economyLabels";
import { gymAlertText } from "../../data/gymLabels";
import { mailSender, mailSubject } from "../../data/mailLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { WeeklyReportCard } from "../gym/WeeklyReportCard";
import { ProspectReport } from "../scout/ProspectReport";
import { SponsorTerms } from "../sponsors/SponsorTerms";

const LINK =
  "touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold";

function OfferBody({ mail }: { mail: OfferMail }) {
  const gameDate = useManagerStore((s) => s.gameDate);
  const sponsorship = useManagerStore((s) => s.sponsorship);
  const answerOffer = useManagerStore((s) => s.answerOffer);
  const [error, setError] = useState<string | null>(null);
  const { offer } = mail;
  const renewal = offer.kind === "renovacion";
  const full =
    !renewal &&
    gymContracts(sponsorship, offer.gymId).length >=
      sponsorsConfig.maxActiveContracts;

  function answer(accept: boolean) {
    const res = answerOffer(mail.id, accept);
    setError(res.ok ? null : res.reason);
  }

  return (
    <>
      <p className="text-sm leading-relaxed" data-testid="mail-body">
        {offer.reason.body}
      </p>
      <p className="text-sm text-[var(--color-muted)]">
        {renewal
          ? `Si no respondes antes del ${formatGameDate(offer.expiresOn)}, el contrato termina ese día.`
          : `Ofrecemos un contrato a tu gym por ${offer.boxerName}: las condiciones se miden con sus peleas y el pago va a la caja del gym. Dura ${offer.durationDays} días de juego.`}
      </p>
      <div
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="offer-terms"
      >
        <div className="flex items-baseline justify-between gap-2">
          <p className="font-display text-base">{offer.brandName}</p>
          <p className="font-display text-lg">
            {formatMoney(offer.payPerFight)}
            <span className="ml-1 text-[10px] uppercase text-[var(--color-muted)]">
              por pelea
            </span>
          </p>
        </div>
        <p className="text-xs text-[var(--color-muted)]">
          {renewal
            ? `${offer.durationDays} días más`
            : `Duración: ${offer.durationDays} días`}
        </p>
        <SponsorTerms terms={offer} />
      </div>

      {mail.status === "pendiente" ? (
        <>
          <p
            className="text-sm font-semibold text-amber-300"
            data-testid="offer-deadline"
          >
            {daysLeftText(daysToAnswer(offer.expiresOn, gameDate))} para
            responder (hasta el {formatGameDate(offer.expiresOn)})
          </p>
          {full && (
            <p className="text-xs text-brand-light" data-testid="offer-full">
              El gym ya tiene {sponsorsConfig.maxActiveContracts} contratos
              activos: espera a que termine uno para aceptar.
            </p>
          )}
          {error && (
            <p className="text-sm text-brand-light" role="alert">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => answer(true)}
              disabled={full}
              data-testid="offer-accept"
            >
              {renewal ? "Renovar" : "Aceptar"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => answer(false)}
              data-testid="offer-decline"
            >
              Rechazar
            </Button>
          </div>
        </>
      ) : (
        <p
          className={`rounded-md p-3 text-sm ${
            mail.status === "aceptada"
              ? "border border-green-400/40 bg-green-500/10"
              : "border border-white/10 bg-white/5"
          }`}
          data-testid="offer-status"
        >
          {mail.status === "aceptada"
            ? renewal
              ? "Renovaste el contrato."
              : "Aceptaste la oferta: el contrato ya es del gym."
            : renewal
              ? "Rechazaste la renovación: el contrato termina en su fecha."
              : "Rechazaste la oferta: quedó en el historial de patrocinadores."}
        </p>
      )}
      <Link
        to="/patrocinadores"
        className={LINK}
        data-testid="mail-to-sponsors"
      >
        Ver patrocinadores del gym
      </Link>
    </>
  );
}

export function MailDetailPage() {
  const { id = "" } = useParams();
  const mail = useManagerStore((s) => s.mailbox.items.find((m) => m.id === id));
  const readMail = useManagerStore((s) => s.readMail);
  const unread = mail !== undefined && !mail.read;

  useEffect(() => {
    if (unread) readMail(id);
  }, [id, unread, readMail]);

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="mail-detail">
      <Link
        to="/correo"
        className="self-start text-sm text-brand-light underline"
      >
        ← Correo
      </Link>
      {!mail ? (
        <p
          className="text-sm text-[var(--color-muted)]"
          data-testid="mail-missing"
        >
          Este correo ya no está: las ofertas sin responder se borran al vencer.
        </p>
      ) : (
        <>
          <header>
            <p className="text-xs text-[var(--color-muted)]">
              De{" "}
              <span className="font-semibold text-white">
                {mailSender(mail)}
              </span>{" "}
              · {formatGameDate(mail.date)}
            </p>
            <h1
              className="mt-1 font-display text-xl leading-tight"
              data-testid="mail-subject"
            >
              {mailSubject(mail)}
            </h1>
          </header>

          {mail.kind === "oferta" && <OfferBody mail={mail} />}

          {mail.kind === "ojeador" && <ProspectReport mail={mail} />}

          {mail.kind === "informe" && (
            <>
              <WeeklyReportCard report={mail.report} showWarnings={false} />
              <Link to="/gym" className={LINK}>
                Ver finanzas del gym
              </Link>
            </>
          )}

          {mail.kind === "aviso" && (
            <>
              <p className="text-sm leading-relaxed" data-testid="mail-body">
                {gymAlertText(mail.alert)}
              </p>
              <Link to="/gym" className={LINK}>
                Ir al gym
              </Link>
            </>
          )}

          {mail.kind === "baja" && (
            <>
              <p className="text-sm leading-relaxed" data-testid="mail-body">
                {mail.departure.reason === "despedido"
                  ? `Despediste a ${mail.departure.boxerName}: se cancelaron sus peleas pendientes.`
                  : `${mail.departure.boxerName} dejó el gym y sus peleas pendientes se cancelaron.`}{" "}
                {mail.departure.endedContracts.length > 0
                  ? `Los contratos con ${mail.departure.endedContracts
                      .map((c) => c.brandName)
                      .join(", ")} terminaron sin multa ni penalización.`
                  : "No tenía contratos de patrocinio activos."}{" "}
                {mail.departure.deletedOffers > 0
                  ? `Las ${mail.departure.deletedOffers} ofertas de patrocinio que esperaban respuesta por él se borraron.`
                  : "No tenía ofertas pendientes."}
              </p>
              <Link to="/patrocinadores" className={LINK}>
                Ver patrocinadores del gym
              </Link>
            </>
          )}

          {mail.kind === "contrato" && (
            <>
              <p className="text-sm leading-relaxed" data-testid="mail-body">
                {HISTORY_LABELS[mail.entry.outcome]}: el contrato por{" "}
                {mail.entry.boxerName} terminó el{" "}
                {formatGameDate(mail.entry.date)}
                {mail.entry.renewals > 0
                  ? ` después de ${mail.entry.renewals} ${mail.entry.renewals === 1 ? "renovación" : "renovaciones"}`
                  : ""}
                . En total pagó {formatMoney(mail.entry.totalEarned)} a la caja
                del gym.
              </p>
              <Link to="/patrocinadores" className={LINK}>
                Ver historial de patrocinadores
              </Link>
            </>
          )}
        </>
      )}
    </section>
  );
}
