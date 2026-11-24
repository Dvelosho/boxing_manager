import { create } from "zustand";
import type { RoundPlan } from "@boxing-manager/sim-core/types";

const emptyPlan = (): RoundPlan => ({
  postura: "orthodox",
  guardia: "media",
  slot1: "jab",
  slot2: "directo",
  slot3: "gancho",
});

type PreparationStore = {
  round: number;
  plan: RoundPlan;
  rivalName: string;
  rivalStyle: string;
  modalOpen: boolean;
  activeSlot: 1 | 2 | 3 | null;
  actionFilter: string;
  search: string;
  setRound: (round: number) => void;
  setPlan: (plan: RoundPlan) => void;
  patchPlan: (patch: Partial<RoundPlan>) => void;
  setRival: (name: string, style: string) => void;
  openSlotModal: (slot: 1 | 2 | 3) => void;
  closeModal: () => void;
  setActionFilter: (filter: string) => void;
  setSearch: (search: string) => void;
  reset: () => void;
};

export const usePreparationStore = create<PreparationStore>((set) => ({
  round: 1,
  plan: emptyPlan(),
  rivalName: "Rival",
  rivalStyle: "estilista",
  modalOpen: false,
  activeSlot: null,
  actionFilter: "all",
  search: "",
  setRound: (round) => set({ round }),
  setPlan: (plan) => set({ plan }),
  patchPlan: (patch) => set((s) => ({ plan: { ...s.plan, ...patch } })),
  setRival: (rivalName, rivalStyle) => set({ rivalName, rivalStyle }),
  openSlotModal: (activeSlot) => set({ modalOpen: true, activeSlot }),
  closeModal: () => set({ modalOpen: false, activeSlot: null }),
  setActionFilter: (actionFilter) => set({ actionFilter }),
  setSearch: (search) => set({ search }),
  reset: () =>
    set({
      round: 1,
      plan: emptyPlan(),
      rivalName: "Rival",
      rivalStyle: "estilista",
      modalOpen: false,
      activeSlot: null,
      actionFilter: "all",
      search: "",
    }),
}));
