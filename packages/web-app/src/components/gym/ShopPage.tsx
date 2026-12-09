import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AREA_STAFF_LABEL,
  AREA_STAFF_WAGE,
  extraSlotBlock,
  extraSlotPrice,
  gymConfig,
  levelDef,
  nextLevelPrice,
  upgradeBlock,
} from "@boxing-manager/sim-core/gym";
import {
  areaStaffBlock,
  facilityBlock,
  facilityConstruction,
  facilityLevel,
  nextFacilityLevel,
} from "@boxing-manager/sim-core/gymStaff";
import {
  listMarketingLevels,
  playableMarketingLevels,
} from "@boxing-manager/sim-core/marketing";
import {
  facilityDisplayName,
  facilityLevelDef,
  listFacilitiesByCategory,
  type FacilityDef,
} from "@boxing-manager/sim-core/staff";
import { formatMoney } from "../../data/economyLabels";
import { shopBlockText } from "../../data/gymLabels";
import { facilityEffectText, upkeepText } from "../../data/staffLabels";
import { useRoster } from "../../hooks/useRoster";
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

function ShopFacilityCard({
  def,
  onResult,
}: {
  def: FacilityDef;
  onResult: (text: string, ok: boolean) => void;
}) {
  const gymState = useManagerStore((s) => s.gymState);
  const upgradeFacility = useManagerStore((s) => s.upgradeFacility);
  const level = facilityLevel(gymState, def.id);
  const current = level > 0 ? facilityLevelDef(def, level) : null;
  const next = nextFacilityLevel(gymState, def);
  const block = next ? facilityBlock(gymState, def.id) : null;
  const pending = facilityConstruction(gymState, def.id);
  const owned = level > 0;

  return (
    <li
      className="rounded-md border border-white/10 bg-black/20 p-3"
      data-testid={`shop-facility-${def.id}`}
      data-level={level}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{facilityDisplayName(def, level)}</p>
          <p className="text-xs text-[var(--color-muted)]">{def.description}</p>
        </div>
        <p className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-xs">
          {pending ? "En obras" : owned ? `Nivel ${level}/${def.levels.length}` : "Sin comprar"}
        </p>
      </div>
      {pending && (
        <p className="mt-2 text-xs text-amber-200" data-testid={`shop-building-${def.id}`}>
          En obras hasta el {pending.readyOn}
          {pending.kind === "facility" ? ` (nivel ${pending.targetLevel})` : ""}.
        </p>
      )}
      {current && (
        <p className="mt-2 text-xs text-green-300">
          {facilityEffectText(current)}
          {(facilityEffectText(current) ? " · " : "") + upkeepText(current.upkeep)}
        </p>
      )}
      {next && (
        <div className="mt-2 border-t border-white/10 pt-2">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold">
              {owned ? "Mejorar a" : "Comprar"} {facilityDisplayName(def, next.level)}
            </p>
            <p className="font-display text-lg">{formatMoney(next.price)}</p>
          </div>
          <p className="text-xs text-[var(--color-muted)]">
            {facilityEffectText(next)} · {upkeepText(next.upkeep)}
            {def.buildWeeksPerLevel > 0
              ? ` · obras ${def.buildWeeksPerLevel * next.level} sem.`
              : ""}
          </p>
          {block && (
            <p className="mt-1 text-xs text-brand-light">{shopBlockText(block)}</p>
          )}
          <Button
            className="mt-2 w-full"
            variant="secondary"
            disabled={block !== null}
            data-testid={`shop-buy-${def.id}`}
            onClick={() => {
              const res = upgradeFacility(def.id);
              onResult(
                res.ok
                  ? `${owned ? "Mejoraste" : "Compraste"} ${facilityDisplayName(def, next.level)}${
                      def.buildWeeksPerLevel > 0 ? " (en obras)" : ""
                    }.`
                  : res.reason,
                res.ok,
              );
            }}
          >
            {owned ? "Mejorar" : "Comprar"}
          </Button>
        </div>
      )}
    </li>
  );
}

