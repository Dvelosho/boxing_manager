import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { RoundPreparation } from "../src/components/preparation/RoundPreparation";
import {
  usePreparationStore,
  type PrepFighterCard,
  type PrepTutorialOpts,
} from "../src/stores/preparationStore";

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
  learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
  skills: { jab: 35, cross: 32, hook: 30, uppercut: 28, esquiva: 20, clinch: 20 },
  combosSkill: 15,
  learnedCombos: ["jab_cross", "jab_jab"],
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

const fight1RivalPlan = (tactica: "ofensiva" | "normal" | "defensiva") => ({
  postura: "orthodox" as const,
  guardia: "alta",
  tactica,
  slot1: "jab",
  slot2: "cross",
  slot3: "hook",
  slot4: "uppercut",
  slot5: "esquiva",
  slot6: null,
  slot7: null,
  combo: null,
});

const fight1Tutorial: PrepTutorialOpts = {
  fightIndex: 1,
  activeOffenseSlots: tutorialConfig.fight1ActiveOffenseSlots,
  activeDefenseSlots: tutorialConfig.fight1ActiveDefenseSlots,
  comboSlotEnabled: false,
  visibleMoveIds: [...tutorialConfig.basicMoves],
  introHint: tutorialConfig.copy.fight1SlotsHint,
  popupBody:
    "Esta pelea se decide por la táctica. Elige la táctica que le gana a la del rival.",
  guidedRoundEdit: false,
  guardStanceHint: null,
  comboHint: null,
  tacticHint: tutorialConfig.copy.tacticRpsExplain,
  percentsHint: null,
  percentsEnabled: false,
  lockStanceGuard: true,
  lockTactic: false,
  lockMoves: true,
  fixedTactic: "defensiva",
  defaultStance: "orthodox",
  defaultGuard: "alta",
  gateByWinPercent: true,
  tacticsOnlyPreview: true,
  rivalPlans: {
    "1": fight1RivalPlan("ofensiva"),
    "2": fight1RivalPlan("normal"),
    "3": fight1RivalPlan("defensiva"),
  },
  confirmLabel: "Listo",
};

function configure(tutorial: PrepTutorialOpts | null = null, rounds = 3) {
  usePreparationStore.getState().configureMatch({
    matchId: "m1",
    eventType: "friendly",
    rounds,
    player,
    rival,
    tutorial,
  });
}

function assign(slot: number, kind: "offense" | "defense", id: string | null) {
  const s = usePreparationStore.getState();
  s.openSlotModal(slot, kind);
  usePreparationStore.getState().assignSlot(id);
}

beforeEach(() => {
  usePreparationStore.getState().reset();
});

describe("prep: golpes editables por round", () => {
  it("el round 1 se copia a todos por defecto", () => {
    configure();
    assign(1, "offense", "jab");
    assign(5, "defense", "esquiva");
    const { plansByRound } = usePreparationStore.getState();
    for (const r of ["1", "2", "3"]) {
      expect(plansByRound[r]?.slot1).toBe("jab");
      expect(plansByRound[r]?.slot5).toBe("esquiva");
    }
  });

  it("editar otro round solo cambia ese round y deja de seguir al round 1", () => {
    configure();
    assign(1, "offense", "jab");
    usePreparationStore.getState().setRound(2);
    assign(1, "offense", "hook");

    let s = usePreparationStore.getState();
    expect(s.plansByRound["1"]?.slot1).toBe("jab");
    expect(s.plansByRound["2"]?.slot1).toBe("hook");
    expect(s.plansByRound["3"]?.slot1).toBe("jab");
    expect(s.customRounds["2"]).toBe(true);

    // Later round-1 edits skip the customised round.
    usePreparationStore.getState().setRound(1);
    assign(2, "offense", "uppercut");
    s = usePreparationStore.getState();
    expect(s.plansByRound["2"]?.slot2).toBe("cross");
    expect(s.plansByRound["3"]?.slot2).toBe("uppercut");
  });

  it("igualar al round 1 y copiar a todos", () => {
    configure();
    assign(1, "offense", "jab");
    usePreparationStore.getState().setRound(3);
    assign(1, "offense", "uppercut");
    usePreparationStore.getState().resetRoundToFirst();
    let s = usePreparationStore.getState();
    expect(s.plansByRound["3"]?.slot1).toBe("jab");
    expect(s.customRounds["3"]).toBeUndefined();

    usePreparationStore.getState().setRound(2);
    assign(1, "offense", "hook");
    usePreparationStore.getState().copyMovesToAllRounds();
    s = usePreparationStore.getState();
    for (const r of ["1", "2", "3"]) expect(s.plansByRound[r]?.slot1).toBe("hook");
    expect(s.customRounds).toEqual({});
  });

  it("combo y vaciar respetan el round editado", () => {
    configure();
    usePreparationStore.getState().setRound(2);
    usePreparationStore.getState().setComboSlot("jab_jab");
    let s = usePreparationStore.getState();
    expect(s.plansByRound["1"]?.combo ?? null).toBeNull();
    expect(s.plansByRound["2"]?.combo).toBe("jab_jab");

    usePreparationStore.getState().setRound(1);
    assign(1, "offense", "jab");
    usePreparationStore.getState().clearMoveSlots();
    s = usePreparationStore.getState();
    expect(s.plansByRound["1"]?.slot1).toBeNull();
    expect(s.plansByRound["2"]?.combo).toBe("jab_jab");
  });

  it("el plan confirmado lleva golpes distintos por round", () => {
    configure();
    assign(1, "offense", "jab");
    usePreparationStore.getState().setRound(3);
    assign(1, "offense", "hook");
    const confirmed = usePreparationStore.getState().confirmFight();
    expect(confirmed.plansByRound["1"]?.slot1).toBe("jab");
    expect(confirmed.plansByRound["2"]?.slot1).toBe("jab");
    expect(confirmed.plansByRound["3"]?.slot1).toBe("hook");
  });

  it("UI: chips de round muestran Base / Igual a R1 / Propio", async () => {
    const user = userEvent.setup();
    configure();
    render(<RoundPreparation />);
    expect(screen.getByTestId("round-chip-1")).toHaveTextContent("Base");
    expect(screen.getByTestId("round-chip-2")).toHaveTextContent("Igual a R1");

    await user.click(screen.getByTestId("round-chip-2"));
    expect(usePreparationStore.getState().round).toBe(2);
    await user.click(screen.getByTestId("offense-slot-1"));
    await user.click(screen.getByTestId("pick-hook"));

    expect(screen.getByTestId("round-chip-2")).toHaveTextContent("Propio");
    expect(screen.getByTestId("round-chip-3")).toHaveTextContent("Igual a R1");
    expect(screen.getByTestId("round-moves-status")).toHaveTextContent(
      /round 2 tiene sus propios golpes/i,
    );
    await user.click(screen.getByTestId("reset-round-to-first"));
    expect(screen.getByTestId("round-chip-2")).toHaveTextContent("Igual a R1");
  });
});

