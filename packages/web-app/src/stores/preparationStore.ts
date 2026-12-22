import { create } from "zustand";
import { canPlaceActionInSlot } from "@boxing-manager/sim-core/preparation";
import {
  percentsForPreset,
  rebalancePercents,
  resolveDefensePercents,
  resolveOffensePercents,
  withResolvedPercents,
  type SlotPctPreset,
} from "@boxing-manager/sim-core/slotPercents";
import type {
  MatchEventType,
  RoundPlan,
  RoundPlanSlotKey,
} from "@boxing-manager/sim-core/types";
import {
  DEFENSE_SLOT_KEYS,
  OFFENSE_SLOT_KEYS,
  PREP_ACTION_SLOT_KEYS,
  ROUND_PLAN_SLOT_COUNT,
  ROUND_PLAN_SLOT_KEYS,
  roundsForEventType,
} from "@boxing-manager/sim-core/types";
import type { BoxerFaceSpec } from "../data/boxerFaces";
import type { GymLogoSpec } from "../data/gymLogo";
import type { MovePreset } from "../data/types";
import { fillPlansWithDefaultMoves } from "../data/defaultFightMoves";

export type PrepFighterCard = {
  id: string;
  name: string;
  /** Placeholder until real portrait art exists. */
  imageUrl: string | null;
  /** Layered face; missing → BoxerFacePortrait falls back via id / faceId. */
  face?: BoxerFaceSpec | null;
  /** Legacy whole-face id for old saves. */
  faceId?: string | null;
  /**
   * Optional gym crest (rivals PR may populate). Missing is fine —
   * prep shows the face alone.
   */
  gymLogo?: GymLogoSpec | null;
  fuerza: number;
  agilidad: number;
  vitalidad: number;
  /** Currently active style id. */
  style: string;
  /** Styles the fighter can switch between. */
  availableStyles: string[];
  learnedStances: string[];
  learnedGuards: string[];
  skills: Record<string, number>;
  combosSkill: number;
  learnedCombos: string[];
};

export type ConfirmedPreparation = {
  matchId: string;
  eventType: MatchEventType;
  rounds: number;
  playerStyle: string;
  plansByRound: Record<string, RoundPlan>;
  /** Preferred combo id (mirrors round plans / EventPreparation). */
  comboSlot?: string | null;
  confirmedAt: string;
};

/** Empty round plan: orthodox postura (internal), guardia, normal tactic; slots null → AI. */
export function emptyRoundPlan(
  postura = "orthodox",
  guardia = "alta",
  tactica: RoundPlan["tactica"] = "normal",
): RoundPlan {
  return withResolvedPercents({
    postura: postura || "orthodox",
    guardia,
    slot1: null,
    slot2: null,
    slot3: null,
    slot4: null,
    slot5: null,
    slot6: null,
    slot7: null,
    combo: null,
    tactica,
  });
}

function buildPlans(
  rounds: number,
  guardia = "alta",
  tactica: RoundPlan["tactica"] = "normal",
): Record<string, RoundPlan> {
  const out: Record<string, RoundPlan> = {};
  for (let r = 1; r <= rounds; r++) {
    out[String(r)] = emptyRoundPlan("orthodox", guardia, tactica);
  }
  return out;
}

const defaultPlayer = (): PrepFighterCard => ({
  id: "player-1",
  name: "Tú",
  imageUrl: null,
  fuerza: 62,
  agilidad: 55,
  vitalidad: 58,
  style: "estilista",
  // One style per boxer (create / roster); no in-prep style picker.
  availableStyles: ["estilista"],
  learnedStances: ["orthodox"],
  learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
  skills: {
    jab: 40,
    cross: 35,
    hook: 30,
    uppercut: 25,
    esquiva: 20,
    juegoPies: 20,
    clinch: 20,
    footwork_out: 20,
  },
  combosSkill: 15,
  learnedCombos: ["jab_jab", "jab_cross"],
});

const defaultRival = (): PrepFighterCard => ({
  id: "rival-1",
  name: "Rival",
  imageUrl: null,
  fuerza: 58,
  agilidad: 60,
  vitalidad: 54,
  style: "contragolpeador",
  availableStyles: ["contragolpeador"],
  learnedStances: ["orthodox"],
  learnedGuards: ["alta", "philly_shell"],
  skills: {
    jab: 35,
    cross: 30,
  },
  combosSkill: 10,
  learnedCombos: [],
});

