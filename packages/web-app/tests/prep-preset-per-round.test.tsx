import { beforeEach, describe, expect, it } from "vitest";
import {
  capturePresetFromPlans,
  expandPresetToPlans,
  usePreparationStore,
  type PrepFighterCard,
} from "../src/stores/preparationStore";
import type { MovePreset } from "../src/data/types";

const player: PrepFighterCard = {
  id: "p1",
  name: "Novato",
  imageUrl: null,
  fuerza: 50,
  agilidad: 52,
  vitalidad: 48,
  style: "estilista",
  availableStyles: ["estilista"],
  learnedStances: ["orthodox"],
  learnedGuards: ["alta", "philly_shell"],
  skills: { jab: 35, cross: 32, hook: 30, esquiva: 20 },
  combosSkill: 15,
  learnedCombos: ["jab_jab"],
};

const rival: PrepFighterCard = {
  ...player,
  id: "r1",
  name: "Rival",
  style: "fajador",
  availableStyles: ["fajador"],
  learnedGuards: ["alta"],
  learnedCombos: [],
};

beforeEach(() => {
  usePreparationStore.getState().reset();
});

describe("presets con cambios por round", () => {
  it("migra presets legacy (solo plan) a todos los rounds iguales", () => {
    const legacy: MovePreset = {
      id: "legacy",
      name: "Viejo",
      plan: {
        postura: "orthodox",
        guardia: "philly_shell",
        slot1: "jab",
        slot2: null,
        slot3: null,
        slot4: null,
        slot5: "esquiva",
        slot6: null,
        slot7: null,
        combo: null,
        tactica: "ofensiva",
      },
    };
    const { plansByRound, customRounds } = expandPresetToPlans(legacy, 3, {
      lockStanceGuard: false,
      comboSlotEnabled: true,
      forcedTactic: null,
    });
    expect(customRounds).toEqual({});
    expect(plansByRound["1"]?.slot1).toBe("jab");
    expect(plansByRound["2"]?.slot1).toBe("jab");
    expect(plansByRound["3"]?.guardia).toBe("philly_shell");
  });

  it("guarda y restaura planes distintos por round y customRounds", () => {
    usePreparationStore.getState().configureMatch({
      matchId: "m1",
      eventType: "friendly",
      rounds: 3,
      player,
      rival,
    });
    function assign(slot: number, kind: "offense" | "defense", id: string) {
      usePreparationStore.getState().openSlotModal(slot, kind);
      usePreparationStore.getState().assignSlot(id);
    }
    assign(1, "offense", "jab");
    usePreparationStore.getState().setRound(2);
    assign(1, "offense", "hook");
    usePreparationStore.getState().patchCurrentPlan({ guardia: "philly_shell" });
    usePreparationStore.getState().setRound(3);
    assign(1, "offense", "cross");

    const snap = usePreparationStore.getState();
    const preset = capturePresetFromPlans({
      id: "pr1",
      name: "Por rounds",
      plansByRound: snap.plansByRound,
      customRounds: snap.customRounds,
    });
    expect(preset.plansByRound?.["2"]?.slot1).toBe("hook");
    expect(preset.customRounds?.["2"]).toBe(true);
    expect(preset.customRounds?.["3"]).toBe(true);

    usePreparationStore.getState().configureMatch({
      matchId: "m2",
      eventType: "friendly",
      rounds: 3,
      player,
      rival,
    });
    usePreparationStore.getState().applyPreset(preset);
    const restored = usePreparationStore.getState();
    expect(restored.plansByRound["1"]?.slot1).toBe("jab");
    expect(restored.plansByRound["2"]?.slot1).toBe("hook");
    expect(restored.plansByRound["2"]?.guardia).toBe("philly_shell");
    expect(restored.plansByRound["3"]?.slot1).toBe("cross");
    expect(restored.customRounds["2"]).toBe(true);
    expect(restored.customRounds["3"]).toBe(true);

    // Round-1 edit should not overwrite custom rounds.
    const round2Slot2 = restored.plansByRound["2"]?.slot2 ?? null;
    const round3Slot2 = restored.plansByRound["3"]?.slot2 ?? null;
    restored.setRound(1);
    assign(2, "offense", "hook");
    const after = usePreparationStore.getState();
    expect(after.plansByRound["2"]?.slot2 ?? null).toBe(round2Slot2);
    expect(after.plansByRound["3"]?.slot2 ?? null).toBe(round3Slot2);
    expect(after.plansByRound["2"]?.slot1).toBe("hook");
    expect(after.plansByRound["3"]?.slot1).toBe("cross");
  });

  it("configureMatch con preset principal multi-round restaura customRounds", () => {
    const preset: MovePreset = {
      id: "prim",
      name: "Principal",
      plan: {
        postura: "orthodox",
        guardia: "alta",
        slot1: "jab",
        slot2: null,
        slot3: null,
        slot4: null,
        slot5: null,
        slot6: null,
        slot7: null,
        combo: null,
        tactica: "normal",
      },
      plansByRound: {
        "1": {
          postura: "orthodox",
          guardia: "alta",
          slot1: "jab",
          slot2: null,
          slot3: null,
          slot4: null,
          slot5: null,
          slot6: null,
          slot7: null,
          combo: null,
          tactica: "normal",
        },
        "2": {
          postura: "orthodox",
          guardia: "philly_shell",
          slot1: "hook",
          slot2: null,
          slot3: null,
          slot4: null,
          slot5: null,
          slot6: null,
          slot7: null,
          combo: null,
          tactica: "defensiva",
        },
        "3": {
          postura: "orthodox",
          guardia: "alta",
          slot1: "jab",
          slot2: null,
          slot3: null,
          slot4: null,
          slot5: null,
          slot6: null,
          slot7: null,
          combo: null,
          tactica: "normal",
        },
      },
      customRounds: { "2": true },
    };
    usePreparationStore.getState().configureMatch({
      matchId: "m3",
      eventType: "friendly",
      rounds: 3,
      player,
      rival,
      primaryPreset: preset,
    });
    const st = usePreparationStore.getState();
    expect(st.plansByRound["2"]?.slot1).toBe("hook");
    expect(st.customRounds["2"]).toBe(true);
    expect(st.customRounds["3"]).toBeUndefined();
  });
});