describe("tutorial pelea 1: plan pedido por round", () => {
  it("Listo queda apagado hasta que la táctica de cada round sube el % de victoria", async () => {
    const user = userEvent.setup();
    configure(fight1Tutorial);
    render(<RoundPreparation />);

    expect(screen.getByTestId("prep-orders-popup")).toHaveTextContent(
      /se decide por la táctica/i,
    );
    await user.click(screen.getByTestId("prep-orders-ok"));
    expect(screen.getByTestId("tutorial-tactic-guide")).toBeInTheDocument();
    expect(screen.getByTestId("prep-confirm")).toBeDisabled();
    expect(screen.getByTestId("prep-confirm")).toHaveTextContent("Listo");
    expect(screen.getByTestId("prep-required-plan")).toHaveTextContent(
      /victoria estimada llegue a/i,
    );

    await user.click(screen.getByTestId("tactic-picker-defensiva"));
    expect(screen.getByTestId("prep-confirm")).toBeDisabled();

    await user.click(screen.getByTestId("round-chip-2"));
    await user.click(screen.getByTestId("tactic-picker-ofensiva"));
    await user.click(screen.getByTestId("round-chip-3"));
    await user.click(screen.getByTestId("tactic-picker-normal"));

    expect(screen.getByTestId("prep-confirm")).not.toBeDisabled();
  });

  it("pelea 2: Listo se activa con táctica defensiva y la guardia que sube el %", async () => {
    const user = userEvent.setup();
    const rivalPlan = fight1RivalPlan("ofensiva");
    configure({
      ...fight1Tutorial,
      fightIndex: 2,
      lockStanceGuard: false,
      lockMoves: false,
      percentsEnabled: true,
      gateByWinPercent: true,
      tacticsOnlyPreview: false,
      syncRoundChoices: true,
      popupBody: "Pelea 2: además de la táctica, ahora cuenta la guardia.",
      rivalPlans: { "1": rivalPlan, "2": rivalPlan, "3": rivalPlan },
    });
    render(<RoundPreparation />);
    await user.click(screen.getByTestId("prep-orders-ok"));
    expect(screen.getByTestId("tutorial-guard-guide")).toBeInTheDocument();
    expect(screen.getByTestId("prep-confirm")).toBeDisabled();

    await user.click(screen.getByTestId("tactic-picker-defensiva"));
    expect(screen.getByTestId("prep-confirm")).toBeDisabled();
    await user.click(screen.getByTestId("guard-picker-philly_shell"));
    expect(screen.getByTestId("prep-confirm")).not.toBeDisabled();
  });

  it("sin guía fuera del tutorial", () => {
    configure();
    render(<RoundPreparation />);
    expect(screen.queryByTestId("tutorial-round-edit-guide")).toBeNull();
    expect(screen.getByTestId("round-chips")).toBeInTheDocument();
  });
});