export type PrepTutorialOpts = {
  fightIndex: 1 | 2 | 3;
  /** How many offense slots (1–4) are interactive. */
  activeOffenseSlots: number;
  /** How many defense slots (0–2) are interactive. */
  activeDefenseSlots: number;
  /** Real combo picker (false = locked preview / disabled). */
  comboSlotEnabled: boolean;
  /** Restrict offense picker to these move ids (fight 1 chosen / fight 2 basics). */
  visibleMoveIds: string[] | null;
  introHint: string | null;
  /** Opening popup copy; falls back to the joined hints when absent. */
  popupBody?: string | null;
  /** Step-by-step guide for editing moves per round (fight 1). */
  guidedRoundEdit?: boolean;
  /** Short copy explaining how guard/stance affect the sim. */
  guardStanceHint: string | null;
  /** Combo slot tutorial hint. */
  comboHint: string | null;
  /** Táctica locked hint (fight 1) or RPS tip (fight 2). */
  tacticHint: string | null;
  /** Slot-percent tip (fight 2+); null hides percent UI on fight 1. */
  percentsHint: string | null;
  /** Show and edit per-slot percentages (false on tutorial fight 1). */
  percentsEnabled: boolean;
  /** Lock stance/guard to the tutorial defaults (fight 1). */
  lockStanceGuard: boolean;
  /** Lock táctica UI; value forced to fixedTactic. */
  lockTactic: boolean;
  /** Forced tactic when lockTactic (fight 1 = defensiva). */
  fixedTactic: RoundPlan["tactica"];
  defaultStance: string;
  defaultGuard: string;
  /** Start with guard accordion collapsed (fight 1). */
  collapseGuard?: boolean;
  /** Visible rival plan tip (fight 2/3 matchup teaching). */
  rivalPlanHint?: string | null;
  /**
   * Forced rival round plans for prep win-% preview (tutorial fight 2/3).
   * Must match `event.tutorialRivalPlans` used in the real bout.
   */
  rivalPlans?: Record<string, RoundPlan> | null;
  /** Confirm stays disabled until each round matches this tactic and guard. */
  requiredPlan?: Record<string, { tactica: RoundPlan["tactica"]; guardia: string }> | null;
  /**
   * Tutorial fights 1 and 2: Listo unlocks when the estimated win % reaches
   * the plan this lesson is teaching.
   */
  gateByWinPercent?: boolean;
  /** Fight 1 preview ignores style and guard so the % follows the tactic. */
  tacticsOnlyPreview?: boolean;
  /** Copy round-1 tactic and guard onto later rounds that still match round 1. */
  syncRoundChoices?: boolean;
  /** Confirm button label. Defaults to Confirmar pelea. */
  confirmLabel?: string | null;
  /** Moves are already chosen and the slots cannot be changed. */
  lockMoves?: boolean;
  /** Guard ids offered in prep. Defaults to the four tutorial guards. */
  guardIds?: string[] | null;
};

export type PrepSlotKind = "offense" | "defense" | "combo";

