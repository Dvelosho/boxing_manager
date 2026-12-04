import { useEffect, useState } from "react";
import {
  availableCombos,
  getCombo,
} from "@boxing-manager/sim-core/combos";
import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "@boxing-manager/sim-core/unlocks";
import { canPlaceActionInSlot } from "@boxing-manager/sim-core/preparation";
import type { RoundPlanSlotKey } from "@boxing-manager/sim-core/types";
import {
  assignAiTactics,
  TACTIC_IDS,
  tacticBlurb,
  tacticLabel,
} from "@boxing-manager/sim-core/tactics";
import { estimateWinProbability } from "@boxing-manager/sim-core/winProbability";
import type { TacticId } from "@boxing-manager/sim-core/types";
import {
  DEFENSE_SLOT_KEYS,
  OFFENSE_SLOT_KEYS,
} from "@boxing-manager/sim-core/types";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { usePreparation } from "../../hooks/usePreparation";
import {
  actionLabel,
  prepActionsByKind,
  type PrepActionOption,
} from "../../data/prepActions";
import {
  emptyRoundPlan,
  isSlotInteractive,
  usePreparationStore,
  type ConfirmedPreparation,
  type PrepFighterCard,
} from "../../stores/preparationStore";
import { CREATE_GUARDS } from "../../data/boxerCreate";
import {
  prepRoundTintBackground,
  prepRoundTintToken,
} from "../../data/prepRoundTint";

const TACTIC_LABELS: Record<TacticId, string> = {
  ofensiva: tacticLabel("ofensiva"),
  normal: tacticLabel("normal"),
  defensiva: tacticLabel("defensiva"),
};