/** Manager shop: cupos, gym level, áreas, implementos y marketing. */
export function ShopPage() {
  const gymState = useManagerStore((s) => s.gymState);
  const roster = useRoster();
  const buyGymSlot = useManagerStore((s) => s.buyGymSlot);
  const upgradeGymLevel = useManagerStore((s) => s.upgradeGymLevel);
  const hireAreaStaff = useManagerStore((s) => s.hireAreaStaff);
  const fireAreaStaff = useManagerStore((s) => s.fireAreaStaff);
  const hireMarketing = useManagerStore((s) => s.hireMarketing);
  const dismissMarketing = useManagerStore((s) => s.dismissMarketing);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [mktLevel, setMktLevel] = useState(1);
  const [mktTarget, setMktTarget] = useState<string>("gym");

  const slotBlock = extraSlotBlock(gymState);
  const levelBlock = upgradeBlock(gymState);
  const levelPrice = nextLevelPrice(gymState);
  const next = levelPrice !== null ? levelDef(gymState.level + 1) : null;
  const gymPending = gymState.construction.find((j) => j.kind === "gym");
  const areas = useMemo(() => listFacilitiesByCategory("area"), []);
  const implementos = useMemo(() => listFacilitiesByCategory("implemento"), []);
  const playable = playableMarketingLevels();
  const allMarketingLevels = listMarketingLevels();

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="shop-page">
      <header>
        <h1 className="font-display text-2xl">Tienda</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Cupos, nivel del gym, áreas, implementos y marketing. Caja:{" "}
          {formatMoney(gymState.cash)}.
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
        {gymPending && (
          <p className="mb-2 text-xs text-amber-200" data-testid="gym-building">
            En obras hasta el {gymPending.readyOn} (nivel {gymPending.targetLevel}).
          </p>
        )}
        {next && levelPrice !== null ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">Subir a nivel {next.level}</p>
                <p className="text-xs text-[var(--color-muted)]">
                  +{gymConfig.slots.perLevel} cupos · tope de fama {next.boxerPopularityCap} ·
                  mantención {formatMoney(next.upkeep)}/semana · obras {next.level} sem.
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
                    ? {
                        ok: true,
                        text: `Empezaron las obras del gym nivel ${next.level}.`,
                      }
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

      <Card title="Áreas" testId="shop-areas">
        <p className="mb-2 text-xs text-[var(--color-muted)]">
          Compra única por nivel. Tras comprar: 1 semana de obras (más al mejorar). Desbloquea
          contratación. Cada área sube la mantención del gym.
        </p>
        <ul className="flex flex-col gap-2">
          {areas.map((def) => (
            <ShopFacilityCard
              key={def.id}
              def={def}
              onResult={(text, ok) => setMessage({ ok, text })}
            />
          ))}
        </ul>

        <div className="mt-3 space-y-2 border-t border-white/10 pt-3" data-testid="shop-area-staff">
          {(["kinesiologo", "nutricionista"] as const).map((role) => {
            const hired = gymState.areaStaff.find((s) => s.role === role);
            const block = hired ? null : areaStaffBlock(gymState, role);
            return (
              <div
                key={role}
                className="flex flex-wrap items-center justify-between gap-2 text-sm"
                data-testid={`area-staff-${role}`}
              >
                <div>
                  <p className="font-semibold">{AREA_STAFF_LABEL[role]}</p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {formatMoney(AREA_STAFF_WAGE[role])}/semana
                  </p>
                  {block && (
                    <p className="text-xs text-brand-light">{shopBlockText(block)}</p>
                  )}
                </div>
                {hired ? (
                  <Button
                    variant="ghost"
                    data-testid={`fire-area-staff-${role}`}
                    onClick={() => {
                      const res = fireAreaStaff(role);
                      setMessage(
                        res.ok
                          ? { ok: true, text: `Despediste al ${AREA_STAFF_LABEL[role]}.` }
                          : { ok: false, text: res.reason },
                      );
                    }}
                  >
                    Despedir
                  </Button>
                ) : (
                  <Button
                    variant="secondary"
                    disabled={block !== null}
                    data-testid={`hire-area-staff-${role}`}
                    onClick={() => {
                      const res = hireAreaStaff(role);
                      setMessage(
                        res.ok
                          ? { ok: true, text: `Contrataste ${AREA_STAFF_LABEL[role]}.` }
                          : { ok: false, text: res.reason },
                      );
                    }}
                  >
                    Contratar
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </Card>

      <Card title="Implementos" testId="shop-implementos">
        <p className="mb-2 text-xs text-[var(--color-muted)]">
          Compra única. Hacen gratis un tipo de entrenamiento y suben la mantención.
        </p>
        <ul className="flex flex-col gap-2">
          {implementos.map((def) => (
            <ShopFacilityCard
              key={def.id}
              def={def}
              onResult={(text, ok) => setMessage({ ok, text })}
            />
          ))}
        </ul>
      </Card>

      <Card title="Marketing" testId="shop-marketing">
        <p className="mb-2 text-xs text-[var(--color-muted)]">
          Esquema de 6 niveles ({playable.length} jugables ahora). Buff semanal a un boxeador o
          al gym. Renovación por correo con peores condiciones; puedes despedir en cualquier
          momento.
        </p>
        <ul className="mb-3 space-y-1 text-xs text-[var(--color-muted)]">
          {allMarketingLevels.map((l) => (
            <li key={l.level}>
              Nivel {l.level} · {l.label}: +{l.famePerWeek} fama/sem ·{" "}
              {formatMoney(l.weeklyCost)}/sem
              {!l.playable ? " · próximamente" : ""}
            </li>
          ))}
        </ul>

        {(gymState.facilities.marketing ?? 0) >= 1 &&
          !gymState.construction.some(
            (j) => j.kind === "facility" && j.facilityId === "marketing" && j.targetLevel === 1,
          ) && (
            <div className="space-y-2" data-testid="marketing-hire">
              <label className="block text-sm">
                Nivel
                <select
                  className="mt-1 w-full rounded-md border border-white/15 bg-black/40 px-2 py-2"
                  value={mktLevel}
                  onChange={(e) => setMktLevel(Number(e.target.value))}
                  data-testid="marketing-level"
                >
                  {playable.map((l) => (
                    <option key={l.level} value={l.level}>
                      {l.label} (+{l.famePerWeek}/sem · firma {formatMoney(l.hireCost)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                Objetivo
                <select
                  className="mt-1 w-full rounded-md border border-white/15 bg-black/40 px-2 py-2"
                  value={mktTarget}
                  onChange={(e) => setMktTarget(e.target.value)}
                  data-testid="marketing-target"
                >
                  <option value="gym">El gym</option>
                  {roster.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                className="w-full"
                data-testid="marketing-hire-btn"
                onClick={() => {
                  const target =
                    mktTarget === "gym"
                      ? ({ kind: "gym" } as const)
                      : {
                          kind: "boxer" as const,
                          boxerId: mktTarget,
                          boxerName: roster.find((b) => b.id === mktTarget)?.name ?? mktTarget,
                        };
                  const res = hireMarketing(mktLevel, target);
                  setMessage(
                    res.ok
                      ? { ok: true, text: "Contrataste el marketing." }
                      : { ok: false, text: res.reason },
                  );
                }}
              >
                Contratar marketing
              </Button>
            </div>
          )}

        {gymState.marketingContracts.length > 0 && (
          <ul className="mt-3 space-y-2" data-testid="marketing-contracts">
            {gymState.marketingContracts.map((c) => (
              <li
                key={c.id}
                className="rounded-md border border-white/10 bg-black/30 p-2 text-sm"
                data-testid={`marketing-contract-${c.id}`}
              >
                <p className="font-semibold">
                  {c.label} · +{c.famePerWeek} fama/sem · {formatMoney(c.weeklyCost)}/sem
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  {c.target.kind === "gym" ? "Objetivo: gym" : `Objetivo: ${c.target.boxerName}`}{" "}
                  · vence {c.expiresOn}
                </p>
                <Button
                  className="mt-2"
                  variant="ghost"
                  data-testid={`marketing-dismiss-${c.id}`}
                  onClick={() => {
                    const res = dismissMarketing(c.id);
                    setMessage(
                      res.ok
                        ? { ok: true, text: "Despediste el marketing; el buff terminó." }
                        : { ok: false, text: res.reason },
                    );
                  }}
                >
                  Despedir
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Link
        to="/finanzas"
        className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
      >
        Ver finanzas / mantención
      </Link>
    </section>
  );
}