type PreparationStore = {
  matchId: string;
  eventType: MatchEventType;
  totalRounds: number;
  round: number;
  plansByRound: Record<string, RoundPlan>;
  player: PrepFighterCard;
  rival: PrepFighterCard;
  modalOpen: boolean;
  /** 1-based offense/defense slot index within ROUND_PLAN_SLOT_KEYS, or null. */
  activeSlot: number | null;
  /** Which picker modal is open. */
  activeSlotKind: PrepSlotKind | null;
  actionFilter: string;
  search: string;
  confirmed: ConfirmedPreparation | null;
  tutorial: PrepTutorialOpts | null;
  /**
   * Rounds (by key) whose moves were edited on their own. Move edits on round 1
   * are copied to every round not listed here.
   */
  customRounds: Record<string, boolean>;
  /** Current round's plan (derived convenience). */
  plan: RoundPlan;
  setEvent: (eventType: MatchEventType, matchId?: string) => void;
  setRound: (round: number) => void;
  nextRound: () => void;
  prevRound: () => void;
  patchCurrentPlan: (patch: Partial<RoundPlan>) => void;
  setPlayerStyle: (style: string) => void;
  openSlotModal: (slot: number, kind: "offense" | "defense") => void;
  openComboModal: () => void;
  closeModal: () => void;
  assignSlot: (actionId: string | null) => void;
  setComboSlot: (comboId: string | null) => void;
  /** Set one offense/defense percent and rebalance the group to 100. */
  setSlotPercent: (
    group: "offense" | "defense",
    index: number,
    value: number,
  ) => void;
  /** Apply Equilibrado / Más daño / Económico to the current round. */
  applyPercentPreset: (preset: SlotPctPreset) => void;
  /** Copy percents from the previous round onto the current round. */
  copyPercentsFromPreviousRound: () => void;
  setActionFilter: (filter: string) => void;
  setSearch: (search: string) => void;
  /**
   * Persist plan into `confirmed` and return it.
   * Empty move slots are allowed — DecisionEngine uses AI defaults.
   */
  confirmFight: () => ConfirmedPreparation;
  /** Wire manager event fighters + round count into prep UI. */
  configureMatch: (opts: {
    matchId: string;
    eventType: MatchEventType;
    rounds: number;
    player: PrepFighterCard;
    rival: PrepFighterCard;
    /** Primary move preset applied to every round (postura/guardia + slots). */
    primaryPreset?: MovePreset | null;
    tutorial?: PrepTutorialOpts | null;
  }) => void;
  /** Replace plans with a preset (restores per-round moves when saved). */
  applyPreset: (preset: MovePreset) => void;
  /** Clear move slots + combo of the current round (and rounds following round 1). */
  clearMoveSlots: () => void;
  /** Copy the current round's moves + combo to every round (all follow round 1 again). */
  copyMovesToAllRounds: () => void;
  /** Drop the current round's own moves and follow round 1 again. */
  resetRoundToFirst: () => void;
  /** Named presets available for "usar preset" (from the boxer profile). */
  availablePresets: MovePreset[];
  setAvailablePresets: (presets: MovePreset[]) => void;
  reset: () => void;
};

function currentPlan(
  plansByRound: Record<string, RoundPlan>,
  round: number,
): RoundPlan {
  return plansByRound[String(round)] ?? emptyRoundPlan();
}

const MOVE_KEYS = [...ROUND_PLAN_SLOT_KEYS, "combo"] as const;

function movesOf(plan: RoundPlan): Partial<RoundPlan> {
  const out: Partial<RoundPlan> = {};
  for (const key of MOVE_KEYS) out[key] = plan[key] ?? null;
  return out;
}

/** Round keys a move edit made on `round` writes to. */
function moveEditTargets(
  round: number,
  plansByRound: Record<string, RoundPlan>,
  customRounds: Record<string, boolean>,
): string[] {
  const key = String(round);
  if (round !== 1) return [key];
  return Object.keys(plansByRound).filter((k) => k === key || !customRounds[k]);
}

function markCustom(
  customRounds: Record<string, boolean>,
  round: number,
): Record<string, boolean> {
  return round === 1 ? customRounds : { ...customRounds, [String(round)]: true };
}

/** Apply a move patch to the given rounds; percents re-resolve per round. */
function patchMoves(
  plansByRound: Record<string, RoundPlan>,
  targets: readonly string[],
  patch: (prev: RoundPlan) => Partial<RoundPlan>,
): Record<string, RoundPlan> {
  const nextMap = { ...plansByRound };
  for (const k of targets) {
    const prev = plansByRound[k] ?? emptyRoundPlan();
    nextMap[k] = withResolvedPercents({ ...prev, ...patch(prev) });
  }
  return nextMap;
}

/** True when a round's moves differ from round 1. */
export function roundMovesDiffer(
  plansByRound: Record<string, RoundPlan>,
  round: number,
): boolean {
  if (round === 1) return false;
  const base = plansByRound["1"];
  const plan = plansByRound[String(round)];
  if (!base || !plan) return false;
  return MOVE_KEYS.some((k) => (base[k] ?? null) !== (plan[k] ?? null));
}

type ExpandPresetOpts = {
  lockStanceGuard: boolean;
  defaultGuard?: string;
  comboSlotEnabled: boolean;
  forcedTactic: RoundPlan["tactica"] | null;
};

