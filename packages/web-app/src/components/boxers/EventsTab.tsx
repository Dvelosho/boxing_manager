import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  championshipsConfig,
  listEventsForBoxer,
  novatosWindow,
  type EventListing,
} from "@boxing-manager/sim-core/championships";
import { formatMoney } from "../../data/economyLabels";
import { weightClassLabel } from "../../data/bodyLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

type Props = {
  boxerId: string;
};

export function EventsTab({ boxerId }: Props) {
  const navigate = useNavigate();
  const roster = useManagerStore((s) => s.roster());
  const rivals = useManagerStore((s) => s.rivals());
  const gameDate = useManagerStore((s) => s.gameDate);
  const createEvent = useManagerStore((s) => s.createEvent);
  const generateRivals = useManagerStore((s) => s.generateRivals);
  const rankingEntryBlock = useManagerStore((s) => s.rankingEntryBlock);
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

  const listings = useMemo(
    () => (boxer ? listEventsForBoxer({
      id: boxer.id,
      name: boxer.name,
      popularity: boxer.popularity,
      weightClass: boxer.weightClass,
      wins: boxer.wins,
      losses: boxer.losses,
      draws: boxer.draws,
    }, field) : []),
    [boxer, field],
  );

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
    if (listing.kind === "ranking") {
      const block = rankingEntryBlock(boxerId);
      if (block) {
        setNotice(block);
        return;
      }
    }

    let rivalId = rivals.find((r) => r.weightClass === boxer!.weightClass)?.id;
    if (!rivalId) {
      const batch = generateRivals({
        weightClass: boxer!.weightClass,
        // rivals.json difficulty id for novato NPCs
        difficulty: "facil",
      });
      rivalId = batch[0]?.id;
    }
    if (!rivalId) {
      setNotice("No hay rival disponible. Genera rivales e inténtalo de nuevo.");
      return;
    }

    const nov = championshipsConfig.novatos;
    const date =
      listing.kind === "novatos"
        ? novatosWindow(gameDate).startsOn
        : listing.kind === "ranking"
          ? (() => {
              // Weekly fight: next week; day after a fight stays free via calendar.
              const [y, m, d] = gameDate.split("-").map(Number);
              const next = new Date(Date.UTC(y!, m! - 1, d! + 7));
              return next.toISOString().slice(0, 10);
            })()
          : gameDate;

    try {
      const event = createEvent({
        date,
        eventType: listing.eventType,
        rounds: listing.rounds,
        boxerId,
        rivalId,
        ...(listing.specialEventId
          ? { specialEventId: listing.specialEventId }
          : {}),
      });
      if (listing.kind === "novatos") {
        setNotice(
          `Inscrito en ${listing.label}. Empieza el ${formatGameDate(novatosWindow(gameDate).startsOn)} (bracket de ${nov.bracketSize}; sin fatiga/lesión hasta el final).`,
        );
      } else {
        setNotice(`Inscrito en ${listing.label}.`);
      }
      navigate(`/evento/${event.id}/prep`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "No se pudo inscribir");
    }
  }

  return (
    <section className="flex flex-col gap-3" data-testid="events-tab">
      <header>
        <h2 className="font-display text-lg">Eventos y campeonatos</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Lista filtrada por aptitud de {boxer.name} (
          {weightClassLabel(boxer.weightClass)}). Verano y fin de año siempre
          aparecen, aunque estén bloqueados.
        </p>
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

      <p className="text-xs text-[var(--color-muted)]">
        También puedes armar una{" "}
        <Link to="/evento/nuevo" className="text-brand-light underline">
          pelea libre
        </Link>
        .
      </p>
    </section>
  );
}
