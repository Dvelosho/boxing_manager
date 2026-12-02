import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "@boxing-manager/sim-core/unlocks";
import { canPlaceActionInSlot } from "@boxing-manager/sim-core/preparation";
import type { RoundPlanSlotKey } from "@boxing-manager/sim-core/types";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { usePreparation } from "../../hooks/usePreparation";
import {
  allPrepActions,
  actionLabel,
  type PrepActionOption,
} from "../../data/prepActions";
import {
  ROUND_PLAN_SLOT_COUNT,
  ROUND_PLAN_SLOT_KEYS,
  usePreparationStore,
  type ConfirmedPreparation,
  type PrepFighterCard,
} from "../../stores/preparationStore";

const STANCE_LABELS: Record<string, string> = {
  orthodox: "Orthodox",
  southpaw: "Southpaw",
  peekaboo: "Peek-a-boo",
};

const GUARD_LABELS: Record<string, string> = {
  alta: "Guardia alta",
  media: "Media",
  baja: "Guardia baja",
  flexible: "Flexible",
  philly_shell: "Philly Shell",
  peek_a_boo: "Peek-a-Boo",
  cruzada: "Guardia cruzada",
  larga: "Guardia larga",
};

const STYLE_LABELS: Record<string, string> = {
  estilista: "Estilista",
  fajador: "Fajador",
  contragolpeador: "Contragolpeador",
  presionador: "Presionador",
  movil: "Móvil",
};

type Props = {
  onConfirm?: (confirmed: ConfirmedPreparation) => void;
};

function actionUnlock(
  actionId: string,
  profile: ReturnType<typeof createFighterProfile>,
  skills: Record<string, number>,
) {
  if (DEFAULT_SKILL_CONFIG.actions[actionId]) {
    return isActionUnlocked(actionId, profile, DEFAULT_SKILL_CONFIG);
  }
  if (actionId in skills) {
    return {
      status: "learned" as const,
      unlocked: true,
      reason: null,
      currentSkill: skills[actionId],
    };
  }
  return {
    status: "notLearned" as const,
    unlocked: false,
    reason: "Golpe no aprendido",
  };
}

function labelOf(map: Record<string, string>, id: string): string {
  return map[id] ?? id;
}

function FighterPlaceholder({
  name,
  side,
}: {
  name: string;
  side: "player" | "rival";
}) {
  return (
    <div
      className="flex aspect-[3/4] w-[88px] shrink-0 flex-col items-center justify-center border border-dashed border-white/25 bg-gradient-to-b from-white/10 to-black/40"
      data-testid={`${side}-portrait`}
      aria-label={`Imagen de ${name} (placeholder)`}
      role="img"
    >
      <span className="font-display text-2xl text-white/40" aria-hidden>
        {side === "player" ? "TÚ" : "VS"}
      </span>
      <span className="mt-1 px-1 text-center text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
        Sin imagen
      </span>
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-sm">
      <span className="text-[var(--color-muted)]">{label}</span>
      <span className="font-display text-base tabular-nums">{value}</span>
    </div>
  );
}

function CycleControl({
  label,
  value,
  onPrev,
  onNext,
  disabled,
  testId,
}: {
  label: string;
  value: string;
  onPrev: () => void;
  onNext: () => void;
  disabled?: boolean;
  testId?: string;
}) {
  return (
    <div className="flex items-center gap-2" data-testid={testId}>
      <span className="w-16 shrink-0 text-xs uppercase tracking-wide text-[var(--color-muted)]">
        {label}
      </span>
      <div className="flex min-h-touch flex-1 items-center justify-between gap-1 rounded-md bg-white/5 px-1">
        <button
          type="button"
          className="touch-target flex items-center justify-center rounded-md px-2 text-lg font-bold disabled:opacity-30"
          aria-label={`${label} anterior`}
          disabled={disabled}
          onClick={onPrev}
        >
          ‹
        </button>
        <span className="flex-1 truncate text-center text-sm font-semibold">
          {value}
        </span>
        <button
          type="button"
          className="touch-target flex items-center justify-center rounded-md px-2 text-lg font-bold disabled:opacity-30"
          aria-label={`${label} siguiente`}
          disabled={disabled}
          onClick={onNext}
        >
          ›
        </button>
      </div>
    </div>
  );
}

