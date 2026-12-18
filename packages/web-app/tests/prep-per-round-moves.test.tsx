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

const fight1Tutorial: PrepTutorialOpts = {
  fightIndex: 1,
  activeOffenseSlots: tutorialConfig.fight1ActiveOffenseSlots,
  activeDefenseSlots: tutorialConfig.fight1ActiveDefenseSlots,
  comboSlotEnabled: false,
  visibleMoveIds: [...tutorialConfig.basicMoves],
  introHint: tutorialConfig.copy.fight1SlotsHint,
  popupBody: tutorialConfig.copy.fight1PrepIntro,
  guidedRoundEdit: true,
  guardStanceHint: null,
  comboHint: null,
  tacticHint: tutorialConfig.copy.tacticLockedHint,
  percentsHint: null,
  percentsEnabled: false,
  lockStanceGuard: true,
  lockTactic: true,
  fixedTactic: "defensiva",
  defaultStance: "orthodox",
  defaultGuard: "alta",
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
    assign(2, "offense", "cross");
    s = usePreparationStore.getState();
    expect(s.plansByRound["2"]?.slot2).toBeNull();
    expect(s.plansByRound["3"]?.slot2).toBe("cross");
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

describe("tutorial pelea 1: edición por round guiada", () => {
  it("sin popup modal; pasos pick → review → done", async () => {
    const user = userEvent.setup();
    configure(fight1Tutorial);
    render(<RoundPreparation />);

    expect(screen.queryByTestId("tutorial-prep-popup")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tutorial-prep-hint")).not.toBeInTheDocument();

    const guide = () => screen.getByTestId("tutorial-round-edit-guide");
    expect(guide()).toHaveAttribute("data-step", "pick");

    await user.click(screen.getByTestId("offense-slot-1"));
    await user.click(screen.getByTestId("pick-jab"));
    await user.click(screen.getByTestId("offense-slot-2"));
    await user.click(screen.getByTestId("pick-cross"));
    expect(screen.getByTestId("defense-slot-1")).toBeInTheDocument();
    await user.click(screen.getByTestId("defense-slot-1"));
    await user.click(screen.getByTestId("pick-esquiva"));
    expect(guide()).toHaveAttribute("data-step", "review");
    expect(guide()).toHaveTextContent(tutorialConfig.copy.roundEditStepReview);
    expect(screen.getByTestId("round-next").className).toMatch(/animate-pulse/);

    await user.click(screen.getByTestId("round-next"));
    await user.click(screen.getByTestId("offense-slot-2"));
    await user.click(screen.getByTestId("pick-hook"));
    expect(guide()).toHaveAttribute("data-step", "done");

    const plans = usePreparationStore.getState().plansByRound;
    expect(plans["1"]?.slot2).toBe("cross");
    expect(plans["2"]?.slot2).toBe("hook");
    expect(plans["3"]?.slot2).toBe("cross");
  });

  it("sin guía fuera del tutorial", () => {
    configure();
    render(<RoundPreparation />);
    expect(screen.queryByTestId("tutorial-round-edit-guide")).toBeNull();
    expect(screen.getByTestId("round-chips")).toBeInTheDocument();
  });
});