function materializePresetPlan(
  source: RoundPlan,
  opts: ExpandPresetOpts,
): RoundPlan {
  return withResolvedPercents({
    ...emptyRoundPlan(),
    ...source,
    postura: "orthodox",
    guardia: opts.lockStanceGuard
      ? (opts.defaultGuard ?? "alta")
      : (source.guardia ?? "alta"),
    combo: opts.comboSlotEnabled ? (source.combo ?? null) : null,
    tactica: opts.forcedTactic ?? source.tactica ?? "normal",
  });
}

/**
 * Expand a saved preset into prep plans. Legacy presets (only `plan`) fill
 * every round the same way; newer ones restore `plansByRound` + `customRounds`.
 */
export function expandPresetToPlans(
  preset: MovePreset,
  totalRounds: number,
  opts: ExpandPresetOpts,
): {
  plansByRound: Record<string, RoundPlan>;
  customRounds: Record<string, boolean>;
} {
  const rounds = Math.min(12, Math.max(1, totalRounds));
  const saved = preset.plansByRound;
  const plansByRound: Record<string, RoundPlan> = {};
  if (saved && Object.keys(saved).length > 0) {
    const baseSource = saved["1"] ?? preset.plan;
    const base = materializePresetPlan(baseSource, opts);
    for (let r = 1; r <= rounds; r++) {
      const key = String(r);
      const src = saved[key];
      plansByRound[key] = src
        ? materializePresetPlan(src, opts)
        : { ...base };
    }
    const customRounds: Record<string, boolean> = {};
    for (const [k, v] of Object.entries(preset.customRounds ?? {})) {
      const n = Number(k);
      if (v && n >= 2 && n <= rounds) customRounds[k] = true;
    }
    return { plansByRound, customRounds };
  }
  const built = materializePresetPlan(preset.plan, opts);
  for (let r = 1; r <= rounds; r++) {
    plansByRound[String(r)] = { ...built };
  }
  return { plansByRound, customRounds: {} };
}

/** Snapshot prep state into a MovePreset (keeps per-round edits). */
export function capturePresetFromPlans(input: {
  id: string;
  name: string;
  plansByRound: Record<string, RoundPlan>;
  customRounds: Record<string, boolean>;
}): MovePreset {
  const plansByRound: Record<string, RoundPlan> = {};
  for (const [k, plan] of Object.entries(input.plansByRound)) {
    plansByRound[k] = {
      ...plan,
      postura: "orthodox",
    };
  }
  const plan = plansByRound["1"] ?? emptyRoundPlan();
  const customRounds = Object.fromEntries(
    Object.entries(input.customRounds).filter(([, v]) => v),
  );
  return {
    id: input.id,
    name: input.name,
    plan,
    plansByRound,
    ...(Object.keys(customRounds).length > 0 ? { customRounds } : {}),
  };
}

function isSlotInteractive(
  slotKey: RoundPlanSlotKey,
  tutorial: PrepTutorialOpts | null,
): boolean {
  if (!tutorial) return PREP_ACTION_SLOT_KEYS.includes(slotKey as (typeof PREP_ACTION_SLOT_KEYS)[number]);
  const offenseIdx = (OFFENSE_SLOT_KEYS as readonly string[]).indexOf(slotKey);
  if (offenseIdx >= 0) return offenseIdx < tutorial.activeOffenseSlots;
  const defenseIdx = (DEFENSE_SLOT_KEYS as readonly string[]).indexOf(slotKey);
  if (defenseIdx >= 0) return defenseIdx < tutorial.activeDefenseSlots;
  return false;
}

const initialEvent: MatchEventType = "friendly";
const initialRounds = roundsForEventType(initialEvent);
const initialPlans = buildPlans(initialRounds);

