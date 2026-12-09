import { useState } from "react";
import { Link } from "react-router-dom";
import { openOffers, type OfferMail } from "@boxing-manager/sim-core/mail";
import {
  canManualSponsorSearch,
  daysToAnswer,
  gymContracts,
  gymHistory,
  isTierUnlocked,
  maxGymSponsorContracts,
  renewalOpensOn,
  sponsorsConfig,
  type SponsorContract,
} from "@boxing-manager/sim-core/sponsors";
import {
  daysLeftText,
  formatMoney,
  HISTORY_LABELS,
  tierLabel,
} from "../../data/economyLabels";
import { mailPath } from "../../data/mailLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { EconomyStrip } from "../economy/EconomyStrip";
import { SponsorTerms } from "./SponsorTerms";

function ContractCard({
  contract,
  gameDate,
  renewal,
  onRenew,
  onCancel,
}: {
  contract: SponsorContract;
  gameDate: string;
  renewal: OfferMail | undefined;
  onRenew: () => void;
  onCancel: () => void;
}) {
  const left = daysToAnswer(contract.expiresOn, gameDate);
  const opens = renewalOpensOn(contract);
  const gymPen = sponsorsConfig.cancellation.gymFamePenalty;
  const boxPen = sponsorsConfig.cancellation.boxerFamePenalty;
  return (
    <li
      className="rounded-md border border-brand/40 bg-brand/10 p-3"
      data-testid={`contract-${contract.brandId}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-base">
            {contract.brandName}
          </p>
          <p className="text-xs text-[var(--color-muted)]">
            Por {contract.boxerName} · marca {tierLabel(contract.tier)}
          </p>
          <p
            className="text-xs text-[var(--color-muted)]"
            data-testid="contract-ends"
          >
            Hasta el {formatGameDate(contract.expiresOn)} (
            {daysLeftText(left).toLowerCase()})
            {contract.renewals > 0
              ? ` · renovado ${contract.renewals} ${contract.renewals === 1 ? "vez" : "veces"}`
              : ""}
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="font-display text-lg">
            {formatMoney(contract.payPerFight)}
          </span>
          <span className="block text-[10px] uppercase text-[var(--color-muted)]">
            por pelea
          </span>
        </p>
      </div>
      <SponsorTerms terms={contract} />
      <p className="mt-2 text-xs text-[var(--color-muted)]">
        Cobrado {formatMoney(contract.totalEarned)} · {contract.fightsPaid}{" "}
        {contract.fightsPaid === 1 ? "pago" : "pagos"}
        {contract.fightsUnpaid > 0
          ? ` · ${contract.fightsUnpaid} sin cobrar`
          : ""}
      </p>
      <div className="mt-2 flex flex-col gap-2">
        <Button
          variant={renewal ? "primary" : "secondary"}
          className="w-full"
          disabled={!renewal}
          onClick={onRenew}
          data-testid={`renew-${contract.brandId}`}
        >
          Renovar {contract.durationDays} días
        </Button>
        <Button
          variant="ghost"
          className="w-full text-red-300"
          onClick={onCancel}
          data-testid={`cancel-${contract.brandId}`}
        >
          Cancelar contrato
        </Button>
      </div>
      <p
        className="mt-1 text-xs text-[var(--color-muted)]"
        data-testid={`renew-info-${contract.brandId}`}
      >
        {renewal
          ? `${daysLeftText(daysToAnswer(renewal.offer.expiresOn, gameDate))} para renovar; si no, el contrato termina.`
          : contract.renewalStatus === "rechazada"
            ? "Rechazaste la renovación: termina en su fecha."
            : `La renovación se abre el ${formatGameDate(opens)} y llega al correo.`}
      </p>
      <p className="mt-1 text-[10px] text-[var(--color-muted)]">
        Cancelar: −{gymPen} fama gym / −{boxPen} fama boxeador y pierdes los
        beneficios de inmediato.
      </p>
    </li>
  );
}

export function SponsorsPage({ embedded = false }: { embedded?: boolean }) {
  const gym = useManagerStore((s) => s.gym);
  const gameDate = useManagerStore((s) => s.gameDate);
  const sponsorship = useManagerStore((s) => s.sponsorship);
  const mailbox = useManagerStore((s) => s.mailbox);
  const gymId = useManagerStore((s) => s.gymId());
  const roster = useRoster();
  const cash = useManagerStore((s) => s.gymState.cash);
  const gymPopularity = useManagerStore((s) => s.gymState.popularity);
  const renewContract = useManagerStore((s) => s.renewContract);
  const cancelSponsor = useManagerStore((s) => s.cancelSponsor);
  const searchSponsors = useManagerStore((s) => s.searchSponsors);
  const gymLevel = useManagerStore((s) => s.gymState.level);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null,
  );

  const contracts = gymContracts(sponsorship, gymId);
  const history = gymHistory(sponsorship, gymId);
  const pending = openOffers(mailbox, gymId);
  const newOffers = pending.filter((m) => m.offer.kind === "nueva");
  const gymCap = maxGymSponsorContracts(gymLevel);
  const canSearch = canManualSponsorSearch(sponsorship, gameDate);
  const bestPopularity = Math.max(
    gymPopularity,
    ...roster.map((b) => b.popularity),
  );
  const nextTier = sponsorsConfig.tiers.find(
    (t) => !isTierUnlocked(t.id, bestPopularity),
  );

  return (
    <section
      className={`flex flex-col gap-4 ${embedded ? "pb-2" : "pb-8"}`}
      data-testid="sponsors-page"
    >
      <header>
        {!embedded && (
          <h1 className="font-display text-2xl">Patrocinadores del gym</h1>
        )}
        <p
          className={`text-sm text-[var(--color-muted)] ${embedded ? "" : "mt-1"}`}
        >
          Los contratos son de {gym ? gym.name : "tu gym"} y pagan a la caja del
          manager. Cada marca llega atraída por un boxeador y mide sus
          condiciones con las peleas de ese boxeador. Las ofertas llegan al{" "}
          <Link to="/correo" className="text-brand-light underline">
            Correo
          </Link>{" "}
          y tienen {sponsorsConfig.offers.expiryDays} días de juego para
          responder.
        </p>
      </header>

      <EconomyStrip
        cash={cash}
        popularity={gymPopularity}
        popularityLabel="Popularidad del gym"
        testId="sponsors-economy"
      />

      {message && (
        <p
          className={`text-sm ${message.ok ? "text-green-400" : "text-brand-light"}`}
          role="alert"
        >
          {message.text}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg">
            Contratos activos ({contracts.length}/{gymCap})
          </h2>
          <Button
            variant="secondary"
            className="shrink-0 text-xs"
            disabled={!canSearch}
            onClick={() => {
              const res = searchSponsors();
              setMessage(
                res.ok
                  ? { ok: true, text: res.text }
                  : { ok: false, text: res.reason },
              );
            }}
            data-testid="sponsor-search"
          >
            Buscar (gratis)
          </Button>
        </div>
        <p className="text-xs text-[var(--color-muted)]" data-testid="sponsor-search-hint">
          {canSearch
            ? "Búsqueda manual gratis 1×/semana (reset miércoles). También llega 1 oferta pasiva por semana y otra al terminar una pelea."
            : "La búsqueda gratis se reinicia el miércoles."}
        </p>
        {contracts.length === 0 ? (
          <p
            className="text-sm text-[var(--color-muted)]"
            data-testid="no-contracts"
          >
            El gym no tiene contratos. Acepta una oferta desde el correo para
            cobrar en cada pelea.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="contracts">
            {contracts.map((c) => (
              <ContractCard
                key={c.id}
                contract={c}
                gameDate={gameDate}
                renewal={pending.find((m) => m.offer.contractId === c.id)}
                onRenew={() => {
                  const res = renewContract(c.id);
                  setMessage(
                    res.ok
                      ? { ok: true, text: `Renovaste con ${c.brandName}.` }
                      : { ok: false, text: res.reason },
                  );
                }}
                onCancel={() => {
                  if (
                    !confirm(
                      `¿Cancelar el contrato con ${c.brandName}? Pierdes beneficios y fama (más el gym que el boxeador).`,
                    )
                  )
                    return;
                  const res = cancelSponsor(c.id);
                  setMessage(
                    res.ok
                      ? { ok: true, text: res.text }
                      : { ok: false, text: res.reason },
                  );
                }}
              />
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-display text-lg">Ofertas por responder</h2>
        {newOffers.length === 0 ? (
          <p
            className="text-sm text-[var(--color-muted)]"
            data-testid="no-offers"
          >
            No hay ofertas abiertas. Llegan al correo cada semana y tras peleas;
            también puedes buscar el miércoles.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="offers">
            {newOffers.map((m) => (
              <li key={m.id} data-testid={`pending-offer-${m.offer.brandId}`}>
                <Link
                  to={mailPath(m.id)}
                  className="flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/5 p-3"
                >
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {m.offer.brandName}
                    </span>
                    <span className="block text-xs text-[var(--color-muted)]">
                      Por {m.offer.boxerName} ·{" "}
                      {formatMoney(m.offer.payPerFight)} por pelea
                    </span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold text-amber-300">
                    {daysLeftText(daysToAnswer(m.offer.expiresOn, gameDate))}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {nextTier && (
          <p
            className="text-xs text-[var(--color-muted)]"
            data-testid="next-tier"
          >
            Marcas {nextTier.label}: se desbloquean con popularidad{" "}
            {nextTier.minPopularity} (de un boxeador o del gym).
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-display text-lg">Historial</h2>
        {history.length === 0 ? (
          <p
            className="text-sm text-[var(--color-muted)]"
            data-testid="no-history"
          >
            Aquí quedan archivadas las ofertas rechazadas o vencidas que leíste
            y los contratos terminados.
          </p>
        ) : (
          <ul
            className="flex flex-col divide-y divide-white/10"
            data-testid="sponsor-history"
          >
            {history.map((h) => (
              <li
                key={h.id}
                className="flex items-baseline justify-between gap-3 py-2 text-sm"
                data-testid={`history-${h.brandId}`}
              >
                <span className="min-w-0">
                  <span className="block truncate">{h.brandName}</span>
                  <span className="block text-xs text-[var(--color-muted)]">
                    Por {h.boxerName}
                    {h.totalEarned > 0
                      ? ` · cobrado ${formatMoney(h.totalEarned)}`
                      : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right text-xs text-[var(--color-muted)]">
                  {HISTORY_LABELS[h.outcome]}
                  <span className="block">{formatGameDate(h.date)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
