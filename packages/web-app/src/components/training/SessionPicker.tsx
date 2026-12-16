import { useEffect, useMemo, useState } from "react";
import {
  discountAmount,
  listSessionTypes,
  sessionBonusChannels,
  sessionCost,
  sessionTargetOptions,
  type CostDiscount,
  type SessionTypeId,
  type TargetOption,
  type TrainingSession,
} from "@boxing-manager/sim-core/training";
import {
  bonusWeight,
  resolveSessionBonus,
  type BonusSource,
  type SessionBonus,
} from "@boxing-manager/sim-core/bonuses";
import type { FighterProfile } from "@boxing-manager/sim-core/types";
import {
  formatLevel,
  KIND_LABELS,
  targetLabel,
} from "../../data/trainingLabels";
import { formatMoney, percentText } from "../../data/economyLabels";
import { percent } from "../../data/staffLabels";
import {
  categoryTargets,
  TRAINING_CATEGORIES,
  trainingCategory,
  type TrainingCategoryId,
} from "../../data/trainingCategories";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

type Props = {
  open: boolean;
  title: string;
  profile: FighterProfile;
  /** Trainers and facilities that boost the plan. */
  bonuses: readonly BonusSource[];
  current: TrainingSession | null;
  /** Money left for this slot after the rest of the plan. */
  available: number;
  /** Sponsor share of paid sessions, if a contract covers training. */
  discount?: CostDiscount | null;
  /** Session types made free by owned implementos. */
  freeSessions?: ReadonlySet<string> | readonly string[];
  /**
   * Tutorial train1: only this move (defensivo) is choosable — no stats,
   * guardia, descanso, or other moves.
   */
  onlyMoveId?: string | null;
  onClose: () => void;
  onPick: (session: TrainingSession | null) => void;
};

function optionDetail(o: TargetOption): string {
  if (o.status === "trainable") return `Nivel ${formatLevel(o.level ?? 0)}`;
  if (o.status === "learnable") {
    return `Nuevo · ${Math.floor(o.progress ?? 0)}/${o.required} sesiones`;
  }
  return o.reason ?? "Bloqueado";
}

/** Bonus a target gets at its current level; null when there is none. */
function optionBonus(o: TargetOption, bonus: SessionBonus): string | null {
  if (o.status === "trainable") {
    const gain = (bonus.gain[o.kind] ?? 0) * bonusWeight(o.level ?? 0);
    return gain > 0 ? `+${percent(gain)}` : null;
  }
  if (o.status === "learnable") {
    const learn = bonus.learn[o.kind] ?? 0;
    return learn > 0 ? `+${percent(learn)} aprendizaje` : null;
  }
  return null;
}

/** Best bonus a session type gets on the channels it actually trains. */
function sessionBonusText(type: string, bonus: SessionBonus): string | null {
  const channels = sessionBonusChannels(type);
  const gain = Math.max(0, ...channels.gain.map((c) => bonus.gain[c] ?? 0));
  const learn = Math.max(0, ...channels.learn.map((c) => bonus.learn[c] ?? 0));
  if (gain <= 0 && learn <= 0) return null;
  const parts: string[] = [];
  if (gain > 0) parts.push(`+${percent(gain)} de ganancia`);
  if (learn > 0) parts.push(`+${percent(learn)} de aprendizaje`);
  return `Bono: ${parts.join(" · ")} (escala con el skill)`;
}

function OptionButton({
  option,
  bonus,
  onPick,
}: {
  option: TargetOption;
  bonus: SessionBonus;
  onPick: (o: TargetOption) => void;
}) {
  const boost = optionBonus(option, bonus);
  const locked = option.status === "locked";
  return (
    <button
      type="button"
      disabled={locked}
      data-testid={`target-${option.kind}-${option.id}`}
      onClick={() => onPick(option)}
      className={`flex min-h-[52px] w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-left text-sm ${
        locked
          ? "border-white/10 bg-black/20 opacity-50"
          : "border-white/15 bg-white/5 active:bg-white/10"
      }`}
    >
      <span className="min-w-0">
        <span className="block text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
          {KIND_LABELS[option.kind]}
        </span>
        <span className="block truncate font-semibold">
          {targetLabel(option)}
        </span>
      </span>
      <span className="shrink-0 text-right text-xs text-[var(--color-muted)]">
        {optionDetail(option)}
        {boost && (
          <span
            className="block font-semibold text-green-300"
            data-testid={`target-bonus-${option.kind}-${option.id}`}
          >
            {boost}
          </span>
        )}
      </span>
    </button>
  );
}

