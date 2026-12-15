import { useState } from "react";
import { Link } from "react-router-dom";
import { boxerSlots } from "@boxing-manager/sim-core/gym";
import type { ScoutMail } from "@boxing-manager/sim-core/mail";
import { potentialOf } from "@boxing-manager/sim-core/scouting";
import { daysBetween } from "@boxing-manager/sim-core/training";
import { bodyLine, complexionLabel, weightClassLabel } from "../../data/bodyLabels";
import {
  CREATE_GUARDS,
  CREATE_MOVES,
  styleDisplayLabel,
} from "../../data/boxerCreate";
import { daysLeftText } from "../../data/economyLabels";
import { potentialLabel, prospectAgeText } from "../../data/scoutLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useRosterSize } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { RangeBar } from "./RangeBar";

const moveLabel = (id: string) => CREATE_MOVES.find((m) => m.id === id)?.label ?? id;
const guardLabel = (id: string) => CREATE_GUARDS.find((g) => g.id === id)?.label ?? id;

function FullSheet({ mail }: { mail: ScoutMail }) {
  const { prospect: p, ranges } = mail.report;
  return (
    <div
      className="rounded-md border border-green-400/40 bg-green-500/10 p-3"
      data-testid="prospect-sheet"
    >
      <p className="font-display text-lg">
        {p.name} <span className="text-sm text-[var(--color-muted)]">«{p.nickname}»</span>
      </p>
      <p className="text-xs text-[var(--color-muted)]">
        {p.age} años · {weightClassLabel(p.weightClass)} ·{" "}
        {styleDisplayLabel(p.style)}
      </p>
      <p className="mt-1 text-xs">
        {bodyLine(p)} · {complexionLabel(p.complexion)}
      </p>
      <p className="mt-1 text-xs font-semibold" data-testid="prospect-potential">
        {potentialLabel(potentialOf(p))}
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <RangeBar label="Fuerza" range={ranges.fuerza} exact={p.fuerza} />
        <RangeBar label="Agilidad" range={ranges.agilidad} exact={p.agilidad} />
        <RangeBar label="Vitalidad" range={ranges.vitalidad} exact={p.vitalidad} />
      </div>
      <p className="mt-3 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted)]">Golpes</p>
      <ul className="mt-1 grid grid-cols-2 gap-x-3 text-sm">
        {Object.entries(p.skills).map(([move, level]) => (
          <li key={move} className="flex justify-between">
            <span>{moveLabel(move)}</span>
            <span className="tabular-nums">{Math.round(level)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-[var(--color-muted)]">
        Guardias: {p.learnedGuards.map(guardLabel).join(", ")}
      </p>
    </div>
  );
}

export function ProspectReport({ mail, compact = false }: { mail: ScoutMail; compact?: boolean }) {
  const gameDate = useManagerStore((s) => s.gameDate);
  const signProspect = useManagerStore((s) => s.signProspect);
  const dismissProspect = useManagerStore((s) => s.dismissProspect);
  const full = useManagerStore((s) => s.rosterFull());
  const slots = useManagerStore((s) => boxerSlots(s.gymState));
  const rosterSize = useRosterSize();
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(mail.status === "descartado");
  const { report } = mail;
  const open = mail.status === "abierto" && !dismissed;
  const fromGym = report.source === "gym";
  const older = potentialOf(report.prospect) === "bajo";
  const left = daysBetween(gameDate, report.expiresOn) + 1;

  function sign() {
    const res = signProspect(mail.id);
    setError(res.ok ? null : res.reason);
  }

  function dismiss() {
    const res = dismissProspect(mail.id);
    if (res.ok) {
      setDismissed(true);
      setError(null);
    } else {
      setError(res.reason);
    }
  }

  return (
    <>
      <blockquote
        className="rounded-md border-l-4 border-brand bg-white/5 p-3 text-sm italic leading-relaxed"
        data-testid="scout-description"
      >
        «{report.description}»
      </blockquote>

      {mail.status === "fichado" ? (
        <>
          <p className="text-sm" data-testid="prospect-signed">
            Lo fichaste: ya está en tu plantilla y esta es su ficha completa.
          </p>
          <FullSheet mail={mail} />
          {mail.boxerId && (
            <Link
              to={`/boxeadores/${mail.boxerId}/perfil`}
              className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
              data-testid="prospect-to-boxer"
            >
              Ver boxeador
            </Link>
          )}
        </>
      ) : dismissed || mail.status === "descartado" ? (
        <p
          className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
          data-testid="prospect-dismissed"
        >
          No contrataste a este prospecto. No cuenta como fichado
          {fromGym ? "." : " y la tarifa del ojeador no se reembolsa."}
        </p>
      ) : (
        <>
          <div className="rounded-md border border-white/10 bg-white/5 p-3" data-testid="prospect-ranges">
            <p className="text-xs text-[var(--color-muted)]">
              {fromGym ? (
                <>
                  Lo que viste en tu gym (rangos aproximados):{" "}
                  <span className="font-semibold text-white" data-testid="prospect-age-group">
                    {older ? "boxeador mayor" : "boxeador joven"} de {report.prospect.age} años
                  </span>
                  , categoría{" "}
                </>
              ) : (
                <>Lo que vio el ojeador (rangos aproximados): joven de {prospectAgeText()}, categoría </>
              )}
              <span className="font-semibold text-white" data-testid="prospect-class">
                {weightClassLabel(report.weightClass)}
              </span>
              .
            </p>
            <p className="mt-1 text-xs font-semibold" data-testid="prospect-potential">
              {potentialLabel(potentialOf(report.prospect))}
            </p>
            <div className="mt-3 flex flex-col gap-3">
              <RangeBar label="Fuerza" range={report.ranges.fuerza} testId="range-fuerza" />
              <RangeBar label="Agilidad" range={report.ranges.agilidad} testId="range-agilidad" />
              <RangeBar label="Vitalidad" range={report.ranges.vitalidad} testId="range-vitalidad" />
              <RangeBar label="Habilidad en golpes" range={report.ranges.habilidad} testId="range-habilidad" />
            </div>
            <p className="mt-3 text-xs text-[var(--color-muted)]" data-testid="prospect-hidden">
              Nombre, golpes, guardias, estilo y cuerpo exacto se revelan al fichar.
            </p>
          </div>

          {open ? (
            <>
              <p className="text-sm font-semibold text-amber-300" data-testid="prospect-deadline">
                {daysLeftText(left)} para fichar (hasta el {formatGameDate(report.expiresOn)})
              </p>
              <p className="text-xs text-[var(--color-muted)]" data-testid="prospect-slots">
                Cupos {rosterSize}/{slots}
                {full ? " · sin cupo libre" : ""}
              </p>
              {full && (
                <p className="text-xs text-brand-light" data-testid="prospect-full">
                  No quedan cupos:{" "}
                  <Link to="/tienda" className="underline">
                    compra un cupo en la tienda
                  </Link>{" "}
                  para fichar.
                </p>
              )}
              {error && (
                <p className="text-sm text-brand-light" role="alert">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={sign}
                  disabled={full}
                  title={full ? "Necesitas un cupo libre para fichar" : undefined}
                  data-testid="prospect-sign"
                >
                  {full ? "Fichar · sin cupo libre" : "Fichar"}
                </Button>
                <Button
                  variant="secondary"
                  onClick={dismiss}
                  data-testid="prospect-dismiss"
                >
                  No contratar
                </Button>
              </div>
            </>
          ) : (
            <p
              className="rounded-md border border-white/10 bg-white/5 p-3 text-sm"
              data-testid="prospect-lost"
            >
              {fromGym
                ? "Llegaste tarde: el boxeador se fue a entrenar a otro gym."
                : "Llegaste tarde: el prospecto firmó con otro gym."}
            </p>
          )}
        </>
      )}
      {!compact &&
        (fromGym ? (
          <Link
            to="/boxeadores"
            className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
            data-testid="mail-to-boxers"
          >
            Ir a Boxeadores
          </Link>
        ) : (
          <Link
            to="/ojeador"
            className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
            data-testid="mail-to-scout"
          >
            Ir al ojeador
          </Link>
        ))}
    </>
  );
}
