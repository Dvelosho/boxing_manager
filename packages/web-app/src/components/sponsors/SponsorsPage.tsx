import { useState } from "react";
import { Link } from "react-router-dom";
import { daysBetween } from "@boxing-manager/sim-core/training";
import {
  isTierUnlocked,
  sponsorsConfig,
  type SponsorContract,
  type SponsorOffer,
} from "@boxing-manager/sim-core/sponsors";
import {
  conditionsText,
  formatMoney,
  tierLabel,
} from "../../data/economyLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { EconomyStrip } from "../economy/EconomyStrip";

function Conditions({ items }: { items: string[] }) {
  return (
    <ul className="mt-1 list-disc pl-4 text-xs text-[var(--color-muted)]">
      {items.map((c) => (
        <li key={c}>{c}</li>
      ))}
    </ul>
  );
}

function OfferCard({
  offer,
  disabledReason,
  onAccept,
  onDecline,
}: {
  offer: SponsorOffer;
  disabledReason: string | null;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <li
      className="rounded-md border border-white/10 bg-white/5 p-3"
      data-testid={`offer-${offer.brandId}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-base">{offer.brandName}</p>
          <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
            Marca {tierLabel(offer.tier)} · {offer.durationDays} días
          </p>
        </div>
        <p className="shrink-0 text-right">
          <span className="font-display text-lg">
            {formatMoney(offer.payPerFight)}
          </span>
          <span className="block text-[10px] uppercase text-[var(--color-muted)]">
            por pelea
          </span>
        </p>
      </div>
      <Conditions items={conditionsText(offer.conditions)} />
      {disabledReason && (
        <p className="mt-2 text-xs text-brand-light">{disabledReason}</p>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button
          disabled={disabledReason !== null}
          onClick={onAccept}
          data-testid={`accept-${offer.brandId}`}
        >
          Aceptar
        </Button>
        <Button
          variant="secondary"
          onClick={onDecline}
          data-testid={`decline-${offer.brandId}`}
        >
          Rechazar
        </Button>
      </div>
    </li>
  );
}

function ContractCard({
  contract,
  gameDate,
}: {
  contract: SponsorContract;
  gameDate: string;
}) {
  const left = Math.max(0, daysBetween(gameDate, contract.expiresOn));
  return (
    <li
      className="rounded-md border border-brand/40 bg-brand/10 p-3"
      data-testid={`contract-${contract.brandId}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate font-display text-base">{contract.brandName}</p>
          <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
            Marca {tierLabel(contract.tier)} · vence {formatGameDate(contract.expiresOn)} ({left}{" "}
            {left === 1 ? "día" : "días"})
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
      <Conditions items={conditionsText(contract.conditions)} />
      <p className="mt-2 text-xs text-[var(--color-muted)]">
        Cobrado {formatMoney(contract.totalEarned)} · {contract.fightsPaid}{" "}
        {contract.fightsPaid === 1 ? "pago" : "pagos"}
        {contract.fightsUnpaid > 0 ? ` · ${contract.fightsUnpaid} sin cobrar` : ""}
      </p>
    </li>
  );
}

export function SponsorsPage() {
  const roster = useManagerStore((s) => s.roster());
  const gameDate = useManagerStore((s) => s.gameDate);
  const sponsorOffersFor = useManagerStore((s) => s.sponsorOffersFor);
  const acceptSponsorOffer = useManagerStore((s) => s.acceptSponsorOffer);
  const declineSponsorOffer = useManagerStore((s) => s.declineSponsorOffer);
  const cash = useManagerStore((s) => s.gymState.cash);
  const gymPopularity = useManagerStore((s) => s.gymState.popularity);
  const [boxerId, setBoxerId] = useState(roster[0]?.id ?? "");
  const [message, setMessage] = useState<string | null>(null);

  const boxer = roster.find((b) => b.id === boxerId) ?? roster[0];

  if (!boxer) {
    return (
      <section className="flex flex-col gap-4" data-testid="sponsors-empty">
        <h1 className="font-display text-2xl">Patrocinadores</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Primero crea un boxeador en tu plantilla.
        </p>
        <Link
          to="/boxeadores/nuevo"
          className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          Crear boxeador
        </Link>
      </section>
    );
  }

  const { contracts, ended } = boxer.sponsorship;
  const offers = sponsorOffersFor(boxer.id);
  const full = contracts.length >= sponsorsConfig.maxActiveContracts;
  const nextTier = sponsorsConfig.tiers.find(
    (t) => !isTierUnlocked(t.id, Math.max(boxer.popularity, gymPopularity)),
  );

  return (
    <section className="flex flex-col gap-4" data-testid="sponsors-page">
      <header>
        <h1 className="font-display text-2xl">Patrocinadores</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Contratos con el gym: pagan a la caja del manager por cada pelea
          del boxeador. Las marcas aparecen según la popularidad del boxeador o
          del gym (la mayor) y las ofertas cambian cada{" "}
          {sponsorsConfig.offerWindowDays} días.
        </p>
      </header>

      {roster.length > 1 && (
        <label className="flex flex-col gap-1.5 text-sm" htmlFor="sponsor-boxer">
          <span className="font-semibold">Boxeador</span>
          <select
            id="sponsor-boxer"
            className="min-h-touch rounded-md border border-white/15 bg-black/30 px-3"
            value={boxer.id}
            onChange={(e) => {
              setBoxerId(e.target.value);
              setMessage(null);
            }}
          >
            {roster.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      )}

      <EconomyStrip
        cash={cash}
        popularity={boxer.popularity}
        testId="sponsors-economy"
      />

      {message && (
        <p className="text-sm text-brand-light" role="alert">
          {message}
        </p>
      )}

      <div className="flex flex-col gap-2">
        <h2 className="font-display text-lg">
          Contratos activos ({contracts.length}/{sponsorsConfig.maxActiveContracts})
        </h2>
        {contracts.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]" data-testid="no-contracts">
            Todavía no tienes contratos. Acepta una oferta para cobrar en cada
            pelea.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="contracts">
            {contracts.map((c) => (
              <ContractCard key={c.id} contract={c} gameDate={gameDate} />
            ))}
          </ul>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <h2 className="font-display text-lg">Ofertas</h2>
        {offers.length === 0 ? (
          <p className="text-sm text-[var(--color-muted)]" data-testid="no-offers">
            No hay ofertas por ahora. Vuelve la próxima semana o gana
            popularidad para atraer marcas mayores.
          </p>
        ) : (
          <ul className="flex flex-col gap-2" data-testid="offers">
            {offers.map((o) => (
              <OfferCard
                key={o.id}
                offer={o}
                disabledReason={
                  full
                    ? `Ya tienes ${sponsorsConfig.maxActiveContracts} contratos activos`
                    : null
                }
                onAccept={() => {
                  const res = acceptSponsorOffer(boxer.id, o.id);
                  setMessage(
                    res.ok ? `Firmaste con ${o.brandName}.` : res.reason,
                  );
                }}
                onDecline={() => {
                  declineSponsorOffer(boxer.id, o.id);
                  setMessage(null);
                }}
              />
            ))}
          </ul>
        )}
        {nextTier && (
          <p className="text-xs text-[var(--color-muted)]" data-testid="next-tier">
            Marcas {nextTier.label}: se desbloquean con popularidad{" "}
            {nextTier.minPopularity} (del boxeador o del gym).
          </p>
        )}
      </div>

      {ended.length > 0 && (
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-lg">Contratos terminados</h2>
          <ul className="flex flex-col gap-1.5" data-testid="ended-contracts">
            {ended.map((e) => (
              <li
                key={`${e.brandId}-${e.date}`}
                className="flex items-baseline justify-between gap-3 text-sm"
              >
                <span className="min-w-0 truncate">{e.brandName}</span>
                <span className="shrink-0 text-xs text-[var(--color-muted)]">
                  {e.reason === "vencido" ? "Vencido" : "Rescindido por inactividad"}{" "}
                  · {formatGameDate(e.date)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
