import { useCallback } from "react";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import { usePreparationStore } from "../stores/preparationStore";
import { haptic } from "../utils/haptic";

export function usePreparation(onConfirm?: (plan: RoundPlan) => void) {
  const plan = usePreparationStore((s) => s.plan);
  const patchPlan = usePreparationStore((s) => s.patchPlan);
  const openSlotModal = usePreparationStore((s) => s.openSlotModal);
  const closeModal = usePreparationStore((s) => s.closeModal);
  const modalOpen = usePreparationStore((s) => s.modalOpen);
  const activeSlot = usePreparationStore((s) => s.activeSlot);

  const selectStance = useCallback(
    (postura: string) => {
      haptic("tap");
      patchPlan({ postura });
    },
    [patchPlan],
  );

  const selectGuard = useCallback(
    (guardia: string) => {
      haptic("tap");
      patchPlan({ guardia });
    },
    [patchPlan],
  );

  const assignSlot = useCallback(
    (actionId: string) => {
      if (!activeSlot) return;
      haptic("tap");
      const key = `slot${activeSlot}` as "slot1" | "slot2" | "slot3";
      patchPlan({ [key]: actionId });
      closeModal();
    },
    [activeSlot, patchPlan, closeModal],
  );

  const confirm = useCallback(() => {
    haptic("impact");
    onConfirm?.(plan);
  }, [onConfirm, plan]);

  return {
    plan,
    modalOpen,
    activeSlot,
    selectStance,
    selectGuard,
    openSlotModal,
    closeModal,
    assignSlot,
    confirm,
  };
}
