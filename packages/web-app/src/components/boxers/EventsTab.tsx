import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  applyWeightGateToListing,
  listEventsForBoxer,
  type EventListing,
} from "@boxing-manager/sim-core/championships";
import { fightRestBlock } from "@boxing-manager/sim-core/fightCooldown";
import { formatMoney } from "../../data/economyLabels";
import { weightClassLabel } from "../../data/bodyLabels";
import { pickCircuitRivalId } from "../../data/rivals";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { FightRestNote } from "./FightRestNote";

type Props = {
  boxerId: string;
};

export function EventsTab({ boxerId }: Props) {
  const navigate = useNavigate();
  const roster = useRoster();
  const rivals = useRivals();
  const gameDate = useManagerStore((s) => s.gameDate);
  const enrollInListing = useManagerStore((s) => s.enrollInListing);
  const uid = useManagerStore((s) => s.uid);
  const gym = useManagerStore((s) => s.gym);
  const events = useManagerStore((s) => s.events);
  const [notice, setNotice] = useState<string | null>(null);

  const boxer = roster.find((b) => b.id === boxerId);
  const field = useMemo(
    () =>
      [...roster, ...rivals].map((b) => ({
        id: b.id,
        name: b.name,
        popularity: b.popularity,
        weightClass: b.weightClass,
        wins: b.wins,
        losses: b.losses,
        draws: b.draws,
      })),
    [roster, rivals],
  );

  const listings = useMemo(() => {
    if (!boxer) return [] as EventListing[];
    const raw = listEventsForBoxer(
      {
        id: boxer.id,
        name: boxer.name,
        popularity: boxer.popularity,
        weightClass: boxer.weightClass,
        wins: boxer.wins,
        losses: boxer.losses,
        draws: boxer.draws,
      },
      field,
    );
    const body = {
      heightCm: boxer.heightCm,
      weightKg: boxer.weightKg,
      age: boxer.age,
      weightClass: boxer.weightClass,
      weightDate: boxer.weightDate,
      nutrition: boxer.nutrition,
    };
    const rest = fightRestBlock(boxer, gameDate);
    return raw.map((l) => {
      const gated = applyWeightGateToListing(l, body, gameDate);
      return rest && !gated.locked ? { ...gated, locked: true, lockReason: rest } : gated;
    });
  }, [boxer, field, gameDate]);

  if (!boxer) {
    return (
      <p className="text-sm text-[var(--color-muted)]">
        Elige un boxeador de la plantilla.
      </p>
    );
  }

  function enroll(listing: EventListing) {
    setNotice(null);
    if (listing.locked || !listing.eligible) {
      setNotice(listing.lockReason ?? "No cumples los requisitos");
      return;
    }

    // Circuit set: deterministic pick; no repeats inside the same open listing
    // window for this boxer (repeats across different events are fine).
    const openRivalIds = events
      .filter(
        (e) =>
          e.boxerId === boxerId &&
          (e.status === "scheduled" || e.status === "prep" || e.status === "fight"),
      )
      .map((e) => e.rivalId);
    const gymKey = `${uid ?? ""}:${gym?.id ?? "gym"}`;
    const rivalId = pickCircuitRivalId({
      key: `${gymKey}:event:${listing.id}:${boxerId}:${gameDate}`,
      salt: openRivalIds.length,
      excludeIds: openRivalIds,
    });
    if (!rivals.some((r) => r.id === rivalId)) {
      setNotice("No hay rival disponible. Recarga la partida e inténtalo de nuevo.");
      return;
    }

    const res = enrollInListing({
      listing,
      boxerId,
      rivalId,
    });
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    setNotice(res.notice);
    navigate(`/evento/${res.event.id}/prep`);
  }

  return (
    <section className="flex flex-col gap-3" data-testid="events-tab">
      <header>
        <h2 className="font-display text-lg">Eventos y campeonatos</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Lista filtrada por aptitud de {boxer.name} (
          {weightClassLabel(boxer.weightClass)}). Verano y fin de año siempre
          aparecen, aunque estén bloqueados. Si no das el peso a tiempo, la
          inscripción se bloquea con el motivo.
        </p>
        <FightRestNote boxer={boxer} gameDate={gameDate} className="mt-2" />
      </header>

      {notice && (
        <p
          className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-sm"
          role="status"
          data-testid="events-notice"
        >
          {notice}
        </p>
      )}

      <ul className="flex flex-col gap-2">
        {listings.map((l) => (
          <li
            key={l.id}
            className={`rounded-md border p-3 ${
              l.locked
                ? "border-white/10 bg-black/20 opacity-80"
                : "border-brand/30 bg-brand/10"
            }`}
            data-testid={`event-listing-${l.id}`}
            data-locked={l.locked ? "true" : "false"}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-display text-base">{l.label}</p>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                  {l.description}
                </p>
                {l.fixedPrize !== undefined && (
                  <p className="mt-1 text-xs">
                    Premio {formatMoney(l.fixedPrize)}
                    {l.loserPrize !== undefined
                      ? ` · perdedor ${formatMoney(l.loserPrize)}`
                      : ""}
                  </p>
                )}
                {l.locked && l.lockReason && (
                  <p
                    className="mt-1 text-xs text-amber-300"
                    data-testid={`event-lock-${l.id}`}
                  >
                    Bloqueado: {l.lockReason}
                  </p>
                )}
              </div>
              <Button
                variant={l.locked ? "secondary" : "primary"}
                className="shrink-0 text-xs"
                disabled={l.locked}
                onClick={() => enroll(l)}
                data-testid={`event-enroll-${l.id}`}
              >
                {l.locked ? "Bloqueado" : "Inscribir"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