function FighterStrip({
  fighter,
  side,
  styleEditable,
  onStylePrev,
  onStyleNext,
}: {
  fighter: PrepFighterCard;
  side: "player" | "rival";
  styleEditable?: boolean;
  onStylePrev?: () => void;
  onStyleNext?: () => void;
}) {
  const multiStyle = fighter.availableStyles.length > 1;
  return (
    <div className="flex gap-3" data-testid={`${side}-ficha`}>
      <FighterPlaceholder name={fighter.name} side={side} />
      <div className="min-w-0 flex-1">
        <div className="font-display text-lg leading-tight">{fighter.name}</div>
        {styleEditable && multiStyle ? (
          <div className="mt-1">
            <CycleControl
              label="Estilo"
              value={labelOf(STYLE_LABELS, fighter.style)}
              onPrev={() => onStylePrev?.()}
              onNext={() => onStyleNext?.()}
              testId={`${side}-style-picker`}
            />
          </div>
        ) : (
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">
            Estilo:{" "}
            <span className="text-white">
              {labelOf(STYLE_LABELS, fighter.style)}
            </span>
          </p>
        )}
        <div className="mt-2 space-y-0.5">
          <StatRow label="Fuerza" value={fighter.fuerza} />
          <StatRow label="Agilidad" value={fighter.agilidad} />
          <StatRow label="Vitalidad" value={fighter.vitalidad} />
        </div>
      </div>
    </div>
  );
}

function slotValue(
  plan: ReturnType<typeof usePreparationStore.getState>["plan"],
  n: number,
): string | null {
  const key = ROUND_PLAN_SLOT_KEYS[n - 1] as RoundPlanSlotKey;
  return plan[key] ?? null;
}