export const usePreparationStore = create<PreparationStore>((set, get) => ({
  matchId: "demo-friendly-1",
  eventType: initialEvent,
  totalRounds: initialRounds,
  round: 1,
  plansByRound: initialPlans,
  plan: currentPlan(initialPlans, 1),
  player: defaultPlayer(),
  rival: defaultRival(),
  modalOpen: false,
  activeSlot: null,
  activeSlotKind: null,
  actionFilter: "all",
  search: "",
  confirmed: null,
  tutorial: null,
  customRounds: {},
  availablePresets: [],

  setComboSlot: (comboId) => {
    const { tutorial, plansByRound, round, customRounds } = get();
    if (tutorial && !tutorial.comboSlotEnabled) return;
    const targets = moveEditTargets(round, plansByRound, customRounds);
    const nextMap = { ...plansByRound };
    for (const k of targets) {
      nextMap[k] = { ...(plansByRound[k] ?? emptyRoundPlan()), combo: comboId };
    }
    set({
      plansByRound: nextMap,
      customRounds: markCustom(customRounds, round),
      plan: nextMap[String(round)] ?? emptyRoundPlan(),
    });
  },

  setEvent: (eventType, matchId) => {
    const totalRounds = roundsForEventType(eventType);
    const plansByRound = buildPlans(totalRounds);
    set({
      eventType,
      matchId: matchId ?? `demo-${eventType}-1`,
      totalRounds,
      round: 1,
      plansByRound,
      customRounds: {},
      plan: currentPlan(plansByRound, 1),
      confirmed: null,
    });
  },

  setRound: (round) => {
    const { totalRounds, plansByRound } = get();
    const next = Math.min(Math.max(1, round), totalRounds);
    set({ round: next, plan: currentPlan(plansByRound, next) });
  },

  nextRound: () => {
    const { round, totalRounds, setRound } = get();
    if (round < totalRounds) setRound(round + 1);
  },

  prevRound: () => {
    const { round, setRound } = get();
    if (round > 1) setRound(round - 1);
  },

  patchCurrentPlan: (patch) => {
    const { round, plansByRound, tutorial } = get();
    const key = String(round);
    const prev = plansByRound[key] ?? emptyRoundPlan();
    const nextPatch = { ...patch };
    if (tutorial?.lockTactic) {
      nextPatch.tactica = tutorial.fixedTactic ?? "defensiva";
    }
    if (tutorial?.lockStanceGuard) {
      nextPatch.guardia = tutorial.defaultGuard;
      nextPatch.postura = "orthodox";
    }
    if (tutorial && !tutorial.comboSlotEnabled) {
      nextPatch.combo = null;
    }
    const nextPlan = { ...prev, ...nextPatch };
    const nextMap = { ...plansByRound, [key]: nextPlan };
    // Demo prep asks for the same tactic and guard in every round.
    const required = tutorial?.requiredPlan;
    const requiredRounds = required ? Object.values(required) : [];
    const sameRequired =
      requiredRounds.length > 1 &&
      requiredRounds.every(
        (need) =>
          need.tactica === requiredRounds[0]?.tactica &&
          need.guardia === requiredRounds[0]?.guardia,
      );
    if (
      (sameRequired || tutorial?.syncRoundChoices) &&
      round === 1 &&
      (nextPatch.tactica !== undefined || nextPatch.guardia !== undefined)
    ) {
      for (const [roundKey, roundPlan] of Object.entries(plansByRound)) {
        if (roundKey === "1" || !roundPlan) continue;
        const sameTactic = roundPlan.tactica === prev.tactica;
        const sameGuard = roundPlan.guardia === prev.guardia;
        if (!sameTactic || !sameGuard) continue;
        nextMap[roundKey] = {
          ...roundPlan,
          ...(nextPatch.tactica !== undefined
            ? { tactica: nextPlan.tactica }
            : {}),
          ...(nextPatch.guardia !== undefined
            ? { guardia: nextPlan.guardia }
            : {}),
        };
      }
    }
    set({ plansByRound: nextMap, plan: nextPlan });
  },

  setPlayerStyle: (style) => {
    const { player } = get();
    if (!player.availableStyles.includes(style)) return;
    set({ player: { ...player, style } });
  },

  openSlotModal: (slot, kind) => {
    if (slot < 1 || slot > ROUND_PLAN_SLOT_COUNT) return;
    const key = ROUND_PLAN_SLOT_KEYS[slot - 1] as RoundPlanSlotKey;
    if (get().tutorial?.lockMoves) return;
    if (!isSlotInteractive(key, get().tutorial)) return;
    if (kind === "offense" && !(OFFENSE_SLOT_KEYS as readonly string[]).includes(key)) {
      return;
    }
    if (kind === "defense" && !(DEFENSE_SLOT_KEYS as readonly string[]).includes(key)) {
      return;
    }
    set({ modalOpen: true, activeSlot: slot, activeSlotKind: kind });
  },

  openComboModal: () => {
    const { tutorial } = get();
    if (tutorial && !tutorial.comboSlotEnabled) return;
    set({ modalOpen: true, activeSlot: null, activeSlotKind: "combo" });
  },

  closeModal: () =>
    set({ modalOpen: false, activeSlot: null, activeSlotKind: null }),

  assignSlot: (actionId) => {
    const {
      activeSlot,
      activeSlotKind,
      plan,
      plansByRound,
      round,
      customRounds,
      closeModal,
      setComboSlot,
    } = get();
    if (activeSlotKind === "combo") {
      setComboSlot(actionId);
      closeModal();
      return;
    }
    if (!activeSlot || !activeSlotKind) return;
    const key = ROUND_PLAN_SLOT_KEYS[activeSlot - 1] as RoundPlanSlotKey;
    const occupant =
      actionId == null
        ? null
        : (ROUND_PLAN_SLOT_KEYS.find(
            (slotKey) => slotKey !== key && plan[slotKey] === actionId,
          ) ?? null);
    const writeSlot = (current: RoundPlan): Partial<RoundPlan> => {
      if (!occupant) return { [key]: actionId };
      return { [key]: actionId, [occupant]: current[key] };
    };
    if (!occupant && !canPlaceActionInSlot(plan, key, actionId)) return;
    const targets = moveEditTargets(round, plansByRound, customRounds).filter(
      (k) => {
        const target = plansByRound[k] ?? emptyRoundPlan();
        if (!occupant) return canPlaceActionInSlot(target, key, actionId);
        return target[occupant] === actionId;
      },
    );
    const nextMap = patchMoves(plansByRound, targets, (current) => writeSlot(current));
    set({
      plansByRound: nextMap,
      customRounds: markCustom(customRounds, round),
      plan: nextMap[String(round)] ?? emptyRoundPlan(),
    });
    closeModal();
  },

  copyMovesToAllRounds: () => {
    const { plansByRound, round } = get();
    const source = plansByRound[String(round)];
    if (!source) return;
    const moves = movesOf(source);
    const nextMap = patchMoves(plansByRound, Object.keys(plansByRound), () => moves);
    set({
      plansByRound: nextMap,
      customRounds: {},
      plan: nextMap[String(round)] ?? emptyRoundPlan(),
    });
  },

  resetRoundToFirst: () => {
    const { plansByRound, round, customRounds } = get();
    if (round === 1) return;
    const base = plansByRound["1"];
    if (!base) return;
    const key = String(round);
    const nextMap = patchMoves(plansByRound, [key], () => movesOf(base));
    const nextCustom = { ...customRounds };
    delete nextCustom[key];
    set({
      plansByRound: nextMap,
      customRounds: nextCustom,
      plan: nextMap[key] ?? emptyRoundPlan(),
    });
  },

  setSlotPercent: (group, index, value) => {
    const { tutorial, plan, patchCurrentPlan } = get();
    if (tutorial && !tutorial.percentsEnabled) return;
    if (group === "offense") {
      const current = resolveOffensePercents(plan);
      if (index < 0 || index >= current.length) return;
      const next = rebalancePercents(current, index, value);
      patchCurrentPlan({
        pct1: next[0],
        pct2: next[1],
        pct3: next[2],
        pct4: next[3],
      });
      return;
    }
    const current = resolveDefensePercents(plan);
    if (index < 0 || index >= current.length) return;
    const next = rebalancePercents(current, index, value);
    patchCurrentPlan({
      pct5: next[0],
      pct6: next[1],
    });
  },

  applyPercentPreset: (preset) => {
    const { tutorial, plan, patchCurrentPlan } = get();
    if (tutorial && !tutorial.percentsEnabled) return;
    patchCurrentPlan(percentsForPreset(plan, preset));
  },

  copyPercentsFromPreviousRound: () => {
    const { tutorial, round, plansByRound, patchCurrentPlan } = get();
    if (tutorial && !tutorial.percentsEnabled) return;
    if (round <= 1) return;
    const prev = plansByRound[String(round - 1)];
    if (!prev) return;
    const resolved = withResolvedPercents(prev);
    patchCurrentPlan({
      pct1: resolved.pct1,
      pct2: resolved.pct2,
      pct3: resolved.pct3,
      pct4: resolved.pct4,
      pct5: resolved.pct5,
      pct6: resolved.pct6,
    });
  },

  setActionFilter: (actionFilter) => set({ actionFilter }),
  setSearch: (search) => set({ search }),
  setAvailablePresets: (availablePresets) => set({ availablePresets }),

  applyPreset: (preset) => {
    const { totalRounds, tutorial, round } = get();
    const forcedTactic = tutorial?.lockTactic
      ? (tutorial.fixedTactic ?? "defensiva")
      : null;
    const { plansByRound: nextMap, customRounds: nextCustom } =
      expandPresetToPlans(preset, totalRounds, {
        lockStanceGuard: Boolean(tutorial?.lockStanceGuard),
        defaultGuard: tutorial?.defaultGuard,
        comboSlotEnabled: tutorial ? tutorial.comboSlotEnabled : true,
        forcedTactic,
      });
    set({
      plansByRound: nextMap,
      customRounds: nextCustom,
      plan: nextMap[String(round)] ?? emptyRoundPlan(),
      totalRounds,
    });
  },

  clearMoveSlots: () => {
    const { plansByRound, round, customRounds } = get();
    const targets = moveEditTargets(round, plansByRound, customRounds);
    const nextMap = patchMoves(plansByRound, targets, () => ({
      slot1: null,
      slot2: null,
      slot3: null,
      slot4: null,
      slot5: null,
      slot6: null,
      slot7: null,
      combo: null,
    }));
    set({
      plansByRound: nextMap,
      customRounds: markCustom(customRounds, round),
      plan: nextMap[String(round)] ?? emptyRoundPlan(),
    });
  },

  confirmFight: () => {
    const { matchId, eventType, totalRounds, plansByRound, player } = get();
    const first = plansByRound["1"];
    const confirmed: ConfirmedPreparation = {
      matchId,
      eventType,
      rounds: totalRounds,
      playerStyle: player.style,
      plansByRound: { ...plansByRound },
      comboSlot: first?.combo ?? null,
      confirmedAt: new Date().toISOString(),
    };
    set({ confirmed });
    return confirmed;
  },

  configureMatch: ({
    matchId,
    eventType,
    rounds,
    player,
    rival,
    primaryPreset,
    tutorial = null,
  }) => {
    const totalRounds = Math.min(12, Math.max(1, rounds));
    const guardia =
      tutorial?.defaultGuard ??
      primaryPreset?.plan.guardia ??
      player.learnedGuards[0] ??
      "alta";
    const forcedTactic = tutorial?.lockTactic
      ? (tutorial.fixedTactic ?? "defensiva")
      : null;
    let plansByRound = buildPlans(
      totalRounds,
      guardia,
      forcedTactic ?? "normal",
    );
    let customRounds: Record<string, boolean> = {};
    if (primaryPreset) {
      const expanded = expandPresetToPlans(primaryPreset, totalRounds, {
        lockStanceGuard: Boolean(tutorial?.lockStanceGuard),
        defaultGuard: tutorial?.defaultGuard ?? guardia,
        comboSlotEnabled: tutorial ? tutorial.comboSlotEnabled : true,
        forcedTactic,
      });
      plansByRound = expanded.plansByRound;
      customRounds = expanded.customRounds;
    }
    plansByRound = fillPlansWithDefaultMoves(plansByRound, player.skills);
    set({
      matchId,
      eventType,
      totalRounds,
      round: 1,
      plansByRound,
      plan: currentPlan(plansByRound, 1),
      player,
      rival,
      modalOpen: false,
      activeSlot: null,
      activeSlotKind: null,
      actionFilter: "all",
      search: "",
      confirmed: null,
      tutorial,
      customRounds,
      availablePresets: [],
    });
  },

  reset: () => {
    const plansByRound = buildPlans(initialRounds);
    set({
      matchId: "demo-friendly-1",
      eventType: initialEvent,
      totalRounds: initialRounds,
      round: 1,
      plansByRound,
      plan: currentPlan(plansByRound, 1),
      player: defaultPlayer(),
      rival: defaultRival(),
      modalOpen: false,
      activeSlot: null,
      activeSlotKind: null,
      actionFilter: "all",
      search: "",
      confirmed: null,
      tutorial: null,
      customRounds: {},
      availablePresets: [],
    });
  },
}));

export {
  DEFENSE_SLOT_KEYS,
  OFFENSE_SLOT_KEYS,
  PREP_ACTION_SLOT_KEYS,
  ROUND_PLAN_SLOT_COUNT,
  ROUND_PLAN_SLOT_KEYS,
  isSlotInteractive,
};
