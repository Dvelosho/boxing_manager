import { create } from "zustand";
import { canPlaceActionInSlot } from "@boxing-manager/sim-core/preparation";
import type {
  MatchEventType,
  RoundPlan,
  RoundPlanSlotKey,
} from "@boxing-manager/sim-core/types";
import {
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
};

export type ConfirmedPreparation = {
  matchId: string;
  eventType: MatchEventType;
  rounds: number;
  playerStyle: string;
  plansByRound: Record<string, RoundPlan>;
  comboSlot?: string | null;
  confirmedAt: string;
};

/** Empty round plan: postura/guardia defaults; all 7 slots null → AI fallback. */
export function emptyRoundPlan(
  postura = "orthodox",
  guardia = "alta",
): RoundPlan {
  return {
    postura,
    guardia,
    slot1: null,
    slot2: null,
    slot3: null,
    slot4: null,
    slot5: null,
    slot6: null,
    slot7: null,
  };
}

function buildPlans(
  rounds: number,
  postura = "orthodox",
  guardia = "alta",
): Record<string, RoundPlan> {
  const out: Record<string, RoundPlan> = {};
  for (let r = 1; r <= rounds; r++) {
    out[String(r)] = emptyRoundPlan(postura, guardia);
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
  // New boxers start with one style; demo allows two to exercise the selector.
  availableStyles: ["estilista", "fajador"],
  learnedStances: ["orthodox", "southpaw"],
  learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
  skills: {
    jab: 40,
    cross: 35,
    hook: 30,
    uppercut: 25,
  },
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
  learnedStances: ["orthodox", "southpaw"],
  learnedGuards: ["alta", "philly_shell"],
  skills: {
    jab: 35,
    cross: 30,
  },
});

export type PrepTutorialOpts = {
  fightIndex: 1 | 2 | 3;
  /** How many move slots are interactive (fight 2 → 3). */
  activeSlotCount: number;
  showComboSlot: boolean;
  /** Restrict picker to these move ids (fight 1 chosen / fight 2 basics). */
  visibleMoveIds: string[] | null;
  introHint: string | null;
  /** Short copy explaining how guard/stance affect the sim. */
  guardStanceHint: string | null;
  /** Lock stance/guard to the tutorial defaults (fight 1). */
  lockStanceGuard: boolean;
  defaultStance: string;
  defaultGuard: string;
};

type PreparationStore = {
  matchId: string;
  eventType: MatchEventType;
  totalRounds: number;
  round: number;
  plansByRound: Record<string, RoundPlan>;
  player: PrepFighterCard;
  rival: PrepFighterCard;
  modalOpen: boolean;
  activeSlot: number | null;
  /** Tutorial-only: combo preview slot (not sent to the engine yet). */
  comboSlot: string | null;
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
  openSlotModal: (slot: number) => void;
  closeModal: () => void;
  assignSlot: (actionId: string | null) => void;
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
  setComboSlot: (comboId: string | null) => void;
  /** Replace current round slots with a preset (keeps round; copies plan). */
  applyPreset: (preset: MovePreset) => void;
  /** Clear all move slots of the current round (postura/guardia kept). */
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
  comboSlot: null,
  actionFilter: "all",
  search: "",
  confirmed: null,
  tutorial: null,
  availablePresets: [],

  setComboSlot: (comboSlot) => set({ comboSlot }),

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
    const { round, plansByRound } = get();
    const key = String(round);
    const prev = plansByRound[key] ?? emptyRoundPlan();
    const nextPlan = { ...prev, ...patch };
    const nextMap = { ...plansByRound, [key]: nextPlan };
    set({ plansByRound: nextMap, plan: nextPlan });
  },

  setPlayerStyle: (style) => {
    const { player } = get();
    if (!player.availableStyles.includes(style)) return;
    set({ player: { ...player, style } });
  },

  openSlotModal: (slot) => {
    if (slot < 1 || slot > ROUND_PLAN_SLOT_COUNT) return;
    const limit = get().tutorial?.activeSlotCount ?? ROUND_PLAN_SLOT_COUNT;
    if (slot > limit) return;
    set({ modalOpen: true, activeSlot: slot });
  },

  closeModal: () => set({ modalOpen: false, activeSlot: null }),

  assignSlot: (actionId) => {
    const { activeSlot, plan, patchCurrentPlan, closeModal } = get();
    if (!activeSlot) return;
    const key = ROUND_PLAN_SLOT_KEYS[activeSlot - 1] as RoundPlanSlotKey;
    if (!canPlaceActionInSlot(plan, key, actionId)) return;
    patchCurrentPlan({ [key]: actionId });
    closeModal();
  },

  setActionFilter: (actionFilter) => set({ actionFilter }),
  setSearch: (search) => set({ search }),
  setAvailablePresets: (availablePresets) => set({ availablePresets }),

  applyPreset: (preset) => {
    const { round, plansByRound, totalRounds } = get();
    const nextMap = { ...plansByRound };
    // Apply to the current round only when picking "usar preset"; primary loads all.
    nextMap[String(round)] = { ...preset.plan };
    set({
      plansByRound: nextMap,
      plan: nextMap[String(round)]!,
      totalRounds,
    });
  },

  clearMoveSlots: () => {
    const { patchCurrentPlan } = get();
    const cleared: Partial<RoundPlan> = {};
    for (const key of ROUND_PLAN_SLOT_KEYS) {
      cleared[key] = null;
    }
    patchCurrentPlan(cleared);
  },

  confirmFight: () => {
    const { matchId, eventType, totalRounds, plansByRound, player, comboSlot } =
      get();
    const confirmed: ConfirmedPreparation = {
      matchId,
      eventType,
      rounds: totalRounds,
      playerStyle: player.style,
      plansByRound: { ...plansByRound },
      comboSlot,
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
    const postura =
      tutorial?.defaultStance ??
      primaryPreset?.plan.postura ??
      player.learnedStances[0] ??
      "orthodox";
    const guardia =
      tutorial?.defaultGuard ??
      primaryPreset?.plan.guardia ??
      player.learnedGuards[0] ??
      "alta";
    let plansByRound = buildPlans(totalRounds, postura, guardia);
    if (primaryPreset && !tutorial?.lockStanceGuard) {
      plansByRound = {};
      for (let r = 1; r <= totalRounds; r++) {
        plansByRound[String(r)] = { ...primaryPreset.plan };
      }
    } else if (primaryPreset && tutorial?.lockStanceGuard) {
      plansByRound = {};
      for (let r = 1; r <= totalRounds; r++) {
        plansByRound[String(r)] = {
          ...primaryPreset.plan,
          postura,
          guardia,
        };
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
      comboSlot: null,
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
      comboSlot: null,
      actionFilter: "all",
      search: "",
      confirmed: null,
      tutorial: null,
      availablePresets: [],
    });
  },
}));

export { ROUND_PLAN_SLOT_COUNT, ROUND_PLAN_SLOT_KEYS };
