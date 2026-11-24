import { useCallback } from "react";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import {
  usePreparationStore,
  type ConfirmedPreparation,
} from "../stores/preparationStore";
import { haptic } from "../utils/haptic";

export function usePreparation(
  onConfirm?: (confirmed: ConfirmedPreparation, plan: RoundPlan) => void,
) {
  const plan = usePreparationStore((s) => s.plan);
  const round = usePreparationStore((s) => s.round);
  const totalRounds = usePreparationStore((s) => s.totalRounds);
  const modalOpen = usePreparationStore((s) => s.modalOpen);
  const activeSlot = usePreparationStore((s) => s.activeSlot);
  const patchCurrentPlan = usePreparationStore((s) => s.patchCurrentPlan);
  const openSlotModal = usePreparationStore((s) => s.openSlotModal);
  const closeModal = usePreparationStore((s) => s.closeModal);
  const assignSlotStore = usePreparationStore((s) => s.assignSlot);
  const nextRound = usePreparationStore((s) => s.nextRound);
  const prevRound = usePreparationStore((s) => s.prevRound);
  const setPlayerStyle = usePreparationStore((s) => s.setPlayerStyle);
  const confirmFight = usePreparationStore((s) => s.confirmFight);

  const selectStance = useCallback(
    (postura: string) => {
      haptic("tap");
      patchCurrentPlan({ postura });
    },
    [patchCurrentPlan],
  );

  const selectGuard = useCallback(
    (guardia: string) => {
      haptic("tap");
      patchCurrentPlan({ guardia });
    },
    [patchCurrentPlan],
  );

  const cycleStance = useCallback(
    (direction: 1 | -1, options: string[]) => {
      if (options.length === 0) return;
      haptic("tap");
      const idx = Math.max(0, options.indexOf(plan.postura));
      const next = options[(idx + direction + options.length) % options.length]!;
      patchCurrentPlan({ postura: next });
    },
    [plan.postura, patchCurrentPlan],
  );

  const cycleGuard = useCallback(
    (direction: 1 | -1, options: string[]) => {
      if (options.length === 0) return;
      haptic("tap");
      const idx = Math.max(0, options.indexOf(plan.guardia));
      const next = options[(idx + direction + options.length) % options.length]!;
      patchCurrentPlan({ guardia: next });
    },
    [plan.guardia, patchCurrentPlan],
  );

  const cycleStyle = useCallback(
    (direction: 1 | -1, options: string[], current: string) => {
      if (options.length <= 1) return;
      haptic("tap");
      const idx = Math.max(0, options.indexOf(current));
      const next = options[(idx + direction + options.length) % options.length]!;
      setPlayerStyle(next);
    },
    [setPlayerStyle],
  );

  const assignSlot = useCallback(
    (actionId: string | null) => {
      haptic("tap");
      assignSlotStore(actionId);
    },
    [assignSlotStore],
  );

  const goNextRound = useCallback(() => {
    haptic("tap");
    nextRound();
  }, [nextRound]);

  const goPrevRound = useCallback(() => {
    haptic("tap");
    prevRound();
  }, [prevRound]);

  const confirm = useCallback(() => {
    haptic("impact");
    const confirmed = confirmFight();
    onConfirm?.(confirmed, plan);
  }, [confirmFight, onConfirm, plan]);

  return {
    plan,
    round,
    totalRounds,
    modalOpen,
    activeSlot,
    selectStance,
    selectGuard,
    cycleStance,
    cycleGuard,
    cycleStyle,
    openSlotModal,
    closeModal,
    assignSlot,
    goNextRound,
    goPrevRound,
    confirm,
  };
}
