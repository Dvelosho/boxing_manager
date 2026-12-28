import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import {
  availableCombos,
  getCombo,
} from "@boxing-manager/sim-core/combos";
import { useManagerStore } from "../../stores/managerStore";
import { capturePresetFromPlans } from "../../stores/preparationStore";
import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "@boxing-manager/sim-core/unlocks";
import { canPlaceActionInSlot } from "@boxing-manager/sim-core/preparation";
import type { RoundPlan, RoundPlanSlotKey } from "@boxing-manager/sim-core/types";
import {
  assignAiTactics,
  TACTIC_IDS,
  tacticBlurb,
  tacticLabel,
} from "@boxing-manager/sim-core/tactics";
import {
  resolveOffensePercents,
  summarizeRoundPercents,
  type SlotPctPreset,
} from "@boxing-manager/sim-core/slotPercents";
import {
  guardStyleTip,
  recommendedGuardsAgainst,
} from "@boxing-manager/sim-core/guardStyleMatchups";
import { estimateWinProbability } from "@boxing-manager/sim-core/winProbability";
import type { TacticId } from "@boxing-manager/sim-core/types";
import {
  DEFENSE_SLOT_KEYS,
  OFFENSE_SLOT_KEYS,
  ROUND_PLAN_SLOT_KEYS,
} from "@boxing-manager/sim-core/types";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { actionPreview } from "@boxing-manager/sim-core/actionPreview";
import { distanceRangeLabel } from "../../data/distanceLabels";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";
import { BoxerFacePortrait } from "../boxers/BoxerFacePortrait";
import { usePreparation } from "../../hooks/usePreparation";
import {
  actionLabel,
  prepActionsByKind,
  type PrepActionOption,
} from "../../data/prepActions";
import {
  findSilhouette,
  layerPositionStyle,
  normalizeGymLogo,
  type GymLogoSpec,
} from "../../data/gymLogo";
import {
  emptyRoundPlan,
  isSlotInteractive,
  roundMovesDiffer,
  usePreparationStore,
  type ConfirmedPreparation,
  type PrepFighterCard,
  type PrepTutorialOpts,
} from "../../stores/preparationStore";
import { CREATE_GUARDS, styleDisplayLabel } from "../../data/boxerCreate";
import {
  prepRoundTintBackground,
  prepRoundTintToken,
} from "../../data/prepRoundTint";
import {
  counterTactic,
  tutorialRecommendedGuard,
} from "../../data/tutorialFlow";
import {
  GUARD_TONES,
  GuardLessonGuide,
  TACTIC_TONES,
  TacticCycleGuide,
} from "./TutorialPrepGuides";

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

