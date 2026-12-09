import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import type {
  FightMail,
  MafiaMail,
  MarketingMail,
  OfferMail,
  StoryOfferMail,
  TrainMail,
  TutorialMail,
} from "@boxing-manager/sim-core/mail";
import { getCombo } from "@boxing-manager/sim-core/combos";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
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
import {
  aptitudeLabel,
  formatGameDate,
  MOVE_LABELS,
  STAT_LABELS,
} from "../../data/trainingLabels";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { WeeklyReportCard } from "../gym/WeeklyReportCard";
import { ProspectReport } from "../scout/ProspectReport";
import { SponsorTerms } from "../sponsors/SponsorTerms";

function moveLabel(id: string): string {
  return MOVE_LABELS[id] ?? id.replace(/_/g, " ");
}

function skillLabel(id: string): string {
  return MOVE_LABELS[id] ?? id.replace(/_/g, " ");
}

function comboLabel(id: string): string {
  return getCombo(id)?.name ?? skillLabel(id);
}

function FightReportBody({ mail }: { mail: FightMail }) {
  const { report } = mail;
  return (
    <>
      <p className="text-sm leading-relaxed" data-testid="mail-body">
        {report.summary}
      </p>
      <div
        className="rounded-md border border-sky-400/40 bg-sky-500/15 p-3 text-sm"
        data-testid="fight-mail-dealt"
      >
        <p className="font-semibold text-sky-100">Daño que conectaste</p>
        {report.dealt.length === 0 ? (
          <p className="mt-1 text-xs text-[var(--color-muted)]">Sin golpes limpios.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1">
            {report.dealt.map((line) => (
              <li
                key={line.moveId}
                className="flex justify-between gap-3 tabular-nums"
              >
                <span>{moveLabel(line.moveId)}</span>
                <span>{line.damage.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div
        className="rounded-md border border-rose-400/40 bg-rose-500/15 p-3 text-sm"
        data-testid="fight-mail-taken"
      >
        <p className="font-semibold text-rose-100">Daño que recibiste</p>
        {report.taken.length === 0 ? (
          <p className="mt-1 text-xs text-[var(--color-muted)]">Sin golpes limpios del rival.</p>
        ) : (
          <ul className="mt-2 flex flex-col gap-1">
            {report.taken.map((line) => (
              <li
                key={line.moveId}
                className="flex justify-between gap-3 tabular-nums"
              >
                <span>{moveLabel(line.moveId)}</span>
                <span>{line.damage.toFixed(1)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Link to={`/evento/${report.eventId}/resultado`} className={LINK}>
        Ver resultado en pantalla
      </Link>
    </>
  );
}

function TrainReportBody({ mail }: { mail: TrainMail }) {
  return (
    <>
      <p className="text-sm leading-relaxed" data-testid="mail-body">
        Informe diario del {mail.payload.localDate}
        {mail.payload.gameDate
          ? ` (día de juego ${formatGameDate(mail.payload.gameDate)})`
          : ""}
        .
      </p>
      <div className="flex flex-col gap-3" data-testid="train-mail-boxers">
        {mail.payload.boxers.map((b) => (
          <div
            key={b.boxerId}
            className="rounded-md border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm"
            data-testid={`train-mail-boxer-${b.boxerId}`}
          >
            <p className="font-semibold">{b.boxerName}</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {b.sessions.length > 0 ? b.sessions.join(", ") : "Descanso"}
            </p>
            {b.statDeltas.length > 0 && (
              <ul className="mt-2 flex flex-col gap-0.5 text-xs tabular-nums">
                {b.statDeltas.map((d) => {
                  const delta = d.to - d.from;
                  const sign = delta >= 0 ? "+" : "";
                  return (
                    <li key={`stat-${d.id}`}>
                      {STAT_LABELS[d.id] ?? d.id}: {d.from.toFixed(1)}→
                      {d.to.toFixed(1)} ({sign}
                      {delta.toFixed(1)})
                    </li>
                  );
                })}
              </ul>
            )}
            {b.skillDeltas.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5 text-xs tabular-nums">
                {b.skillDeltas.map((d) => {
                  const delta = d.to - d.from;
                  const sign = delta >= 0 ? "+" : "";
                  return (
                    <li key={`skill-${d.id}`}>
                      {skillLabel(d.id)}: {d.from.toFixed(1)}→{d.to.toFixed(1)}{" "}
                      ({sign}
                      {delta.toFixed(1)})
                    </li>
                  );
                })}
              </ul>
            )}
            {b.aptitudeDeltas.length > 0 && (
              <ul className="mt-1 flex flex-col gap-0.5 text-xs tabular-nums">
                {b.aptitudeDeltas.map((d) => {
                  const delta = d.to - d.from;
                  const sign = delta >= 0 ? "+" : "";
                  return (
                    <li key={`apt-${d.id}`}>
                      {aptitudeLabel(d.id)}: {d.from.toFixed(1)}→
                      {d.to.toFixed(1)} ({sign}
                      {delta.toFixed(1)})
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>
      <Link to="/entrenamiento" className={LINK}>
        Ir a entrenamiento
      </Link>
    </>
  );
}

const LINK =
  "touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold";

function OfferBody({ mail }: { mail: OfferMail }) {
  const gameDate = useManagerStore((s) => s.gameDate);
  const sponsorship = useManagerStore((s) => s.sponsorship);
  const answerOffer = useManagerStore((s) => s.answerOffer);
  const [error, setError] = useState<string | null>(null);
  const { offer } = mail;
  const renewal = offer.kind === "renovacion";
  const gymLevel = useManagerStore((s) => s.gymState.level);
  const gymCap =
    sponsorsConfig.gymLevelCaps[String(gymLevel)] ??
    sponsorsConfig.maxActiveContracts;
  const full =
    !renewal &&
    gymContracts(sponsorship, offer.gymId).length >= gymCap;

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
              El gym ya tiene {gymCap} contratos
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

function MafiaBody({ mail }: { mail: MafiaMail }) {
  const cash = useManagerStore((s) => s.gymState.cash);
  const roster = useRoster();
  const payMafia = useManagerStore((s) => s.payMafia);
  const fightMafia = useManagerStore((s) => s.fightMafia);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const [fighterId, setFighterId] = useState(roster[0]?.id ?? "");
  const pending = mail.status === "pendiente";
  const canPay = cash >= mail.payload.amountDue;

  function pay() {
    const res = payMafia();
    setError(res.ok ? null : res.reason);
  }

  function fight() {
    if (!fighterId) {
      setError("Elige un boxeador");
      return;
    }
    const res = fightMafia(fighterId);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    setError(null);
    setSummary(res.summary);
  }

  return (
    <>
      <p className="text-sm leading-relaxed whitespace-pre-line" data-testid="mail-body">
        {mail.payload.body}
      </p>
      {mail.status !== "gameover" && (
        <div
          className="rounded-md border border-amber-400/40 bg-amber-500/10 p-3"
          data-testid="mafia-terms"
        >
          <p className="font-display text-base">
            Cobro {mail.payload.phase === "cobro1" ? "1" : "2"}:{" "}
            {formatMoney(mail.payload.amountDue)}
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            Base {formatMoney(mail.payload.base)} · vence{" "}
            {formatGameDate(mail.payload.dueDate)} · esto es parte de la historia
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Caja actual: {formatMoney(cash)}
          </p>
        </div>
      )}
      {pending && (
        <>
          {error && (
            <p className="text-sm text-brand-light" role="alert">
              {error}
            </p>
          )}
          <Button onClick={pay} disabled={!canPay} data-testid="mafia-pay">
            Pagar {formatMoney(mail.payload.amountDue)}
          </Button>
          {!canPay && (
            <p className="text-xs text-[var(--color-muted)]">
              No alcanza la caja para pagar: pelea o junta plata antes del cobro.
            </p>
          )}
          <div className="flex flex-col gap-2" data-testid="mafia-fight-block">
            <label className="text-xs text-[var(--color-muted)]" htmlFor="mafia-fighter">
              Boxeador para la pelea especial (siempre pierdes)
            </label>
            <select
              id="mafia-fighter"
              className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3 text-sm"
              value={fighterId}
              onChange={(e) => setFighterId(e.target.value)}
              data-testid="mafia-fighter"
            >
              {roster.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <Button variant="secondary" onClick={fight} data-testid="mafia-fight">
              Pelear y perdonar la deuda
            </Button>
          </div>
        </>
      )}
      {mail.status === "pagada" && (
        <p className="rounded-md border border-green-400/40 bg-green-500/10 p-3 text-sm">
          Pagaste el cobro. La familia se retira… por ahora.
        </p>
      )}
      {(mail.status === "peleada" || summary) && (
        <p
          className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
          data-testid="mafia-fight-result"
        >
          {summary ?? "La pelea saldó la deuda con una lesión."}
        </p>
      )}
      {mail.status === "gameover" && (
        <p
          className="rounded-md border border-red-400/50 bg-red-500/15 p-3 text-sm"
          data-testid="mafia-gameover"
        >
          Fin de la partida.
        </p>
      )}
    </>
  );
}

function TutorialBody({ mail }: { mail: TutorialMail }) {
  const acceptTutorial = useManagerStore((s) => s.acceptTutorial);
  const skipTutorial = useManagerStore((s) => s.skipTutorial);
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const variant = mail.payload.variant ?? "intro";
  const pending = mail.status === "pendiente" && variant === "intro";
  const [mailTipOpen, setMailTipOpen] = useState(variant === "intro");
  const prizes = tutorialConfig.prizes;

  function accept() {
    const res = acceptTutorial(mail.id);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    navigate("/");
  }

  function skip() {
    const res = skipTutorial();
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    navigate("/");
  }

  return (
    <>
      <p className="text-sm leading-relaxed" data-testid="mail-body">
        {mail.payload.body}
      </p>
      {variant === "intro" && (
        <div
          className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
          data-testid="tutorial-terms"
        >
          <p className="font-display text-base">{mail.payload.tournamentLabel}</p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            2 peleas · premios fijos ${prizes.fight1} / ${prizes.fight2} (igual
            ganes o pierdas) · un correo-premio al final con bonus $
            {prizes.tournamentBonus}
          </p>
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            {tutorialConfig.copy.inboxExplain}
          </p>
          <aside
            className="mt-3 rounded-md border border-amber-400/30 bg-amber-500/10 p-2 text-xs"
            data-testid="tutorial-mail-step-tip"
          >
            {tutorialConfig.copy.mailStepTip}
          </aside>
          <Modal
            open={mailTipOpen}
            title="Correo del tutorial"
            onClose={() => setMailTipOpen(false)}
          >
            <p
              className="text-sm leading-relaxed"
              data-testid="tutorial-mail-popup"
            >
              {tutorialConfig.copy.mailStepTip}
            </p>
            <Button
              className="mt-4 w-full"
              onClick={() => setMailTipOpen(false)}
              data-testid="tutorial-mail-popup-ok"
            >
              Entendido
            </Button>
          </Modal>
        </div>
      )}
      {variant === "training_report" && mail.payload.training && (
        <div
          className="flex flex-col gap-3"
          data-testid="tutorial-training-report"
        >
          <div className="rounded-md border border-emerald-400/35 bg-emerald-500/10 p-3 text-sm">
            <p className="font-semibold text-emerald-100">
              {mail.payload.training.boxerName}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              Cambios de la sesión del tutorial
            </p>
            {mail.payload.training.statDeltas.length > 0 && (
              <div className="mt-3" data-testid="tutorial-train-stats">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-200/90">
                  Físico
                </p>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {mail.payload.training.statDeltas.map((d) => {
                    const delta = d.to - d.from;
                    const improved = delta > 0;
                    return (
                      <li
                        key={`stat-${d.id}`}
                        className={
                          improved
                            ? "rounded-md border border-emerald-400/45 bg-emerald-400/20 px-2 py-1.5 text-xs tabular-nums text-emerald-50"
                            : "rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs tabular-nums"
                        }
                        data-testid={`tutorial-train-stat-${d.id}`}
                        data-improved={improved ? "true" : "false"}
                      >
                        <span className="font-medium">
                          {STAT_LABELS[d.id] ?? d.id}
                        </span>
                        <span className="ml-2 text-[var(--color-muted)]">
                          {d.from.toFixed(0)}→{d.to.toFixed(0)}
                        </span>
                        <span
                          className={
                            improved
                              ? "ml-2 font-semibold text-emerald-300"
                              : "ml-2"
                          }
                        >
                          ({delta >= 0 ? "+" : ""}
                          {delta.toFixed(0)})
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
            {mail.payload.training.skillDeltas.length > 0 && (
              <div className="mt-3" data-testid="tutorial-train-skills">
                <p className="text-xs font-semibold uppercase tracking-wide text-sky-200/90">
                  Básicos
                </p>
                <ul className="mt-1.5 flex flex-col gap-1">
                  {mail.payload.training.skillDeltas.map((d) => {
                    const delta = d.to - d.from;
                    const improved = delta > 0;
                    return (
                      <li
                        key={`skill-${d.id}`}
                        className={
                          improved
                            ? "rounded-md border border-sky-400/45 bg-sky-400/20 px-2 py-1.5 text-xs tabular-nums text-sky-50"
                            : "rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-xs tabular-nums"
                        }
                        data-testid={`tutorial-train-skill-${d.id}`}
                        data-improved={improved ? "true" : "false"}
                      >
                        <span className="font-medium">{skillLabel(d.id)}</span>
                        <span className="ml-2 text-[var(--color-muted)]">
                          {d.from.toFixed(0)}→{d.to.toFixed(0)}
                        </span>
                        <span
                          className={
                            improved
                              ? "ml-2 font-semibold text-sky-300"
                              : "ml-2"
                          }
                        >
                          ({delta >= 0 ? "+" : ""}
                          {delta.toFixed(0)})
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
          {mail.payload.training.grantedCombos.length > 0 && (
            <div
              className="rounded-md border border-amber-400/35 bg-amber-500/10 p-3 text-sm"
              data-testid="tutorial-train-combos"
            >
              <p className="font-semibold text-amber-100">Combos nuevos</p>
              <p className="mt-1 text-xs">
                {mail.payload.training.grantedCombos
                  .map((id) => comboLabel(id))
                  .join(" · ")}
              </p>
            </div>
          )}
        </div>
      )}
      {variant === "fight_report" && mail.payload.report && (
        <div
          className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
          data-testid="tutorial-fight-report"
        >
          <p className="font-semibold">
            Golpes {mail.payload.report.punchesPlayer}–
            {mail.payload.report.punchesRival}
          </p>
          <p className="mt-1">
            KD {mail.payload.report.knockdownsPlayer}–
            {mail.payload.report.knockdownsRival}
          </p>
          <p className="mt-1 text-[var(--color-muted)]">
            {mail.payload.report.result}
          </p>
        </div>
      )}
      {variant === "prize" && mail.payload.rewards && (
        <div
          className="rounded-md border border-amber-400/30 bg-amber-500/10 p-3 text-sm"
          data-testid="tutorial-prize"
        >
          <p className="font-display text-base">
            {formatMoney(mail.payload.rewards.cash)} en total
          </p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Peleas ${mail.payload.rewards.fightPrizes} · bonus $
            {mail.payload.rewards.bonus}
          </p>
          <p className="mt-1 text-xs">{mail.payload.rewards.skillsNote}</p>
        </div>
      )}
      {pending ? (
        <>
          {error && (
            <p className="text-sm text-brand-light" role="alert">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button onClick={accept} data-testid="tutorial-accept">
              Continuar
            </Button>
            <Button
              variant="secondary"
              onClick={skip}
              data-testid="tutorial-decline"
            >
              Saltar tutorial
            </Button>
          </div>
        </>
      ) : (
        <p
          className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
          data-testid="tutorial-status"
        >
          {mail.status === "saltada"
            ? "Saltaste el tutorial."
            : variant === "intro"
              ? "Seguí en Inicio: charla con tu boxeador."
              : "Correo del tutorial."}
        </p>
      )}
    </>
  );
}

function StoryOfferBody({ mail }: { mail: StoryOfferMail }) {
  const answerStoryMail = useManagerStore((s) => s.answerStoryMail);
  const cash = useManagerStore((s) => s.gymState.cash);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<string | null>(null);
  const pending = mail.status === "pendiente";
  const price = mail.payload.price;
  const canAfford = price === 0 || cash >= price;

  function answer(accept: boolean) {
    const res = answerStoryMail(mail.id, accept);
    if (!res.ok) {
      setError(res.reason);
      return;
    }
    setError(null);
    if (res.boxer) setJoined(res.boxer.name);
  }

  return (
    <>
      <p className="text-sm leading-relaxed" data-testid="mail-body">
        {mail.payload.body}
      </p>
      <div
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="story-terms"
      >
        <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
          {mail.payload.tone}
        </p>
        {mail.payload.kind === "recruit" ? (
          <p className="mt-1 text-sm">
            Fichaje gratis · un atributo excelente
            {mail.payload.excellentPrimary !== "any"
              ? ` (${mail.payload.excellentPrimary})`
              : ""}
          </p>
        ) : (
          <p className="mt-1 text-sm">
            Beneficio {mail.payload.durationDays} días ·{" "}
            {price > 0 ? formatMoney(price) : "gratis"}
          </p>
        )}
      </div>
      {pending ? (
        <>
          {error && (
            <p className="text-sm text-brand-light" role="alert">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => answer(true)}
              disabled={!canAfford}
              data-testid="story-accept"
            >
              {price > 0 ? `Pagar ${formatMoney(price)}` : "Aceptar"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => answer(false)}
              data-testid="story-decline"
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
          data-testid="story-status"
        >
          {mail.status === "aceptada"
            ? joined
              ? `${joined} entró al gym.`
              : "Aceptaste el evento."
            : "Rechazaste el evento."}
        </p>
      )}
    </>
  );
}

function MarketingBody({ mail }: { mail: MarketingMail }) {
  const answerMarketingOffer = useManagerStore((s) => s.answerMarketingOffer);
  const [error, setError] = useState<string | null>(null);
  const { offer } = mail;
  const target =
    offer.target.kind === "gym" ? "el gym" : offer.target.boxerName;

  function answer(accept: boolean) {
    const res = answerMarketingOffer(mail.id, accept);
    setError(res.ok ? null : res.reason);
  }

  return (
    <>
      <p className="text-sm leading-relaxed" data-testid="mail-body">
        {offer.body}
      </p>
      <div className="rounded-md border border-white/10 bg-white/5 p-3">
        <p className="font-display text-base">{offer.label}</p>
        <p className="text-xs text-[var(--color-muted)]">
          +{offer.famePerWeek} fama/semana para {target} ·{" "}
          {formatMoney(offer.weeklyCost)}/semana · firma{" "}
          {formatMoney(offer.hireCost)} · {offer.durationWeeks} semanas
        </p>
      </div>
      {mail.status === "pendiente" ? (
        <>
          {error && (
            <p className="text-sm text-brand-light" role="alert">
              {error}
            </p>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button
              onClick={() => answer(true)}
              data-testid="marketing-accept"
            >
              Renovar
            </Button>
            <Button
              variant="secondary"
              onClick={() => answer(false)}
              data-testid="marketing-decline"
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
          data-testid="marketing-status"
        >
          {mail.status === "aceptada"
            ? "Aceptaste la renovación de marketing."
            : "Rechazaste la renovación; el contrato termina en su fecha."}
        </p>
      )}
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

          {mail.kind === "marketing" && <MarketingBody mail={mail} />}

          {mail.kind === "mafia" && <MafiaBody mail={mail} />}

          {mail.kind === "historia" && <StoryOfferBody mail={mail} />}

          {mail.kind === "tutorial" && <TutorialBody mail={mail} />}

          {mail.kind === "ojeador" && <ProspectReport mail={mail} />}

          {mail.kind === "pelea" && <FightReportBody mail={mail} />}

          {mail.kind === "entreno" && <TrainReportBody mail={mail} />}

          {mail.kind === "informe" && (
            <>
              <WeeklyReportCard report={mail.report} showWarnings={false} />
              <Link to="/finanzas" className={LINK}>
                Ver finanzas
              </Link>
            </>
          )}

          {mail.kind === "aviso" && (
            <>
              <p className="text-sm leading-relaxed" data-testid="mail-body">
                {gymAlertText(mail.alert)}
              </p>
              <Link to="/finanzas" className={LINK}>
                Ir a finanzas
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