const TACTIC_BLURBS: Record<TacticId, string> = {
  ofensiva: tacticBlurb("ofensiva"),
  normal: tacticBlurb("normal"),
  defensiva: tacticBlurb("defensiva"),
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

const GUARD_BLURBS: Record<string, string> = {
  alta: "Cubre cabeza · más mitigación, menos visión",
  philly_shell: "Shell clásico · cabeza y cuerpo, visión media",
  peek_a_boo: "Manos altas agresivas · mucha cobertura de cabeza",
  cruzada: "Brazos cruzados · cobertura de cabeza equilibrada",
  media: "Cabeza y cuerpo",
  baja: "Cubre cuerpo · más visión",
  flexible: "Equilibrada",
  larga: "Alcance / visión",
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

function OptionGrid({
  label,
  options,
  value,
  labels,
  blurbs,
  onPick,
  locked,
  lockedSuffix = "fija (tutorial)",
  testId,
}: {
  label: string;
  options: string[];
  value: string;
  labels: Record<string, string>;
  blurbs: Record<string, string>;
  onPick: (id: string) => void;
  locked?: boolean;
  lockedSuffix?: string;
  testId?: string;
}) {
  return (
    <div data-testid={testId}>
      <p className="mb-2 text-xs uppercase tracking-wide text-[var(--color-muted)]">
        {label}
        {locked ? ` · ${lockedSuffix}` : ""}
      </p>
      <div className="grid grid-cols-2 gap-2">
        {options.map((id) => {
          const selected = id === value;
          return (
            <button
              key={id}
              type="button"
              disabled={locked && !selected}
              onClick={() => onPick(id)}
              className={`min-h-touch rounded-md border px-3 py-2 text-left ${
                selected
                  ? "border-brand bg-brand/20"
                  : "border-white/15 bg-black/20"
              } ${locked && !selected ? "opacity-40" : ""}`}
              data-testid={`${testId}-${id}`}
            >
              <span className="block text-sm font-semibold">
                {labelOf(labels, id)}
              </span>
              <span className="mt-0.5 block text-[10px] leading-snug text-[var(--color-muted)]">
                {blurbs[id] ?? ""}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function FighterStrip({
  fighter,
  side,
  styleEditable,
  hideStyle,
  onStylePrev,
  onStyleNext,
}: {
  fighter: PrepFighterCard;
  side: "player" | "rival";
  styleEditable?: boolean;
  hideStyle?: boolean;
  onStylePrev?: () => void;
  onStyleNext?: () => void;
}) {
  const multiStyle = fighter.availableStyles.length > 1;
  return (
    <div className="flex gap-3" data-testid={`${side}-ficha`}>
      <FighterPlaceholder name={fighter.name} side={side} />
      <div className="min-w-0 flex-1">
        <div className="font-display text-lg leading-tight">{fighter.name}</div>
        {!hideStyle &&
          (styleEditable && multiStyle ? (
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
          ))}
        <div className="mt-2 space-y-0.5">
          <StatRow label="Fuerza" value={fighter.fuerza} />
          <StatRow label="Agilidad" value={fighter.agilidad} />
          <StatRow label="Vitalidad" value={fighter.vitalidad} />
        </div>
      </div>
    </div>
  );
}

function SlotButton({
  label,
  value,
  locked,
  onClick,
  testId,
  ariaLabel,
}: {
  label: string;
  value: string | null;
  locked?: boolean;
  onClick: () => void;
  testId?: string;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      disabled={locked}
      className="flex h-[72px] w-[64px] shrink-0 flex-col items-center justify-center rounded-md border border-white/15 bg-white/5 text-xs font-semibold active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
      onClick={onClick}
      aria-label={ariaLabel}
      data-testid={testId}
    >
      <span className="text-[10px] text-[var(--color-muted)]">{label}</span>
      <span className="mt-1 max-w-full truncate px-1 capitalize">
        {locked ? "Bloq." : value ? actionLabel(value) : "—"}
      </span>
    </button>
  );
}

/** Mobile fight-prep ficha: dual profiles + per-round tactic/guard + 4+2+combo. */
export function RoundPreparation({ onConfirm }: Props) {
  const {
    plan,
    round,
    totalRounds,
    modalOpen,
    activeSlot,
    cycleStyle,
    openSlotModal,
    closeModal,
    assignSlot,
    goNextRound,
    goPrevRound,
    confirm,
  } = usePreparation((confirmed) => onConfirm?.(confirmed));
  const patchCurrentPlan = usePreparationStore((s) => s.patchCurrentPlan);
  const openComboModal = usePreparationStore((s) => s.openComboModal);
  const activeSlotKind = usePreparationStore((s) => s.activeSlotKind);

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
  const plansByRound = usePreparationStore((s) => s.plansByRound);
  const [tipOpen, setTipOpen] = useState(false);

  useEffect(() => {
    if (!tutorial?.introHint && !tutorial?.tacticHint) {
      setTipOpen(false);
      return;
    }
    setTipOpen(true);
  }, [tutorial?.fightIndex, tutorial?.introHint, tutorial?.tacticHint]);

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
    combosSkill: player.combosSkill,
    learnedCombos: player.learnedCombos,
  });

  const guardAllow = new Set(CREATE_GUARDS.map((g) => g.id));
  const guardOptions = player.learnedGuards.filter((id) =>
    guardAllow.has(id as (typeof CREATE_GUARDS)[number]["id"]),
  );
  const guardList =
    guardOptions.length > 0 ? guardOptions : player.learnedGuards;

  const playerPlans = Array.from({ length: totalRounds }, (_, i) => {
    const p = plansByRound[String(i + 1)];
    return p
      ? { ...p, postura: "orthodox" as const }
      : emptyRoundPlan();
  });
  const rivalPlans = assignAiTactics(
    Array.from({ length: totalRounds }, () =>
      emptyRoundPlan("orthodox", rival.learnedGuards[0] ?? "alta"),
    ),
    rival.style,
  );
  const winPreview = estimateWinProbability(
    {
      fuerza: player.fuerza,
      agilidad: player.agilidad,
      vitalidad: player.vitalidad,
      skills: player.skills,
      style: player.style,
      plans: playerPlans,
    },
    {
      fuerza: rival.fuerza,
      agilidad: rival.agilidad,
      vitalidad: rival.vitalidad,
      skills: rival.skills,
      style: rival.style,
      plans: rivalPlans,
    },
  );

  const pickerKind =
    activeSlotKind === "defense"
      ? "defense"
      : activeSlotKind === "offense"
        ? "offense"
        : null;

  const filteredMoves = (pickerKind ? prepActionsByKind(pickerKind) : []).filter(
    (a) => {
      if (tutorial?.visibleMoveIds && pickerKind === "offense") {
        if (!tutorial.visibleMoveIds.includes(a.id)) return false;
      }
      if (actionFilter !== "all" && a.tier !== actionFilter) return false;
      if (search && !a.label.toLowerCase().includes(search.toLowerCase())) {
        return false;
      }
      if (tutorial?.visibleMoveIds && pickerKind === "offense") return true;
      const unlock = actionUnlock(a.id, profile, player.skills);
      return unlock.status === "learned";
    },
  );

  const unlockedCombos = availableCombos({
    skills: player.skills,
    combosSkill: player.combosSkill,
    learnedCombos: player.learnedCombos,
    style: player.style,
  });

  const activeKey =
    activeSlot != null
      ? (["slot1", "slot2", "slot3", "slot4", "slot5", "slot6", "slot7"][
          activeSlot - 1
        ] as RoundPlanSlotKey)
      : null;

  const eventLabel = eventType === "friendly" ? "Amistoso" : "Ranking";
  const comboEnabled = !tutorial || tutorial.comboSlotEnabled;
  const comboName = plan.combo
    ? (getCombo(plan.combo)?.name ?? plan.combo)
    : null;
  const tipBody = tutorial
    ? [tutorial.introHint, tutorial.tacticHint].filter(Boolean).join(" ")
    : "";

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

      {tutorial?.tacticHint && (
        <aside
          className="rounded-md border border-teal-400/30 bg-teal-500/10 p-3 text-sm"
          data-testid="tutorial-tactic-hint"
        >
          {tutorial.tacticHint}
        </aside>
      )}

      {tutorial?.guardStanceHint && (
        <aside
          className="rounded-md border border-sky-400/30 bg-sky-500/10 p-3 text-sm"
          data-testid="tutorial-guard-stance-hint"
        >
          {tutorial.guardStanceHint}
        </aside>
      )}

      {tutorial?.comboHint && (
        <aside
          className="rounded-md border border-emerald-400/30 bg-emerald-500/10 p-3 text-sm"
          data-testid="tutorial-combo-hint"
        >
          {tutorial.comboHint}
        </aside>
      )}

      <FighterStrip
        fighter={player}
        side="player"
        hideStyle={Boolean(tutorial)}
        styleEditable={!tutorial}
        onStylePrev={() =>
          cycleStyle(-1, player.availableStyles, player.style)
        }
        onStyleNext={() =>
          cycleStyle(1, player.availableStyles, player.style)
        }
      />

      <div className="border-t border-white/10 pt-4">
        <FighterStrip fighter={rival} side="rival" hideStyle={Boolean(tutorial)} />
      </div>

      <div
        className="-mx-1 flex flex-col gap-4 rounded-md px-2 py-3 transition-[background-color] duration-200"
        style={{ backgroundColor: prepRoundTintBackground(round) }}
        data-testid="round-tint-panel"
        data-round={round}
        data-round-tint={prepRoundTintToken(round)}
      >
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

        <div className="flex flex-col gap-4">
          <OptionGrid
            label="Táctica"
            options={[...TACTIC_IDS]}
            value={
              tutorial?.lockTactic
                ? (tutorial.fixedTactic ?? "defensiva")
                : (plan.tactica ?? "normal")
            }
            labels={TACTIC_LABELS}
            blurbs={TACTIC_BLURBS}
            locked={Boolean(tutorial?.lockTactic)}
            lockedSuffix={tutorialConfig.copy.unlockLaterHint}
            onPick={(id) =>
              patchCurrentPlan({
                tactica: id as TacticId,
                postura: "orthodox",
              })
            }
            testId="tactic-picker"
          />
          <OptionGrid
            label="Guardia"
            options={guardList}
            value={plan.guardia}
            labels={GUARD_LABELS}
            blurbs={GUARD_BLURBS}
            locked={Boolean(tutorial?.lockStanceGuard)}
            onPick={(id) => patchCurrentPlan({ guardia: id })}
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
            Ofensivos
          </h2>
          <p className="mb-2 text-xs text-[var(--color-muted)]">
            4 slots de golpes aprendidos. Cada movimiento como máximo una vez.
          </p>
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            data-testid="offense-slots"
          >
            {OFFENSE_SLOT_KEYS.map((key, i) => {
              const n = i + 1;
              const locked = !isSlotInteractive(key, tutorial);
              return (
                <SlotButton
                  key={key}
                  label={`O${n}`}
                  value={plan[key]}
                  locked={locked}
                  onClick={() => openSlotModal(n, "offense")}
                  ariaLabel={`Elegir golpe ofensivo slot ${n}`}
                  testId={
                    locked ? `slot-locked-offense-${n}` : `offense-slot-${n}`
                  }
                />
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="mb-2 font-display text-base tracking-wide">
            Defensivos
          </h2>
          <p className="mb-2 text-xs text-[var(--color-muted)]">
            2 slots de evasión / clinch / juego de pies aprendidos.
          </p>
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            data-testid="defense-slots"
          >
            {DEFENSE_SLOT_KEYS.map((key, i) => {
              const n = i + 1;
              const slotNumber = 5 + i;
              const locked = !isSlotInteractive(key, tutorial);
              return (
                <SlotButton
                  key={key}
                  label={`D${n}`}
                  value={plan[key]}
                  locked={locked}
                  onClick={() => openSlotModal(slotNumber, "defense")}
                  ariaLabel={`Elegir movimiento defensivo slot ${n}`}
                  testId={
                    locked ? `slot-locked-defense-${n}` : `defense-slot-${n}`
                  }
                />
              );
            })}
          </div>
        </div>

        <div>
          <h2 className="mb-2 font-display text-base tracking-wide">Combo</h2>
          <p className="mb-2 text-xs text-[var(--color-muted)]">
            Elige un combo desbloqueado (no se arma a mano).
          </p>
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            data-testid="combo-slot-row"
          >
            <button
              type="button"
              disabled={!comboEnabled}
              className="flex h-[72px] min-w-[88px] shrink-0 flex-col items-center justify-center rounded-md border border-dashed border-amber-300/50 bg-amber-500/10 px-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-45"
              onClick={() => openComboModal()}
              aria-label="Elegir combo"
              data-testid="combo-slot"
            >
              <span className="text-[10px] text-amber-200/80">Combo</span>
              <span className="mt-1 max-w-full truncate px-1 text-[10px]">
                {!comboEnabled
                  ? "Bloq."
                  : comboName
                    ? comboName
                    : unlockedCombos.length === 0
                      ? "Sin combos"
                      : "—"}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="fixed bottom-nav left-0 right-0 z-30 border-t border-white/10 bg-[var(--color-surface)] p-3 lg:static lg:border-0 lg:bg-transparent lg:p-0">
        <p
          className="mb-2 text-center text-sm text-[var(--color-muted)]"
          data-testid="win-percent-preview"
        >
          Victoria estimada:{" "}
          <span className="font-semibold text-white">
            {winPreview.winPercent.toFixed(0)}%
          </span>
        </p>
        <Button
          className="h-16 w-full !min-h-[64px] text-base"
          onClick={confirm}
        >
          Confirmar pelea
        </Button>
      </div>

      {tutorial && tipBody && (
        <Modal
          open={tipOpen}
          title={`Tutorial · pelea ${tutorial.fightIndex}`}
          onClose={() => setTipOpen(false)}
        >
          <p className="text-sm leading-relaxed" data-testid="tutorial-prep-popup">
            {tipBody}
          </p>
          <Button
            className="mt-4 w-full"
            onClick={() => setTipOpen(false)}
            data-testid="tutorial-prep-popup-ok"
          >
            Entendido
          </Button>
        </Modal>
      )}

      <Modal
        open={modalOpen}
        title={
          activeSlotKind === "combo"
            ? "Combo"
            : activeSlotKind === "defense"
              ? activeSlot
                ? `Defensa ${activeSlot - 4}`
                : "Defensa"
              : activeSlot
                ? `Ofensa ${activeSlot}`
                : "Golpes"
        }
        onClose={closeModal}
      >
        {activeSlotKind !== "combo" && (
          <>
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
          </>
        )}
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
          {activeSlotKind === "combo"
            ? unlockedCombos.map((c) => (
                <li key={c.id}>
                  <button
                    type="button"
                    className="flex min-h-touch w-full flex-col items-start gap-0.5 rounded-md bg-white/5 px-3 py-3 text-left"
                    onClick={() => assignSlot(c.id)}
                    data-testid={`pick-combo-${c.id}`}
                  >
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-xs text-[var(--color-muted)]">
                      {c.punches.map(actionLabel).join(" → ")}
                    </span>
                  </button>
                </li>
              ))
            : filteredMoves.map((a) => (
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
        <span
          className="text-xs text-[var(--color-muted)]"
          data-testid={`formula-${action.id}`}
        >
          {action.formula}
          {action.damage != null
            ? ` · dmg ${action.damage} / ene ${action.energy}`
            : ` · ene ${action.energy}`}
        </span>
      </button>
    </li>
  );
}
