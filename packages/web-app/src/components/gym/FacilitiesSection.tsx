import { useState } from "react";
import {
  facilityBlock,
  facilityLevel,
  nextFacilityLevel,
} from "@boxing-manager/sim-core/gymStaff";
import {
  facilitiesUpkeep,
  facilitiesUpkeepLines,
  facilityDisplayName,
  facilityLevelDef,
  listFacilitiesByCategory,
  type FacilityDef,
} from "@boxing-manager/sim-core/staff";
import { facilityConstruction } from "@boxing-manager/sim-core/gymStaff";
import { formatMoney } from "../../data/economyLabels";
import { shopBlockText } from "../../data/gymLabels";
import { facilityEffectText, upkeepText } from "../../data/staffLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

function FacilityCard({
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
  const owned = level > 0;
  const pending = facilityConstruction(gymState, def.id);

  return (
    <li
      className={`rounded-md border p-3 ${
        owned ? "border-white/15 bg-white/5" : "border-white/10 bg-black/20"
      }`}
      data-testid={`facility-${def.id}`}
      data-level={level}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{facilityDisplayName(def, level)}</p>
          <p className="text-xs text-[var(--color-muted)]">{def.description}</p>
        </div>
        <p
          className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-xs"
          data-testid={`facility-level-${def.id}`}
        >
          {pending
            ? "En obras"
            : owned
              ? `Nivel ${level}/${def.levels.length}`
              : "No comprada"}
        </p>
      </div>

      {pending && (
        <p
          className="mt-2 rounded-md border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-amber-200"
          data-testid={`facility-building-${def.id}`}
        >
          En obras hasta el {pending.readyOn}
          {pending.kind === "facility" ? ` (nivel ${pending.targetLevel})` : ""}.
        </p>
      )}

      {def.comingSoon && (
        <p
          className="mt-2 rounded-md border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-amber-200"
          data-testid={`facility-soon-${def.id}`}
        >
          <span className="font-semibold uppercase">Próximamente · </span>
          {def.comingSoon}
        </p>
      )}

      {current && !def.comingSoon && (
        <p className="mt-2 text-xs text-green-300" data-testid={`facility-effect-${def.id}`}>
          {facilityEffectText(current)}
          <span className="text-[var(--color-muted)]">
            {current.rules.length > 0 || current.press || current.freeSessions.length > 0
              ? " · "
              : ""}
            {upkeepText(current.upkeep)}
          </span>
        </p>
      )}

      {next ? (
        <div className="mt-2 border-t border-white/10 pt-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold">
                {owned ? "Mejorar a" : "Comprar:"} {facilityDisplayName(def, next.level)}
              </p>
              {!def.comingSoon && (
                <p className="text-xs text-[var(--color-muted)]">
                  {facilityEffectText(next)} · {upkeepText(next.upkeep)}
                </p>
              )}
              {def.comingSoon && (
                <p className="text-xs text-[var(--color-muted)]">
                  Se compra ya, pero aún no tiene efecto ni mantención.
                </p>
              )}
            </div>
            <p className="font-display text-lg">{formatMoney(next.price)}</p>
          </div>
          {block && (
            <p className="mt-1 text-xs text-brand-light" data-testid={`facility-block-${def.id}`}>
              {shopBlockText(block)}
            </p>
          )}
          <Button
            variant="secondary"
            className="mt-2 w-full"
            disabled={block !== null}
            data-testid={`facility-buy-${def.id}`}
            onClick={() => {
              const res = upgradeFacility(def.id);
              onResult(
                res.ok
                  ? `${owned ? "Mejoraste" : "Compraste"} ${facilityDisplayName(def, next.level)}.`
                  : res.reason,
                res.ok,
              );
            }}
          >
            {owned ? "Mejorar" : "Comprar"}
          </Button>
        </div>
      ) : (
        <p className="mt-2 text-xs text-[var(--color-muted)]">Nivel máximo.</p>
      )}
    </li>
  );
}

export function FacilitiesSection() {
  const gymState = useManagerStore((s) => s.gymState);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const upkeep = facilitiesUpkeep(gymState.facilities);
  const lines = facilitiesUpkeepLines(gymState.facilities);

  return (
    <div className="flex flex-col gap-3" data-testid="gym-facilities">
      <p className="text-xs text-[var(--color-muted)]" data-testid="facilities-upkeep">
        Mantención de instalaciones: {formatMoney(upkeep)} por semana, se cobra en el cierre
        semanal. Las áreas e implementos se compran en la Tienda.
      </p>
      {lines.length > 0 && (
        <ul className="text-xs text-[var(--color-muted)]" data-testid="facilities-upkeep-lines">
          {lines.map((l) => (
            <li key={l.id}>
              Mantención por ampliación: {l.label} · {formatMoney(l.upkeep)}/semana
            </li>
          ))}
        </ul>
      )}
      {message && (
        <p
          className={`text-sm ${message.ok ? "text-green-400" : "text-brand-light"}`}
          role="alert"
          data-testid="facility-message"
        >
          {message.text}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {listFacilitiesByCategory("training").map((def) => (
          <FacilityCard
            key={def.id}
            def={def}
            onResult={(text, ok) => setMessage({ ok, text })}
          />
        ))}
      </ul>
    </div>
  );
}
