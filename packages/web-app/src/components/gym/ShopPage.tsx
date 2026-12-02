import { useState } from "react";
import { Link } from "react-router-dom";
import {
  extraSlotBlock,
  extraSlotPrice,
  gymConfig,
  levelDef,
  nextLevelPrice,
  upgradeBlock,
} from "@boxing-manager/sim-core/gym";
import { formatMoney } from "../../data/economyLabels";
import { shopBlockText } from "../../data/gymLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

function Card({
  title,
  children,
  testId,
}: {
  title: string;
  children: React.ReactNode;
  testId?: string;
}) {
  return (
    <section
      className="rounded-md border border-white/10 bg-white/5 p-3"
      data-testid={testId}
    >
      <h2 className="font-display text-lg">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

/** Manager shop: extra boxer slots and gym level upgrades. */
export function ShopPage() {
  const gymState = useManagerStore((s) => s.gymState);
  const buyGymSlot = useManagerStore((s) => s.buyGymSlot);
  const upgradeGymLevel = useManagerStore((s) => s.upgradeGymLevel);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const slotBlock = extraSlotBlock(gymState);
  const levelBlock = upgradeBlock(gymState);
  const levelPrice = nextLevelPrice(gymState);
  const next = levelPrice !== null ? levelDef(gymState.level + 1) : null;

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="shop-page">
      <header>
        <h1 className="font-display text-2xl">Tienda</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Amplía cupos y sube el nivel del gym. Caja: {formatMoney(gymState.cash)}.
        </p>
      </header>

      {message && (
        <p
          className={`rounded-md border p-3 text-sm ${
            message.ok
              ? "border-green-400/40 bg-green-500/10"
              : "border-red-400/50 bg-red-500/10"
          }`}
          role="alert"
          data-testid="shop-message"
        >
          {message.text}
        </p>
      )}

      <Card title="Cupo de boxeador" testId="shop-slot">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm">
              +1 boxeador · fama ≥ {gymConfig.shop.extraSlot.fameUnlock} · tope{" "}
              {gymConfig.shop.extraSlot.totalCap} · mantención +
              {formatMoney(gymConfig.upkeepPerExtraSlot)}/semana
            </p>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">
              Cupo n.º {gymState.extraSlots + 1}: {formatMoney(extraSlotPrice(gymState))}
            </p>
          </div>
          <p className="font-display text-lg">{formatMoney(extraSlotPrice(gymState))}</p>
        </div>
        {slotBlock && (
          <p className="mt-1 text-xs text-brand-light" data-testid="slot-block">
            {shopBlockText(slotBlock)}
          </p>
        )}
        <Button
          className="mt-2 w-full"
          variant="secondary"
          disabled={slotBlock !== null}
          data-testid="buy-slot"
          onClick={() => {
            const res = buyGymSlot();
            setMessage(
              res.ok
                ? { ok: true, text: "Compraste un cupo de boxeador." }
                : { ok: false, text: res.reason },
            );
          }}
        >
          Comprar cupo
        </Button>
      </Card>

      <Card title="Nivel del gym" testId="shop-level">
        {next && levelPrice !== null ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">Subir a nivel {next.level}</p>
                <p className="text-xs text-[var(--color-muted)]">
                  +{gymConfig.slots.perLevel} cupos · tope de fama {next.boxerPopularityCap} ·
                  mantención {formatMoney(next.upkeep)}/semana
                </p>
              </div>
              <p className="font-display text-lg">{formatMoney(levelPrice)}</p>
            </div>
            {levelBlock && (
              <p className="mt-1 text-xs text-brand-light" data-testid="upgrade-block">
                {shopBlockText(levelBlock)}
              </p>
            )}
            <Button
              className="mt-2 w-full"
              disabled={levelBlock !== null}
              data-testid="upgrade-gym"
              onClick={() => {
                const res = upgradeGymLevel();
                setMessage(
                  res.ok
                    ? { ok: true, text: `El gym subió a nivel ${next.level}.` }
                    : { ok: false, text: res.reason },
                );
              }}
            >
              Mejorar gym
            </Button>
          </>
        ) : (
          <p className="text-sm text-[var(--color-muted)]">El gym está en el nivel máximo.</p>
        )}
      </Card>

      <Link
        to="/finanzas"
        className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
      >
        Volver a finanzas
      </Link>
    </section>
  );
}
