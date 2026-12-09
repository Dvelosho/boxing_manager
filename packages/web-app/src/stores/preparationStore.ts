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
import type { MovePreset } from "../data/types";

export type PrepFighterCard = {
  id: string;
  name: string;
  /** Placeholder until real portrait art exists. */
  imageUrl: string | null;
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
  /** Replace current round slots with a preset (keeps round; copies plan). */
  applyPreset: (preset: MovePreset) => void;
  /** Clear all move slots + combo of the current round (postura/guardia kept). */
  clearMoveSlots: () => void;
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
  availablePresets: [],

  setComboSlot: (comboId) => {
    const { tutorial, plansByRound, round } = get();
    if (tutorial && !tutorial.comboSlotEnabled) return;
    // Apply preferred combo to every round so the bout uses it consistently.
    const nextMap: Record<string, RoundPlan> = {};
    for (const [k, plan] of Object.entries(plansByRound)) {
      nextMap[k] = { ...plan, combo: comboId };
    }
    set({
      plansByRound: nextMap,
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
    if (!canPlaceActionInSlot(plan, key, actionId)) return;
    // Move slots are shared for the whole fight; percents stay per-round.
    const nextMap: Record<string, RoundPlan> = {};
    for (const [k, p] of Object.entries(plansByRound)) {
      nextMap[k] = withResolvedPercents({ ...p, [key]: actionId });
    }
    set({
      plansByRound: nextMap,
      plan: nextMap[String(round)] ?? emptyRoundPlan(),
    });
    closeModal();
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
    const { round, plansByRound, totalRounds, tutorial } = get();
    const built = withResolvedPercents({
      ...emptyRoundPlan(),
      ...preset.plan,
      postura: "orthodox",
      guardia: tutorial?.lockStanceGuard
        ? tutorial.defaultGuard
        : (preset.plan.guardia ?? "alta"),
      combo:
        tutorial && !tutorial.comboSlotEnabled
          ? null
          : (preset.plan.combo ?? null),
      tactica: tutorial?.lockTactic
        ? (tutorial.fixedTactic ?? "defensiva")
        : (preset.plan.tactica ?? "normal"),
    });
    // Move slots + guard/combo sync to every round; percents only on current.
    const nextMap: Record<string, RoundPlan> = {};
    for (const [key, prev] of Object.entries(plansByRound)) {
      if (key === String(round)) {
        nextMap[key] = built;
      } else {
        nextMap[key] = withResolvedPercents({
          ...prev,
          slot1: built.slot1,
          slot2: built.slot2,
          slot3: built.slot3,
          slot4: built.slot4,
          slot5: built.slot5,
          slot6: built.slot6,
          slot7: built.slot7,
          combo: built.combo,
          postura: "orthodox",
          guardia: built.guardia,
        });
      }
    }
    set({
      plansByRound: nextMap,
      plan: built,
      totalRounds,
    });
  },

  clearMoveSlots: () => {
    const { plansByRound, round } = get();
    const nextMap: Record<string, RoundPlan> = {};
    for (const [k, p] of Object.entries(plansByRound)) {
      const cleared: RoundPlan = withResolvedPercents({
        ...p,
        slot1: null,
        slot2: null,
        slot3: null,
        slot4: null,
        slot5: null,
        slot6: null,
        slot7: null,
        combo: null,
      });
      nextMap[k] = cleared;
    }
    set({
      plansByRound: nextMap,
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
    if (primaryPreset && !tutorial?.lockStanceGuard) {
      plansByRound = {};
      for (let r = 1; r <= totalRounds; r++) {
        plansByRound[String(r)] = withResolvedPercents({
          ...emptyRoundPlan(),
          ...primaryPreset.plan,
          postura: "orthodox",
          combo:
            tutorial && !tutorial.comboSlotEnabled
              ? null
              : (primaryPreset.plan.combo ?? null),
          tactica:
            forcedTactic ?? primaryPreset.plan.tactica ?? "normal",
        });
      }
    } else if (primaryPreset && tutorial?.lockStanceGuard) {
      plansByRound = {};
      for (let r = 1; r <= totalRounds; r++) {
        plansByRound[String(r)] = withResolvedPercents({
          ...emptyRoundPlan(),
          ...primaryPreset.plan,
          postura: "orthodox",
          guardia,
          combo:
            tutorial && !tutorial.comboSlotEnabled
              ? null
              : (primaryPreset.plan.combo ?? null),
          tactica:
            forcedTactic ?? primaryPreset.plan.tactica ?? "normal",
        });
      }
    }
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
