import { useState } from "react";
import { Link } from "react-router-dom";
import { boxerSlots } from "@boxing-manager/sim-core/gym";
import { holidayOn } from "@boxing-manager/sim-core/holidays";
import {
  GYM_SEARCH_COOLDOWN_DAYS,
  gymSearchOdds,
  gymSearchStatus,
} from "@boxing-manager/sim-core/scouting";
import { daysText, holidayText, qualitySpanText } from "../../data/scoutLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { mailPath } from "../../data/mailLabels";
import { useRosterSize } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { ProspectReport } from "../scout/ProspectReport";

/** Free search among the people who train at the gym, with a cooldown in game days. */
export function GymSearchCard() {
  const gameDate = useManagerStore((s) => s.gameDate);
  const scouting = useManagerStore((s) => s.scouting);
  const gymLevel = useManagerStore((s) => s.gymState.level);
  const slots = useManagerStore((s) => boxerSlots(s.gymState));
  const mailbox = useManagerStore((s) => s.mailbox);
  const gymId = useManagerStore((s) => s.gymId());
  const searchGymBoxer = useManagerStore((s) => s.searchGymBoxer);
  const rosterSize = useRosterSize();
  const [error, setError] = useState<string | null>(null);
  const [mailId, setMailId] = useState<string | null>(null);

  const status = gymSearchStatus(scouting, gameDate);
  const holiday = holidayOn(gameDate);
  const odds = gymSearchOdds(gymLevel, gameDate);
  const full = rosterSize >= slots;
  const found = mailId
    ? mailbox.items.find((m) => m.id === mailId && m.kind === "ojeador")
    : mailbox.items
        .filter(
          (m) => m.kind === "ojeador" && m.gymId === gymId && m.report.source === "gym" && m.status === "abierto",
        )
        .sort((a, b) => b.date.localeCompare(a.date))[0];

  function search() {
    const res = searchGymBoxer();
    if (res.ok) {
      setMailId(res.mailId);
      setError(null);
    } else {
      setError(res.reason);
    }
  }

  return (
    <section
      className="flex flex-col gap-3 rounded-md border border-white/10 bg-white/5 p-3"
      data-testid="gym-search"
    >
      <div>
        <h2 className="font-display text-lg">Buscar boxeador en tu gym</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Gratis, una vez cada {daysText(GYM_SEARCH_COOLDOWN_DAYS)} de juego. Puede salir un
          boxeador joven (stats bajas, mucho potencial) o uno mayor (stats altas, poco potencial
          y posible declive).
        </p>
      </div>

      <p
        className={`rounded-md border p-2 text-xs ${
          holiday ? "border-amber-300/50 bg-amber-300/10 text-amber-100" : "border-white/10 bg-black/20"
        }`}
        data-testid="gym-search-holiday"
        data-holiday={holiday ? holiday.id : ""}
      >
        {holidayText(gameDate)}
        {holiday && " Hoy la búsqueda trae un boxeador de nivel bueno a excelente."}
      </p>

      <p className="text-xs" data-testid="gym-search-quality">
        {holiday ? "Calidad festiva" : `Gym nivel ${gymLevel}`}: prospectos{" "}
        <span className="font-semibold">{qualitySpanText(odds)}</span>
        {!holiday && ". Sube el nivel del gym para encontrar mejores boxeadores."}
      </p>

      {full && (
        <p className="text-xs text-brand-light" data-testid="gym-search-full">
          Tu plantilla está llena ({rosterSize}/{slots}): puedes buscar igual, pero para fichar
          necesitas un cupo libre.
        </p>
      )}

      <Button
        className="w-full"
        disabled={!status.ready}
        onClick={search}
        data-testid="gym-search-button"
      >
        {status.ready
          ? "Buscar boxeador en tu gym"
          : `Disponible en ${daysText(status.daysLeft)} (${formatGameDate(status.nextOn)})`}
      </Button>

      {error && (
        <p className="text-sm text-brand-light" role="alert">
          {error}
        </p>
      )}

      {found && found.kind === "ojeador" && (
        <div className="flex flex-col gap-3 border-t border-white/10 pt-3" data-testid="gym-search-result">
          <ProspectReport mail={found} compact />
          <Link to={mailPath(found.id)} className="text-xs text-brand-light underline">
            Ver informe en el Correo
          </Link>
        </div>
      )}
    </section>
  );
}
