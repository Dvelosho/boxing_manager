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
  const confirmFight = usePreparationStore((s) => s.confirmFight);

  const selectGuard = useCallback(
    (guardia: string) => {
      haptic("tap");
      patchCurrentPlan({ guardia });
    },
    [patchCurrentPlan],
  );

  const selectTactic = useCallback(
    (tactica: RoundPlan["tactica"]) => {
      haptic("tap");
      patchCurrentPlan({ tactica, postura: "orthodox" });
    },
    [patchCurrentPlan],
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
    selectGuard,
    selectTactic,
    openSlotModal,
    closeModal,
    assignSlot,
    goNextRound,
    goPrevRound,
    confirm,
  };
}