/** Mobile fight-prep ficha: dual profiles + per-round stance/guard + 7 slots. */
export function RoundPreparation({ onConfirm }: Props) {
  const {
    plan,
    round,
    totalRounds,
    modalOpen,
    activeSlot,
    cycleStance,
    cycleGuard,
    cycleStyle,
    openSlotModal,
    closeModal,
    assignSlot,
    goNextRound,
    goPrevRound,
    confirm,
  } = usePreparation((confirmed) => onConfirm?.(confirmed));

  const player = usePreparationStore((s) => s.player);
  const rival = usePreparationStore((s) => s.rival);
  const eventType = usePreparationStore((s) => s.eventType);
  const actionFilter = usePreparationStore((s) => s.actionFilter);
  const search = usePreparationStore((s) => s.search);
  const setActionFilter = usePreparationStore((s) => s.setActionFilter);
  const setSearch = usePreparationStore((s) => s.setSearch);
  const availablePresets = usePreparationStore((s) => s.availablePresets);
  const applyPreset = usePreparationStore((s) => s.applyPreset);
  const clearMoveSlots = usePreparationStore((s) => s.clearMoveSlots);
  const tutorial = usePreparationStore((s) => s.tutorial);
  const comboSlot = usePreparationStore((s) => s.comboSlot);
  const setComboSlot = usePreparationStore((s) => s.setComboSlot);
  const activeSlotCount =
    tutorial?.activeSlotCount ?? ROUND_PLAN_SLOT_COUNT;

  const profile = createFighterProfile({
    skills: player.skills,
    baseStats: {
      fuerza: player.fuerza,
      agilidad: player.agilidad,
      vitalidad: player.vitalidad,
    },
    style: player.style,
    availableStyles: player.availableStyles,
    learnedStances: player.learnedStances,
    learnedGuards: player.learnedGuards,
  });

  const stanceOptions = player.learnedStances;
  const guardOptions = player.learnedGuards;

  const filtered = allPrepActions().filter((a) => {
    if (tutorial?.visibleMoveIds && !tutorial.visibleMoveIds.includes(a.id)) {
      return false;
    }
    if (actionFilter !== "all" && a.tier !== actionFilter) return false;
    if (search && !a.label.toLowerCase().includes(search.toLowerCase())) {
      return false;
    }
    if (tutorial?.visibleMoveIds) return true;
    const unlock = actionUnlock(a.id, profile, player.skills);
    return unlock.status === "learned";
  });

  const activeKey =
    activeSlot != null
      ? (ROUND_PLAN_SLOT_KEYS[activeSlot - 1] as RoundPlanSlotKey)
      : null;

  const eventLabel = eventType === "friendly" ? "Amistoso" : "Ranking";

  return (
    <section
      className="flex flex-col gap-5 pb-36"
      data-testid="round-preparation"
    >
      <header className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl leading-none">Preparación</h1>
          <p className="mt-1 text-xs uppercase tracking-wide text-[var(--color-muted)]">
            {eventLabel} · {totalRounds} rounds
            {tutorial ? ` · Tutorial pelea ${tutorial.fightIndex}` : ""}
          </p>
        </div>
      </header>

      {tutorial?.introHint && (
        <aside
          className="rounded-md border border-amber-400/30 bg-amber-500/10 p-3 text-sm"
          data-testid="tutorial-prep-hint"
        >
          {tutorial.introHint}
        </aside>
      )}

      <FighterStrip
        fighter={player}
        side="player"
        styleEditable
        onStylePrev={() =>
          cycleStyle(-1, player.availableStyles, player.style)
        }
        onStyleNext={() =>
          cycleStyle(1, player.availableStyles, player.style)
        }
      />

      <div className="border-t border-white/10 pt-4">
        <FighterStrip fighter={rival} side="rival" />
      </div>

      <div
        className="flex items-center justify-between gap-2 border-y border-white/10 py-1"
        data-testid="round-nav"
      >
        <button
          type="button"
          className="touch-target flex min-w-[48px] items-center justify-center text-2xl font-bold disabled:opacity-30"
          aria-label="Round anterior"
          disabled={round <= 1}
          onClick={goPrevRound}
        >
          ‹
        </button>
        <h2 className="font-display text-xl tracking-wide">
          Round {round}
          <span className="ml-2 text-sm font-body text-[var(--color-muted)]">
            / {totalRounds}
          </span>
        </h2>
        <button
          type="button"
          className="touch-target flex min-w-[48px] items-center justify-center text-2xl font-bold disabled:opacity-30"
          aria-label="Round siguiente"
          disabled={round >= totalRounds}
          onClick={goNextRound}
        >
          ›
        </button>
      </div>

      <div className="flex flex-col gap-3">
        <CycleControl
          label="Postura"
          value={labelOf(STANCE_LABELS, plan.postura)}
          onPrev={() => cycleStance(-1, stanceOptions)}
          onNext={() => cycleStance(1, stanceOptions)}
          testId="stance-picker"
        />
        <CycleControl
          label="Guardia"
          value={labelOf(GUARD_LABELS, plan.guardia)}
          onPrev={() => cycleGuard(-1, guardOptions)}
          onNext={() => cycleGuard(1, guardOptions)}
          testId="guard-picker"
        />
      </div>

      <div className="flex flex-wrap gap-2" data-testid="preset-actions">
        {availablePresets.map((p) => (
          <Button
            key={p.id}
            variant="secondary"
            className="!min-h-touch text-xs"
            onClick={() => applyPreset(p)}
          >
            Usar {p.name}
          </Button>
        ))}
        <Button
          variant="secondary"
          className="!min-h-touch text-xs"
          onClick={clearMoveSlots}
          data-testid="clear-slots"
        >
          Reiniciar a vacío
        </Button>
      </div>

      <div>
        <h2 className="mb-2 font-display text-base tracking-wide">
          Golpes o Movimientos
        </h2>
        <p className="mb-2 text-xs text-[var(--color-muted)]">
          Cada movimiento (incl. variantes) como máximo una vez. Jab y jab
          fuerte sí pueden ir juntos.
        </p>
        <div
          className="flex gap-2 overflow-x-auto pb-1"
          data-testid="move-slots"
        >
          {Array.from({ length: ROUND_PLAN_SLOT_COUNT }, (_, i) => i + 1).map(
            (n) => {
              const value = slotValue(plan, n);
              const locked = n > activeSlotCount;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={locked}
                  className="flex h-[72px] w-[64px] shrink-0 flex-col items-center justify-center rounded-md border border-white/15 bg-white/5 text-xs font-semibold active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
                  onClick={() => openSlotModal(n)}
                  aria-label={`Elegir golpe slot ${n}`}
                  data-testid={locked ? `slot-locked-${n}` : undefined}
                >
                  <span className="text-[10px] text-[var(--color-muted)]">
                    {n}
                  </span>
                  <span className="mt-1 max-w-full truncate px-1 capitalize">
                    {locked ? "Bloq." : value ? actionLabel(value) : "—"}
                  </span>
                </button>
              );
            },
          )}
          {tutorial?.showComboSlot && (
            <button
              type="button"
              className="flex h-[72px] w-[72px] shrink-0 flex-col items-center justify-center rounded-md border border-dashed border-amber-300/50 bg-amber-500/10 text-xs font-semibold"
              onClick={() =>
                setComboSlot(comboSlot ? null : "preview_combo")
              }
              aria-label="Slot especial de combo"
              data-testid="combo-slot"
            >
              <span className="text-[10px] text-amber-200/80">Combo</span>
              <span className="mt-1 max-w-full truncate px-1 text-[10px]">
                {comboSlot ? "Reservado" : "Futuro"}
              </span>
            </button>
          )}
        </div>
      </div>

      <div className="fixed bottom-nav left-0 right-0 z-30 border-t border-white/10 bg-[var(--color-surface)] p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <Button
          className="h-16 w-full !min-h-[64px] text-base"
          onClick={confirm}
        >
          Confirmar pelea
        </Button>
      </div>

      <Modal
        open={modalOpen}
        title={activeSlot ? `Slot ${activeSlot}` : "Golpes"}
        onClose={closeModal}
      >
        <div className="mb-3 flex flex-wrap gap-2">
          {[
            ["all", "Todos"],
            ["basic", "Básicos"],
            ["intermediate", "Intermedios"],
          ].map(([id, label]) => (
            <Button
              key={id}
              variant={actionFilter === id ? "primary" : "secondary"}
              className="!min-h-touch text-xs"
              onClick={() => setActionFilter(id!)}
            >
              {label}
            </Button>
          ))}
        </div>
        <label className="mb-3 block text-sm">
          Buscar
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mt-1 min-h-touch w-full rounded-md border border-white/20 bg-black/30 px-3 text-base"
            placeholder="Nombre del golpe…"
          />
        </label>
        <ul className="flex flex-col gap-2">
          <li>
            <button
              type="button"
              className="flex min-h-touch w-full items-center justify-between rounded-md bg-white/5 px-3 py-3 text-left"
              onClick={() => assignSlot(null)}
            >
              <span className="font-semibold text-[var(--color-muted)]">
                Vaciar slot
              </span>
            </button>
          </li>
          {filtered.map((a) => (
            <ActionPickRow
              key={a.id}
              action={a}
              disabled={
                activeKey != null &&
                !canPlaceActionInSlot(plan, activeKey, a.id)
              }
              onPick={() => assignSlot(a.id)}
            />
          ))}
        </ul>
      </Modal>
    </section>
  );
}

function ActionPickRow({
  action,
  disabled,
  onPick,
}: {
  action: PrepActionOption;
  disabled: boolean;
  onPick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        className="flex min-h-touch w-full flex-col items-start gap-0.5 rounded-md bg-white/5 px-3 py-3 text-left disabled:opacity-40"
        onClick={onPick}
        data-testid={`pick-${action.id}`}
      >
        <span className="flex w-full items-center justify-between gap-2">
          <span className="font-semibold">{action.label}</span>
          <span className="text-xs uppercase text-[var(--color-muted)]">
            {disabled ? "en plan" : "learned"}
          </span>
        </span>
        <span className="text-xs text-[var(--color-muted)]" data-testid={`formula-${action.id}`}>
          {action.formula}
          {action.damage != null
            ? ` · dmg ${action.damage} / ene ${action.energy}`
            : ` · ene ${action.energy}`}
        </span>
      </button>
    </li>
  );
}