type Props = {
  onConfirm?: (confirmed: ConfirmedPreparation) => void;
  /** Overrides the confirm button. Quick battle uses Listo. */
  confirmLabel?: string;
  /** Locks confirm after the player is ready and waiting for the rival. */
  confirmDisabled?: boolean;
  /** Quick battle hides the per-move percentage controls. */
  showPercents?: boolean;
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

type RoundEditStep = "pick" | "review" | "done";

/** Guided per-round edit (tutorial fight 1): fill round 1, then change another round. */
function roundEditStep(
  plansByRound: Record<string, RoundPlan>,
  tutorial: PrepTutorialOpts,
  someRoundOwn: boolean,
): RoundEditStep {
  const base = plansByRound["1"];
  const activeKeys = [
    ...OFFENSE_SLOT_KEYS.slice(0, tutorial.activeOffenseSlots),
    ...DEFENSE_SLOT_KEYS.slice(0, tutorial.activeDefenseSlots),
  ];
  if (!base || activeKeys.some((k) => !base[k])) return "pick";
  return someRoundOwn ? "done" : "review";
}

const ROUND_EDIT_COPY: Record<RoundEditStep, string> = {
  pick: tutorialConfig.copy.roundEditStepPick,
  review: tutorialConfig.copy.roundEditStepReview,
  done: tutorialConfig.copy.roundEditStepDone,
};

function labelOf(map: Record<string, string>, id: string): string {
  return map[id] ?? id;
}

/** Compact gym crest; empty / invalid logos render nothing. */
function PrepGymLogoBadge({
  logo,
  testId,
}: {
  logo?: GymLogoSpec | null;
  testId: string;
}) {
  if (!logo) return null;
  const spec = normalizeGymLogo(logo);
  const hasLayer = spec.layers.some((layer) => {
    if (layer.imageUrl) return true;
    const sil = findSilhouette(layer.sourceId);
    return Boolean(sil && sil.paths.length > 0);
  });
  if (!hasLayer) return null;
  return (
    <div
      className="absolute -bottom-1 -right-1 h-9 w-9 overflow-hidden rounded-full border border-white/30 bg-black/70 shadow"
      data-testid={testId}
      aria-hidden
    >
      <div className="relative h-full w-full">
        {spec.layers.map((layer, i) => {
          const sil = findSilhouette(layer.sourceId);
          const pos = layerPositionStyle(layer);
          if (!layer.imageUrl && !(sil && sil.paths.length > 0)) return null;
          return (
            <div
              key={i}
              className="pointer-events-none absolute h-[90%] w-[90%]"
              style={{
                left: pos.left,
                top: pos.top,
                transform: pos.transform,
              }}
            >
              {layer.imageUrl ? (
                <img
                  src={layer.imageUrl}
                  alt=""
                  className="h-full w-full object-contain"
                  draggable={false}
                />
              ) : (
                <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden>
                  {sil!.paths.map((d, pi) => (
                    <path key={pi} d={d} fill={layer.color || "#fff"} />
                  ))}
                </svg>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CollapsiblePrepSection({
  id,
  title,
  summary,
  open,
  onToggle,
  children,
}: {
  id: string;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const panelId = `${useId()}-panel`;
  return (
    <section
      className={`rounded-md border ${
        open ? "border-brand/50 bg-white/5" : "border-white/10 bg-white/[0.03]"
      }`}
      data-testid={`${id}-section`}
    >
      <h3>
        <button
          type="button"
          className="flex min-h-touch w-full items-center gap-3 px-3 text-left"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
          data-testid={`${id}-toggle`}
        >
          <span className="font-display text-sm">{title}</span>
          <span className="ml-auto truncate text-xs text-[var(--color-muted)]">
            {summary}
          </span>
          <span
            className={`shrink-0 text-xs transition-transform ${open ? "rotate-180" : ""}`}
            aria-hidden
          >
            ▾
          </span>
        </button>
      </h3>
      {open && (
        <div id={panelId} className="px-3 pb-3" data-testid={`${id}-panel`}>
          {children}
        </div>
      )}
    </section>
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
  hideLabel,
  tones,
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
  hideLabel?: boolean;
  tones?: Record<string, { border: string; background: string }>;
}) {
  return (
    <div data-testid={testId}>
      {!hideLabel && (
        <p className="mb-2 text-xs uppercase tracking-wide text-[var(--color-muted)]">
          {label}
          {locked ? ` · ${lockedSuffix}` : ""}
        </p>
      )}
      {hideLabel && locked && (
        <p className="mb-2 text-xs text-[var(--color-muted)]">
          {lockedSuffix}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        {options.map((id) => {
          const selected = id === value;
          const tone = tones?.[id];
          return (
            <button
              key={id}
              type="button"
              disabled={locked && !selected}
              onClick={() => onPick(id)}
              className={`min-h-touch rounded-md border px-3 py-2 text-left ${
                tone
                  ? ""
                  : selected
                    ? "border-brand bg-brand/20"
                    : "border-white/15 bg-black/20"
              } ${locked && !selected ? "opacity-40" : ""}`}
              style={
                tone
                  ? {
                      borderColor: tone.border,
                      background: selected ? tone.background : "rgba(0,0,0,0.2)",
                      boxShadow: selected ? `inset 0 0 0 1px ${tone.border}` : undefined,
                    }
                  : undefined
              }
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
  hideStyle,
}: {
  fighter: PrepFighterCard;
  side: "player" | "rival";
  hideStyle?: boolean;
}) {
  return (
    <div className="flex gap-3" data-testid={`${side}-ficha`}>
      <div
        className="relative w-[88px] shrink-0"
        data-testid={`${side}-portrait`}
      >
        <BoxerFacePortrait
          face={fighter.face}
          faceId={fighter.faceId}
          boxerId={fighter.id}
          size="thumb"
          className="mx-0 w-full"
          testId={`${side}-face`}
        />
        <PrepGymLogoBadge
          logo={fighter.gymLogo}
          testId={`${side}-gym-logo`}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="font-display text-lg leading-tight">{fighter.name}</div>
        {!hideStyle && (
          <p className="mt-0.5 text-sm text-[var(--color-muted)]">
            Estilo:{" "}
            <span className="text-white">
              {styleDisplayLabel(fighter.style)}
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
  const preview = value ? actionPreview(value) : null;
  return (
    <button
      type="button"
      disabled={locked}
      className="flex min-h-[88px] w-[76px] shrink-0 flex-col items-center justify-center rounded-md border border-white/15 bg-white/5 px-1 py-1.5 text-xs font-semibold active:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
      onClick={onClick}
      aria-label={ariaLabel}
      data-testid={testId}
    >
      <span className="text-[10px] text-[var(--color-muted)]">{label}</span>
      <span className="mt-1 max-w-full truncate px-0.5 capitalize">
        {locked ? "Bloq." : value ? actionLabel(value) : "—"}
      </span>
      {!locked && preview && (
        <span
          className="mt-1 text-[9px] font-normal leading-tight text-[var(--color-muted)]"
          data-testid={`${testId}-stats`}
        >
          {preview.damage != null ? `Daño ${preview.damage}` : "Defensa"}
          <br />
          Energía {preview.energy}
          <br />
          <span data-testid={`${testId}-distance`}>
            {distanceRangeLabel(preview.validDistances)}
          </span>
        </span>
      )}
    </button>
  );
}

function PercentSlider({
  label,
  value,
  disabled,
  onChange,
  testId,
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (v: number) => void;
  testId: string;
}) {
  return (
    <label
      className="flex min-w-[76px] flex-1 flex-col gap-1 text-[10px] text-[var(--color-muted)]"
      data-testid={testId}
    >
      <span className="flex items-center justify-between gap-1">
        <span className="truncate">{label}</span>
        <span className="font-semibold tabular-nums text-white">{value}%</span>
      </span>
      <input
        type="range"
        min={value > 0 ? 10 : 0}
        max={100}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-8 w-full accent-[var(--color-brand,theme(colors.amber.400))] disabled:opacity-40"
        aria-label={`Porcentaje ${label}`}
      />
    </label>
  );
}

/** Mobile fight-prep ficha: dual profiles + per-round tactic/guard + 4+2+combo. */
export function RoundPreparation({
  onConfirm,
  confirmLabel,
  confirmDisabled = false,
  showPercents = true,
}: Props) {
  const {
    plan,
    round,
    totalRounds,
    modalOpen,
    activeSlot,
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
  const setSlotPercent = usePreparationStore((s) => s.setSlotPercent);
  const applyPercentPreset = usePreparationStore((s) => s.applyPercentPreset);
  const copyPercentsFromPreviousRound = usePreparationStore(
    (s) => s.copyPercentsFromPreviousRound,
  );
  const tutorial = usePreparationStore((s) => s.tutorial);
  const plansByRound = usePreparationStore((s) => s.plansByRound);
  const customRounds = usePreparationStore((s) => s.customRounds);
  const setRound = usePreparationStore((s) => s.setRound);
  const copyMovesToAllRounds = usePreparationStore((s) => s.copyMovesToAllRounds);
  const resetRoundToFirst = usePreparationStore((s) => s.resetRoundToFirst);
  const setAvailablePresets = usePreparationStore((s) => s.setAvailablePresets);
  const updateBoxer = useManagerStore((s) => s.updateBoxer);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const [tacticOpen, setTacticOpen] = useState(true);
  const [guardOpen, setGuardOpen] = useState(true);
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const collapsedGuardFor = useRef<number | null>(null);
  useEffect(() => {
    if (tutorial?.popupBody) setOrdersOpen(true);
  }, [tutorial?.popupBody]);
  useEffect(() => {
    if (!tutorial?.collapseGuard) return;
    if (collapsedGuardFor.current === tutorial.fightIndex) return;
    collapsedGuardFor.current = tutorial.fightIndex;
    setGuardOpen(false);
  }, [tutorial?.collapseGuard, tutorial?.fightIndex]);

  const MAX_PRESETS = 3;

  function saveCurrentAsPreset() {
    const boxer = getBoxer(player.id);
    if (!boxer || boxer.isRival) {
      setPresetNotice("No se puede guardar el preset de este boxeador.");
      return;
    }
    const existing = boxer.movePresets ?? [];
    if (existing.length >= MAX_PRESETS) {
      setPresetNotice(`Máximo ${MAX_PRESETS} presets. Borra uno en el perfil.`);
      return;
    }
    const id = `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    const name = `Prep ${String.fromCharCode(65 + existing.length)}`;
    const preset = capturePresetFromPlans({
      id,
      name,
      plansByRound,
      customRounds,
    });
    const next = [...existing, preset].slice(0, MAX_PRESETS);
    updateBoxer(boxer.id, {
      movePresets: next,
      primaryMovePresetId: boxer.primaryMovePresetId ?? id,
    });
    setAvailablePresets(next);
    setPresetNotice(`Preset «${name}» guardado (incluye cambios por round).`);
  }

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

  const guardAllow = new Set(
    tutorial?.guardIds?.length
      ? tutorial.guardIds
      : CREATE_GUARDS.map((g) => g.id),
  );
  const guardOptions = player.learnedGuards.filter((id) => guardAllow.has(id));
  const guardList =
    guardOptions.length > 0 ? guardOptions : player.learnedGuards;

  const playerPlans = Array.from({ length: totalRounds }, (_, i) => {
    const p = plansByRound[String(i + 1)];
    return p
      ? { ...p, postura: "orthodox" as const }
      : emptyRoundPlan();
  });
  const rivalPlans = (() => {
    const forced = tutorial?.rivalPlans;
    if (forced && Object.keys(forced).length > 0) {
      return Array.from({ length: totalRounds }, (_, i) => {
        const fromForced = forced[String(i + 1)];
        return fromForced
          ? { ...fromForced, postura: fromForced.postura ?? "orthodox" }
          : emptyRoundPlan("orthodox", rival.learnedGuards[0] ?? "alta");
      });
    }
    return assignAiTactics(
      Array.from({ length: totalRounds }, () =>
        emptyRoundPlan("orthodox", rival.learnedGuards[0] ?? "alta"),
      ),
      rival.style,
    );
  })();
  const previewPlayerStyle = tutorial?.tacticsOnlyPreview ? "" : player.style;
  const previewRivalStyle = tutorial?.tacticsOnlyPreview ? "" : rival.style;
  const previewFighter = {
    fuerza: player.fuerza,
    agilidad: player.agilidad,
    vitalidad: player.vitalidad,
    skills: player.skills,
  };
  const previewRival = {
    fuerza: rival.fuerza,
    agilidad: rival.agilidad,
    vitalidad: rival.vitalidad,
    skills: rival.skills,
  };
  const winPreview = estimateWinProbability(
    { ...previewFighter, style: previewPlayerStyle, plans: playerPlans },
    { ...previewRival, style: previewRivalStyle, plans: rivalPlans },
  );
  const lessonPlans =
    tutorial?.gateByWinPercent && tutorial.fightIndex === 1
      ? playerPlans.map((plan, i) => ({
          ...plan,
          tactica: counterTactic(rivalPlans[i]?.tactica),
        }))
      : tutorial?.gateByWinPercent && tutorial.fightIndex === 2
        ? playerPlans.map((plan) => ({
            ...plan,
            tactica: "defensiva" as const,
            guardia: tutorialRecommendedGuard(
              rival.style,
              player.learnedGuards,
            ),
          }))
        : null;
  const lessonWinPercent = lessonPlans
    ? estimateWinProbability(
        { ...previewFighter, style: previewPlayerStyle, plans: lessonPlans },
        { ...previewRival, style: previewRivalStyle, plans: rivalPlans },
      ).winPercent
    : null;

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
      if ((player.skills[a.id] ?? 0) > 0) return true;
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
  const roundOwn = (r: number) => r > 1 && Boolean(customRounds[String(r)]);
  const currentOwn = roundOwn(round);
  const roundNumbers = Array.from({ length: totalRounds }, (_, i) => i + 1);
  const guideStep = tutorial?.guidedRoundEdit
    ? roundEditStep(
        plansByRound,
        tutorial,
        roundNumbers.some((r) => roundOwn(r) && roundMovesDiffer(plansByRound, r)),
      )
    : null;
  const percentsEnabled =
    showPercents && (tutorial ? tutorial.percentsEnabled : true);
  const plansByRoundNow = usePreparationStore((s) => s.plansByRound);
  const requiredPlan = tutorial?.requiredPlan ?? null;
  const planReady = tutorial?.gateByWinPercent
    ? lessonWinPercent != null &&
      winPreview.winPercent + 0.05 >= lessonWinPercent
    : !requiredPlan ||
      Object.entries(requiredPlan).every(([key, need]) => {
        const roundPlan = plansByRoundNow[key];
        return (
          roundPlan?.tactica === need.tactica &&
          roundPlan?.guardia === need.guardia
        );
      });
  const defenseSlotCount = tutorial?.activeDefenseSlots ?? DEFENSE_SLOT_KEYS.length;
  const offensePct = resolveOffensePercents(plan);
  const roundSummary = summarizeRoundPercents(plan);
  const percentPresets: Array<{ id: SlotPctPreset; label: string }> = [
    { id: "equilibrado", label: "Equilibrado" },
    { id: "mas_dano", label: "Más daño" },
    { id: "economico", label: "Económico" },
  ];

  return (
    <section
      className="flex flex-col gap-5 pb-36"
      data-testid="round-preparation"
    >
      <Modal
        open={ordersOpen && Boolean(tutorial?.popupBody)}
        title="Órdenes"
        onClose={() => setOrdersOpen(false)}
      >
        <p className="text-sm leading-relaxed" data-testid="prep-orders-popup">
          {tutorial?.popupBody}
        </p>
        <Button
          className="mt-4 w-full"
          onClick={() => setOrdersOpen(false)}
          data-testid="prep-orders-ok"
        >
          Entendido
        </Button>
      </Modal>

      <header className="flex items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl leading-none">Preparación</h1>
          <p className="mt-1 text-xs uppercase tracking-wide text-[var(--color-muted)]">
            {eventLabel} · {totalRounds} rounds
            {tutorial ? ` · Tutorial pelea ${tutorial.fightIndex}` : ""}
          </p>
        </div>
      </header>

      {tutorial?.percentsHint && percentsEnabled && (
        <aside
          className="rounded-md border border-orange-400/30 bg-orange-500/10 p-3 text-sm"
          data-testid="tutorial-percents-hint"
        >
          {tutorial.percentsHint}
        </aside>
      )}

      {tutorial?.rivalPlanHint && (
        <aside
          className="rounded-md border border-sky-400/30 bg-sky-500/10 p-3 text-sm"
          data-testid="tutorial-rival-plan-hint"
        >
          {tutorial.rivalPlanHint}
        </aside>
      )}

      {tutorial?.fightIndex === 1 || tutorial?.fightIndex === 2 ? (
        <TacticCycleGuide rivalTactic={rivalPlans[round - 1]?.tactica} />
      ) : null}

      {tutorial?.fightIndex === 2 ? (
        <GuardLessonGuide
          rivalStyle={rival.style}
          learnedGuards={guardList}
        />
      ) : null}

      <FighterStrip
        fighter={player}
        side="player"
        hideStyle={Boolean(tutorial)}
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
            className={`touch-target flex min-w-[48px] items-center justify-center text-2xl font-bold disabled:opacity-30 ${
              guideStep === "review" && round === 1
                ? "animate-pulse rounded-md bg-amber-500/30"
                : ""
            }`}
            aria-label="Round siguiente"
            disabled={round >= totalRounds}
            onClick={goNextRound}
            data-testid="round-next"
          >
            ›
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <CollapsiblePrepSection
            id="tactic"
            title="Táctica"
            summary={labelOf(
              TACTIC_LABELS,
              tutorial?.lockTactic
                ? (tutorial.fixedTactic ?? "defensiva")
                : (plan.tactica ?? "normal"),
            )}
            open={tacticOpen}
            onToggle={() => setTacticOpen((v) => !v)}
          >
            <OptionGrid
              label="Táctica"
              hideLabel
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
              tones={TACTIC_TONES}
            />
          </CollapsiblePrepSection>
          <CollapsiblePrepSection
            id="guard"
            title="Guardia"
            summary={labelOf(GUARD_LABELS, plan.guardia)}
            open={guardOpen}
            onToggle={() => setGuardOpen((v) => !v)}
          >
            {!tutorial?.lockStanceGuard && rival.style ? (
              <p
                className="mb-2 text-xs text-[var(--color-muted)]"
                data-testid="guard-style-tip"
              >
                {guardStyleTip(rival.style)}
                {recommendedGuardsAgainst(rival.style).some((g) =>
                  guardList.includes(g),
                )
                  ? ""
                  : " (desbloquéala en entrenamiento si aún no la tienes)."}
              </p>
            ) : null}
            <OptionGrid
              label="Guardia"
              hideLabel
              options={guardList}
              value={plan.guardia}
              labels={GUARD_LABELS}
              blurbs={GUARD_BLURBS}
              locked={Boolean(tutorial?.lockStanceGuard)}
              lockedSuffix={
                tutorial?.fightIndex === 1
                  ? "fija en esta pelea · la guardia se enseña en la pelea 2"
                  : "fija (tutorial)"
              }
              onPick={(id) => patchCurrentPlan({ guardia: id })}
              testId="guard-picker"
              tones={tutorial?.fightIndex === 2 ? GUARD_TONES : undefined}
            />
          </CollapsiblePrepSection>
        </div>

        {!tutorial?.lockMoves && (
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
            onClick={saveCurrentAsPreset}
            data-testid="save-prep-preset"
          >
            Guardar plan como preset
          </Button>
          <Button
            variant="secondary"
            className="!min-h-touch text-xs"
            onClick={clearMoveSlots}
            data-testid="clear-slots"
          >
            Reiniciar a vacío
          </Button>
        </div>
        )}
        {presetNotice && (
          <p className="text-xs text-brand-light" role="status" data-testid="prep-preset-notice">
            {presetNotice}
          </p>
        )}

        {percentsEnabled && (
          <div
            className="flex flex-col gap-2"
            data-testid="percent-round-controls"
          >
            <div className="flex flex-wrap gap-2">
              {percentPresets.map((p) => (
                <Button
                  key={p.id}
                  variant="secondary"
                  className="!min-h-touch text-xs"
                  onClick={() => applyPercentPreset(p.id)}
                  data-testid={`percent-preset-${p.id}`}
                >
                  {p.label}
                </Button>
              ))}
              <Button
                variant="secondary"
                className="!min-h-touch text-xs"
                disabled={round <= 1}
                onClick={copyPercentsFromPreviousRound}
                data-testid="copy-percents-prev-round"
              >
                Copiar porcentajes previos
              </Button>
            </div>
            <p
              className="text-xs text-[var(--color-muted)]"
              data-testid="round-energy-summary"
            >
              Resumen del round: daño esperado{" "}
              <span className="font-semibold text-white">
                {roundSummary.expectedDamage}
              </span>
              {" · "}
              costo energético estimado{" "}
              <span className="font-semibold text-white">
                {roundSummary.expectedEnergy}
              </span>
            </p>
          </div>
        )}

        {guideStep && (
          <aside
            className="rounded-md border border-amber-400/40 bg-amber-500/15 p-3 text-sm"
            data-testid="tutorial-round-edit-guide"
            data-step={guideStep}
            role="status"
          >
            {ROUND_EDIT_COPY[guideStep]}
          </aside>
        )}

        <div className="flex flex-col gap-2" data-testid="round-moves-panel">
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            role="group"
            aria-label="Rounds"
            data-testid="round-chips"
          >
            {roundNumbers.map((r) => {
              const own = roundOwn(r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRound(r)}
                  aria-pressed={r === round}
                  className={`flex min-h-touch min-w-[64px] shrink-0 flex-col items-center justify-center rounded-md border px-2 py-1 text-xs ${
                    r === round
                      ? "border-brand bg-brand/20"
                      : "border-white/15 bg-black/20"
                  } ${guideStep === "review" && r === 2 && round === 1 ? "animate-pulse border-amber-400" : ""}`}
                  data-testid={`round-chip-${r}`}
                  data-own={own ? "true" : "false"}
                >
                  <span className="font-display text-sm">R{r}</span>
                  <span
                    className={`text-[10px] ${own ? "text-amber-200" : "text-[var(--color-muted)]"}`}
                    style={
                      tutorial?.fightIndex === 1 || tutorial?.fightIndex === 2
                        ? {
                            color:
                              TACTIC_TONES[
                                plansByRound[String(r)]?.tactica ?? "normal"
                              ]?.border,
                          }
                        : undefined
                    }
                  >
                    {tutorial?.fightIndex === 1 || tutorial?.fightIndex === 2
                      ? (TACTIC_TONES[
                          plansByRound[String(r)]?.tactica ?? "normal"
                        ]?.label ?? "Normal")
                      : r === 1
                        ? "Base"
                        : own
                          ? "Propio"
                          : "Igual a R1"}
                  </span>
                </button>
              );
            })}
          </div>
          <p
            className="text-xs text-[var(--color-muted)]"
            data-testid="round-moves-status"
          >
            {tutorial?.fightIndex === 1
              ? `Round ${round}: elige la táctica de este round.`
              : round === 1
                ? totalRounds > 1
                  ? "Los golpes del round 1 se copian a los rounds que no edites por separado."
                  : "Elige los golpes de este round."
                : currentOwn
                  ? `El round ${round} tiene sus propios golpes.`
                  : `El round ${round} usa los golpes del round 1. Si cambias uno aquí, solo cambia este round.`}
          </p>
          {totalRounds > 1 && !tutorial?.lockMoves && (
            <div className="flex flex-wrap gap-2">
              {currentOwn && (
                <Button
                  variant="secondary"
                  className="!min-h-touch text-xs"
                  onClick={resetRoundToFirst}
                  data-testid="reset-round-to-first"
                >
                  Igualar al round 1
                </Button>
              )}
              <Button
                variant="secondary"
                className="!min-h-touch text-xs"
                onClick={copyMovesToAllRounds}
                data-testid="copy-moves-all-rounds"
              >
                Copiar golpes a todos los rounds
              </Button>
            </div>
          )}
        </div>

        {!tutorial?.lockMoves && (
        <>
        <div>
          <h2 className="mb-2 font-display text-base tracking-wide">
            Ofensivos
          </h2>
          <p className="mb-2 text-xs text-[var(--color-muted)]">
            4 slots de golpes aprendidos. Cada movimiento como máximo una vez.
            {percentsEnabled
              ? " Los % suman 100 y marcan la frecuencia de cada golpe."
              : ""}{" "}
            Cada round empieza a distancia media. Un golpe fuera de su distancia no conecta.
          </p>
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            data-testid="offense-slots"
          >
            {OFFENSE_SLOT_KEYS.map((key, i) => {
              const n = i + 1;
              const locked =
                Boolean(tutorial?.lockMoves) || !isSlotInteractive(key, tutorial);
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
          {percentsEnabled && (
            <div
              className="mt-2 flex gap-2 overflow-x-auto pb-1"
              data-testid="offense-percent-sliders"
            >
              {OFFENSE_SLOT_KEYS.map((key, i) => (
                <PercentSlider
                  key={`pct-off-${key}`}
                  label={plan[key] ? actionLabel(plan[key]!) : `O${i + 1}`}
                  value={offensePct[i] ?? 0}
                  onChange={(v) => setSlotPercent("offense", i, v)}
                  testId={`offense-pct-${i + 1}`}
                />
              ))}
            </div>
          )}
        </div>

        <div>
          <h2 className="mb-2 font-display text-base tracking-wide">
            Defensivos
          </h2>
          <p className="mb-2 text-xs text-[var(--color-muted)]">
            {defenseSlotCount} slot{defenseSlotCount === 1 ? "" : "s"} de evasión / clinch / juego de pies aprendidos.
            {percentsEnabled ? " Las defensas se usan en partes iguales." : ""}{" "}
            Entrar acerca y Salir aleja.
          </p>
          <div
            className="flex gap-2 overflow-x-auto pb-1"
            data-testid="defense-slots"
          >
            {DEFENSE_SLOT_KEYS.map((key, i) => {
              const n = i + 1;
              const slotNumber = 5 + i;
              const locked =
                Boolean(tutorial?.lockMoves) || !isSlotInteractive(key, tutorial);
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
              {plan.combo && getCombo(plan.combo) ? (
                <span
                  className="mt-0.5 text-[9px] font-normal text-[var(--color-muted)]"
                  data-testid="combo-slot-distance"
                >
                  {distanceRangeLabel(getCombo(plan.combo)!.validDistances)}
                </span>
              ) : null}
            </button>
          </div>
        </div>
        </>
        )}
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
          disabled={!planReady || confirmDisabled}
          data-testid="prep-confirm"
        >
          {confirmLabel ?? tutorial?.confirmLabel ?? "Confirmar pelea"}
        </Button>
        {!planReady && (
          <p
            className="mt-2 text-center text-xs text-amber-200"
            data-testid="prep-required-plan"
          >
            {tutorial?.gateByWinPercent && lessonWinPercent != null
              ? `Listo se activa cuando la victoria estimada llegue a ${lessonWinPercent.toFixed(0)}%.`
              : "Completa la táctica y la guardia pedidas en cada round para continuar."}
          </p>
        )}
      </div>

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
                      {" · "}
                      {distanceRangeLabel(c.validDistances)}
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
                    plan[activeKey] !== a.id &&
                    !canPlaceActionInSlot(plan, activeKey, a.id) &&
                    !ROUND_PLAN_SLOT_KEYS.some(
                      (slotKey) => slotKey !== activeKey && plan[slotKey] === a.id,
                    )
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
          {` · ${distanceRangeLabel(action.validDistances)}`}
        </span>
      </button>
    </li>
  );
}
