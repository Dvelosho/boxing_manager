import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  applyWeightGateToListing,
  listEventsForBoxer,
  type EventListing,
} from "@boxing-manager/sim-core/championships";
import {
  eventCardCopy,
  formatLabel,
  getEventConfig,
  isDailyEventConfig,
} from "@boxing-manager/sim-core/events";
import { fightRestBlock } from "@boxing-manager/sim-core/fightCooldown";
import {
  TUTORIAL_TOURNAMENT_CONFIG_ID,
  TUTORIAL_TOURNAMENT_ID,
  tutorialActive,
  tutorialConfig,
} from "@boxing-manager/sim-core/tutorial";
import { formatMoney } from "../../data/economyLabels";
import { weightClassLabel } from "../../data/bodyLabels";
import { pickCircuitRivalId } from "../../data/rivals";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useServerClock } from "../../hooks/useServerClock";
import {
  dailyCloudEnabled,
  fetchDailyBand,
  type CloudDailyBand,
} from "../../lib/dailyCloud";
import { serverClockEnforced } from "../../lib/serverClock";
import { dailyHubPath } from "../../data/eventFlow";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { TournamentBracketView } from "../event/TournamentBracketView";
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
  const desertTournament = useManagerStore((s) => s.desertTournament);
  const uid = useManagerStore((s) => s.uid);
  const gym = useManagerStore((s) => s.gym);
  const events = useManagerStore((s) => s.events);
  const tournaments = useManagerStore((s) => s.tournaments);
  const tutorial = useManagerStore((s) => s.tutorial);
  const acceptTutorial = useManagerStore((s) => s.acceptTutorial);
  const mailbox = useManagerStore((s) => s.mailbox);
  const serverClock = useServerClock();
  const cloudEnrollment = useManagerStore((s) => s.cloudDailyEnrollment);
  const [notice, setNotice] = useState<string | null>(null);
  const [cloudBand, setCloudBand] = useState<CloudDailyBand | null>(null);

  useEffect(() => {
    if (!dailyCloudEnabled() || !cloudEnrollment) {
      setCloudBand(null);
      return;
    }
    if (cloudEnrollment.boxerId !== boxerId) return;
    let cancelled = false;
    void fetchDailyBand(cloudEnrollment.dayKey, cloudEnrollment.bandKey).then(
      (band) => {
        if (!cancelled) setCloudBand(band);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [cloudEnrollment, boxerId, notice]);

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

  const inTutorial =
    tutorialActive(tutorial) && tutorial.phase !== "done";

  const listings = useMemo(() => {
    if (!boxer) return [] as EventListing[];
    if (inTutorial) {
      return [
        {
          id: TUTORIAL_TOURNAMENT_CONFIG_ID,
          kind: "tournament",
          label: tutorialConfig.tournamentLabel,
          description:
            "Torneo aislado del tutorial. Una inscripción abre las 3 peleas; no usa el reloj ni el lobby de la carrera.",
          eventType: "friendly",
          rounds: tutorialConfig.rounds,
          eligible: true,
          locked: false,
          lockReason: null,
          specialEventId: TUTORIAL_TOURNAMENT_CONFIG_ID,
          fixedPrize: tutorialConfig.prizes.fight1,
          loserPrize: tutorialConfig.prizes.fight3,
        } satisfies EventListing,
      ];
    }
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
      tournaments,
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
      const withRest =
        rest && !gated.locked
          ? { ...gated, locked: true, lockReason: rest }
          : gated;
      const config = getEventConfig(
        withRest.tournament?.configId ?? withRest.specialEventId ?? "",
      );
      if (
        !config ||
        !isDailyEventConfig(config) ||
        withRest.locked ||
        !serverClockEnforced()
      ) {
        return withRest;
      }
      if (!serverClock.gatesReady) {
        return {
          ...withRest,
          locked: true,
          lockReason:
            "Esperando hora del servidor para abrir la inscripción…",
        };
      }
      // After 20:00 Chile the listing stays open for tomorrow's velada.
      // UI copy (closeHint) explains the rollover; do not hard-lock.
      return withRest;
    });
  }, [boxer, field, gameDate, tournaments, serverClock.gatesReady, inTutorial]);

  if (!boxer) {
    return (
      <p className="text-sm text-[var(--color-muted)]">
        Elige un boxeador de la plantilla.
      </p>
    );
  }

  function enrolledInstance(listing: EventListing) {
    const configId = listing.tournament?.configId ?? listing.specialEventId;
    if (!configId) return null;
    return (
      tournaments.find(
        (t) =>
          t.configId === configId &&
          (t.status === "open" || t.status === "in_progress") &&
          t.entrants.some(
            (e) =>
              e.boxerId === boxerId &&
              (e.status === "registered" || e.status === "active"),
          ),
      ) ?? null
    );
  }

  async function enroll(listing: EventListing) {
    setNotice(null);
    if (listing.id === TUTORIAL_TOURNAMENT_CONFIG_ID) {
      const mail = mailbox.items.find(
        (m) => m.kind === "tutorial" && m.status === "pendiente",
      );
      if (!mail) {
        setNotice("No hay inscripción pendiente del tutorial");
        return;
      }
      const res = acceptTutorial(mail.id);
      if (!res.ok) {
        setNotice(res.reason);
        return;
      }
      const fightId = res.fightIds[0];
      if (fightId) navigate(`/evento/${fightId}`);
      return;
    }
    if (listing.locked || !listing.eligible) {
      setNotice(listing.lockReason ?? "No cumples los requisitos");
      return;
    }

    // Circuit / ranking set: deterministic pick; no repeats inside the same open listing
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

    const res = await enrollInListing({
      listing,
      boxerId,
      rivalId,
    });
    if (!res.ok) {
      setNotice(res.reason);
      return;
    }
    setNotice(res.notice);
    if (res.event) {
      navigate(`/evento/${res.event.id}`);
      return;
    }
    if (res.tournamentId) {
      navigate(
        res.tournamentId.startsWith("daily-")
          ? (() => {
              const rest = res.tournamentId.slice("daily-".length);
              return dailyHubPath(rest.slice(0, 10), rest.slice(11));
            })()
          : `/torneo/${res.tournamentId}`,
      );
    }
  }

  function desert(listing: EventListing) {
    const inst = enrolledInstance(listing);
    if (!inst) return;
    const res = desertTournament(inst.id, boxerId);
    setNotice(res.ok ? res.notice : res.reason);
  }

  return (
    <section className="flex flex-col gap-3" data-testid="events-tab">
      <header>
        <h2 className="font-display text-lg">Eventos y campeonatos</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Lista filtrada por aptitud de {boxer.name} (
          {weightClassLabel(boxer.weightClass)}). Los torneos con inscripción
          fijan las peleas al llenarse el cupo o llegar la fecha límite. Verano
          y fin de año siempre aparecen, aunque estén bloqueados.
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

      <ul className="flex flex-col gap-3">
        {listings.map((l) => {
          const config = getEventConfig(l.tournament?.configId ?? l.id);
          const copy = config ? eventCardCopy(config) : null;
          const enrolled = enrolledInstance(l);
          const cupo =
            l.tournament != null
              ? `${l.tournament.entrants}/${l.tournament.maxEntrants}`
              : null;
          return (
            <li
              key={l.id}
              className={`rounded-md border p-3 ${
                l.locked
                  ? "border-white/10 bg-black/20 opacity-80"
                  : "border-brand/30 bg-brand/10"
              }`}
              data-testid={`event-listing-${l.id}`}
              data-locked={l.locked ? "true" : "false"}
              data-format={l.tournament?.format ?? l.kind}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-base">{l.label}</p>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">
                    {config?.description ?? l.description}
                  </p>
                  {copy && (
                    <ul
                      className="mt-2 space-y-0.5 text-xs text-[var(--color-muted)]"
                      data-testid={`event-details-${l.id}`}
                    >
                      <li>{copy.formatLine}</li>
                      <li>
                        {copy.cupoLine}
                        {cupo ? ` · inscritos ${cupo}` : ""}
                      </li>
                      <li>{copy.closeHint}</li>
                      <li>{copy.roundsLine}</li>
                      <li>{copy.fightDaysLine}</li>
                      <li>{copy.fatigueLine}</li>
                      <li>{copy.desertionLine}</li>
                      <li>{copy.feeLine}</li>
                      <li>{copy.prizesLine}</li>
                      {enrolled?.registrationDeadline && enrolled.status === "open" && (
                        <li>
                          Tu inscripción vence el {enrolled.registrationDeadline}
                        </li>
                      )}
                      {enrolled?.status === "in_progress" && (
                        <li>Inscripción cerrada — peleas en el calendario</li>
                      )}
                      {isDailyEventConfig(config) && enrolled?.valorBandMin != null && (
                        <li>
                          Bracket Valor {enrolled.valorBandMin}–
                          {(enrolled.valorBandMax ?? enrolled.valorBandMin + 10) - 1}
                        </li>
                      )}
                    </ul>
                  )}
                  {!copy && l.fixedPrize !== undefined && (
                    <p className="mt-1 text-xs">
                      Premio {formatMoney(l.fixedPrize)}
                      {l.loserPrize !== undefined
                        ? ` · perdedor ${formatMoney(l.loserPrize)}`
                        : ""}
                    </p>
                  )}
                  {l.kind === "ranking" && (
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      Formato: pelea semanal de ranking (sin bracket).
                    </p>
                  )}
                  {l.tournament && (
                    <p className="mt-1 text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
                      {formatLabel(l.tournament.format)}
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
                  {enrolled &&
                    (enrolled.status === "in_progress" ||
                      enrolled.status === "done") &&
                    enrolled.matches.length > 0 &&
                    config?.format === "single_elimination" && (
                      <div className="mt-3">
                        <TournamentBracketView
                          tournament={enrolled}
                          title={l.label}
                          fighters={new Map(
                            [...roster, ...rivals].map((b) => [
                              b.id,
                              {
                                id: b.id,
                                name: b.name,
                                face: b.face,
                                faceId: b.faceId,
                                isNpc: b.isRival,
                              },
                            ]),
                          )}
                          testId={`bracket-${l.id}`}
                        />
                      </div>
                    )}
                  {isDailyEventConfig(config) &&
                    cloudBand?.tournament &&
                    cloudEnrollment?.boxerId === boxerId &&
                    (cloudBand.status === "closed" ||
                      cloudBand.status === "settled") &&
                    cloudBand.tournament.matches.length > 0 && (
                      <div className="mt-3" data-testid="cloud-daily-bracket">
                        <p className="mb-1 text-xs text-[var(--color-muted)]">
                          Bracket multijugador · {cloudBand.dayKey} · Valor{" "}
                          {cloudBand.valorBandMin}–{cloudBand.valorBandMax - 1} ·
                          estado {cloudBand.status}
                        </p>
                        <TournamentBracketView
                          tournament={cloudBand.tournament}
                          title={l.label}
                          fighters={
                            new Map([
                              ...roster.map((b) => [
                                b.id,
                                {
                                  id: b.id,
                                  name: b.name,
                                  face: b.face,
                                  faceId: b.faceId,
                                  isNpc: false as boolean,
                                },
                              ]),
                              ...cloudBand.npcFill.map((n) => [
                                n.boxerId,
                                {
                                  id: n.boxerId,
                                  name: n.name,
                                  isNpc: true as boolean,
                                },
                              ]),
                            ] as [string, { id: string; name: string; isNpc?: boolean; face?: (typeof roster)[0]["face"]; faceId?: string | null }][])
                          }
                          testId={`cloud-bracket-${l.id}`}
                        />
                        {cloudBand.status === "settled" &&
                          cloudBand.matches
                            .filter(
                              (m) =>
                                m.status === "done" &&
                                (m.boxerAId === boxerId ||
                                  m.boxerBId === boxerId),
                            )
                            .map((m) => (
                              <Link
                                key={m.id}
                                to={`/velada/${cloudBand.dayKey}/${cloudBand.bandKey}/pelea/${m.id}`}
                                className="mt-2 inline-block text-xs text-brand-light underline"
                                data-testid={`cloud-replay-${m.id}`}
                              >
                                Ver pelea (replay)
                              </Link>
                            ))}
                      </div>
                    )}
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  {enrolled ||
                  (isDailyEventConfig(config) &&
                    cloudEnrollment?.boxerId === boxerId) ? (
                    enrolled ? (
                    <>
                    <Link
                      to={
                        l.id === TUTORIAL_TOURNAMENT_CONFIG_ID
                          ? `/torneo/${TUTORIAL_TOURNAMENT_ID}`
                          : "/eventos/mios"
                      }
                      className="text-center text-xs text-brand-light underline"
                      data-testid={`event-open-${l.id}`}
                    >
                      Ver evento
                    </Link>
                    {l.id !== TUTORIAL_TOURNAMENT_CONFIG_ID && (
                    <Button
                      variant="secondary"
                      className="text-xs"
                      onClick={() => desert(l)}
                      data-testid={`event-desert-${l.id}`}
                    >
                      Desertar
                    </Button>
                    )}
                    </>
                    ) : (
                      <Link
                        to={
                          cloudEnrollment
                            ? dailyHubPath(
                                cloudEnrollment.dayKey,
                                cloudEnrollment.bandKey,
                              )
                            : "/eventos/mios"
                        }
                        className="text-center text-xs text-brand-light underline"
                        data-testid={`event-cloud-enrolled-${l.id}`}
                      >
                        Ver velada
                      </Link>
                    )
                  ) : (
                    <Button
                      variant={l.locked ? "secondary" : "primary"}
                      className="text-xs"
                      disabled={l.locked}
                      onClick={() => void enroll(l)}
                      data-testid={`event-enroll-${l.id}`}
                    >
                      {l.locked ? "Bloqueado" : "Inscribir"}
                    </Button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