export function SessionPicker({
  open,
  title,
  profile,
  bonuses,
  current,
  available,
  discount = null,
  freeSessions,
  onlyMoveId = null,
  onClose,
  onPick,
}: Props) {
  const [categoryId, setCategoryId] = useState<TrainingCategoryId | null>(
    null,
  );
  const [type, setType] = useState<SessionTypeId | null>(null);

  useEffect(() => {
    if (open) {
      if (onlyMoveId) {
        setCategoryId("movimientos");
        setType("defensivo");
      } else {
        setCategoryId(null);
        setType(null);
      }
    }
  }, [open, onlyMoveId]);

  const category = categoryId ? trainingCategory(categoryId) : null;
  const allTypes = useMemo(() => listSessionTypes(), []);
  const types = useMemo(
    () =>
      category
        ? category.types.map((id) => allTypes.find((t) => t.id === id)!)
        : [],
    [allTypes, category],
  );
  const options = useMemo(() => {
    if (!type || !category) return [];
    const raw = categoryTargets(category, sessionTargetOptions(profile, type));
    if (!onlyMoveId) return raw;
    return raw.filter((o) => o.kind === "move" && o.id === onlyMoveId);
  }, [profile, type, category, onlyMoveId]);
  const typeBonus = useMemo(
    () => (type ? resolveSessionBonus(bonuses, type) : null),
    [bonuses, type],
  );
  const def = type ? allTypes.find((t) => t.id === type)?.def : undefined;

  function chooseType(id: SessionTypeId, target: string) {
    const targets = category
      ? categoryTargets(category, sessionTargetOptions(profile, id))
      : [];
    if (target === "none" || (target === "optional" && targets.length === 0)) {
      onPick({ type: id });
      return;
    }
    setType(id);
  }

  const trainable = options.filter((o) => o.status === "trainable");
  const learnable = options.filter((o) => o.status === "learnable");
  const locked = options.filter((o) => o.status === "locked");

  return (
    <Modal
      open={open}
      title={type && def ? def.label : category ? category.label : title}
      onClose={onClose}
    >
      {!category && !onlyMoveId && (
        <div className="flex flex-col gap-2" data-testid="session-categories">
          <p className="text-xs text-[var(--color-muted)]">
            ¿Qué quieres mejorar?
          </p>
          {TRAINING_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`train-category-${c.id}`}
              onClick={() => setCategoryId(c.id)}
              className="flex min-h-[56px] flex-col items-start justify-center rounded-md border border-white/15 bg-white/5 px-3 py-2 text-left active:bg-white/10"
            >
              <span className="text-sm font-semibold">{c.label}</span>
              <span className="text-xs text-[var(--color-muted)]">
                {c.description}
              </span>
            </button>
          ))}
          <button
            type="button"
            data-testid="session-descanso"
            onClick={() => onPick({ type: "descanso" })}
            className="flex min-h-[48px] items-center justify-between rounded-md border border-dashed border-white/20 px-3 py-2 text-left text-sm"
          >
            <span>Descanso (recuperación, sin subida)</span>
            <span className="text-xs font-semibold">Gratis</span>
          </button>
          {current && (
            <Button
              variant="ghost"
              className="mt-1 text-red-300"
              onClick={() => onPick(null)}
              data-testid="session-remove"
            >
              Quitar sesión
            </Button>
          )}
        </div>
      )}

      {category && !type && !onlyMoveId && (
        <div className="flex flex-col gap-2" data-testid="session-types">
          <button
            type="button"
            className="self-start text-sm text-brand-light underline"
            onClick={() => setCategoryId(null)}
            data-testid="session-back-categories"
          >
            ← Categorías
          </button>
          <p className="text-xs text-[var(--color-muted)]" data-testid="picker-balance">
            Saldo disponible: {formatMoney(Math.max(0, available))}
          </p>
          {types.map(({ id, def: d }) => {
            const gross = sessionCost({ type: id }, freeSessions);
            const cost = gross - (discount ? discountAmount(gross, discount.pct) : 0);
            const blocked = cost > available;
            const bonusText = sessionBonusText(id, resolveSessionBonus(bonuses, id));
            return (
              <button
                key={id}
                type="button"
                disabled={blocked}
                data-testid={`session-${id}`}
                onClick={() => chooseType(id, d.target)}
                className={`flex min-h-[56px] flex-col items-start justify-center rounded-md border px-3 py-2 text-left ${
                  blocked
                    ? "border-white/10 bg-black/20 opacity-60"
                    : current?.type === id
                      ? "border-brand bg-brand/20"
                      : "border-white/15 bg-white/5 active:bg-white/10"
                }`}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-semibold">{d.label}</span>
                  <span
                    className="shrink-0 text-xs font-semibold"
                    data-testid={`session-${id}-cost`}
                  >
                    {cost > 0 ? formatMoney(cost) : "Gratis"}
                  </span>
                </span>
                <span className="text-xs text-[var(--color-muted)]">
                  {d.description}
                </span>
                {gross > 0 && discount && (
                  <span
                    className="text-xs font-semibold text-green-300"
                    data-testid={`session-${id}-sponsor`}
                  >
                    {discount.label} paga {percentText(discount.pct)} (precio{" "}
                    {formatMoney(gross)})
                  </span>
                )}
                {cost > 0 && d.costLabel && (
                  <span className="text-xs text-[var(--color-muted)]">
                    {d.costLabel}
                  </span>
                )}
                {bonusText && (
                  <span
                    className="text-xs font-semibold text-green-300"
                    data-testid={`session-${id}-bonus`}
                  >
                    {bonusText}
                  </span>
                )}
                {blocked && (
                  <span
                    className="mt-1 text-xs text-brand-light"
                    data-testid={`session-${id}-blocked`}
                  >
                    Sin dinero: te faltan {formatMoney(cost - Math.max(0, available))}. Las
                    sesiones gratis siempre están disponibles.
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {type && def && (
        <div className="flex flex-col gap-3" data-testid="session-targets">
          {!onlyMoveId && (
            <button
              type="button"
              className="self-start text-sm text-brand-light underline"
              onClick={() => setType(null)}
            >
              ← Ejercicios
            </button>
          )}
          <p className="text-xs text-[var(--color-muted)]">
            {onlyMoveId
              ? "Solo este movimiento desbloquea la lección del tutorial."
              : def.description}
          </p>
          {def.target === "optional" && !onlyMoveId && (
            <Button
              variant="secondary"
              className="w-full"
              data-testid="target-general"
              onClick={() => onPick({ type })}
            >
              General (sin objetivo)
            </Button>
          )}
          {trainable.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-sm uppercase tracking-wide">
                Entrenar
              </h3>
              {trainable.map((o) => (
                <OptionButton
                  key={`${o.kind}:${o.id}`}
                  option={o}
                  bonus={typeBonus!}
                  onPick={(x) =>
                    onPick({ type, target: { kind: x.kind, id: x.id } })
                  }
                />
              ))}
            </div>
          )}
          {learnable.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-sm uppercase tracking-wide">
                Aprender
              </h3>
              {learnable.map((o) => (
                <OptionButton
                  key={`${o.kind}:${o.id}`}
                  option={o}
                  bonus={typeBonus!}
                  onPick={(x) =>
                    onPick({ type, target: { kind: x.kind, id: x.id } })
                  }
                />
              ))}
            </div>
          )}
          {locked.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="font-display text-sm uppercase tracking-wide text-[var(--color-muted)]">
                Bloqueado
              </h3>
              {locked.map((o) => (
                <OptionButton
                  key={`${o.kind}:${o.id}`}
                  option={o}
                  bonus={typeBonus!}
                  onPick={() => undefined}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
