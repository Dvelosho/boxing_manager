import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { RoundPreparation } from "../src/components/preparation/RoundPreparation";
import { usePreparationStore } from "../src/stores/preparationStore";

const playerBase = {
  id: "p1",
  name: "Novato",
  imageUrl: null,
  fuerza: 50,
  agilidad: 52,
  vitalidad: 48,
  style: "estilista",
  availableStyles: ["estilista"],
  learnedStances: ["orthodox", "southpaw"],
  learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
  skills: {
    jab: 35,
    cross: 32,
    hook: 30,
    uppercut: 28,
    esquiva: 20,
    clinch: 20,
  },
  combosSkill: 15,
  learnedCombos: ["jab_cross"],
};

const rivalBase = {
  id: "r1",
  name: "Rival",
  imageUrl: null,
  fuerza: 48,
  agilidad: 48,
  vitalidad: 48,
  style: "fajador",
  availableStyles: ["fajador"],
  learnedStances: ["orthodox"],
  learnedGuards: ["alta"],
  skills: { jab: 30, cross: 30 },
  combosSkill: 10,
  learnedCombos: [],
};

beforeEach(() => {
  usePreparationStore.getState().reset();
});

describe("tutorial prep lote B", () => {
  it("pelea 1: 2 of + Esquivar, táctica fija defensiva, combo bloqueado, sin estilo", async () => {
    const user = userEvent.setup();
    usePreparationStore.getState().configureMatch({
      matchId: "tut-1",
      eventType: "friendly",
      rounds: 3,
      player: playerBase,
      rival: rivalBase,
      tutorial: {
        fightIndex: 1,
        activeOffenseSlots: tutorialConfig.fight1ActiveOffenseSlots,
        activeDefenseSlots: tutorialConfig.fight1ActiveDefenseSlots,
        comboSlotEnabled: false,
        visibleMoveIds: ["jab", "cross"],
        introHint: tutorialConfig.copy.fight1SlotsHint,
        guardStanceHint: tutorialConfig.copy.guardStanceExplain,
        comboHint: tutorialConfig.copy.comboSlotHint,
        tacticHint: tutorialConfig.copy.tacticLockedHint,
        percentsHint: null,
        percentsEnabled: false,
        lockStanceGuard: true,
        lockTactic: true,
        fixedTactic: tutorialConfig.defaultTactic,
        defaultStance: tutorialConfig.defaultStance,
        defaultGuard: tutorialConfig.defaultGuard,
      },
    });

    render(<RoundPreparation />);
    expect(screen.queryByTestId("tutorial-prep-popup")).not.toBeInTheDocument();

    expect(screen.queryByTestId("player-style-picker")).not.toBeInTheDocument();
    expect(screen.queryByText(/Estilo:/i)).not.toBeInTheDocument();

    expect(screen.getByTestId("offense-slot-1")).toBeInTheDocument();
    expect(screen.getByTestId("offense-slot-2")).toBeInTheDocument();
    expect(screen.getByTestId("slot-locked-offense-3")).toBeInTheDocument();
    expect(screen.getByTestId("slot-locked-offense-4")).toBeInTheDocument();
    expect(screen.getByTestId("defense-slot-1")).toBeInTheDocument();
    expect(screen.getByTestId("slot-locked-defense-2")).toBeInTheDocument();
    await user.click(screen.getByTestId("defense-slot-1"));
    expect(screen.getByTestId("pick-esquiva")).toBeInTheDocument();
    expect(screen.queryByTestId("pick-footwork_out")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/i }));
    expect(screen.queryByTestId("percent-round-controls")).not.toBeInTheDocument();

    expect(screen.getByTestId("combo-slot")).toBeDisabled();
    expect(screen.getByTestId("tactic-picker")).toHaveTextContent(
      /se desbloquea después/i,
    );
    expect(usePreparationStore.getState().plan.tactica).toBe("defensiva");

    await user.click(screen.getByTestId("tactic-picker-ofensiva"));
    expect(usePreparationStore.getState().plan.tactica).toBe("defensiva");
  });

  it("pelea 2: 4+2, táctica editable con tip RPS, combo on, sin estilo", async () => {
    const user = userEvent.setup();
    usePreparationStore.getState().configureMatch({
      matchId: "tut-2",
      eventType: "friendly",
      rounds: 3,
      player: playerBase,
      rival: rivalBase,
      tutorial: {
        fightIndex: 2,
        activeOffenseSlots: tutorialConfig.fight2ActiveSlots,
        activeDefenseSlots: tutorialConfig.fight2ActiveDefenseSlots,
        comboSlotEnabled: true,
        visibleMoveIds: [...tutorialConfig.basicMoves],
        introHint: tutorialConfig.copy.fight2SlotsHint,
        guardStanceHint: tutorialConfig.copy.guardStanceExplain,
        comboHint: tutorialConfig.copy.comboUnlockedHint,
        tacticHint: tutorialConfig.copy.tacticRpsExplain,
        percentsHint: tutorialConfig.copy.slotPercentsExplain,
        percentsEnabled: true,
        lockStanceGuard: false,
        lockTactic: false,
        fixedTactic: "normal",
        defaultStance: tutorialConfig.defaultStance,
        defaultGuard: tutorialConfig.defaultGuard,
      },
    });

    render(<RoundPreparation />);
    expect(screen.queryByTestId("tutorial-tactic-hint")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tutorial-prep-hint")).not.toBeInTheDocument();
    expect(screen.queryByTestId("tutorial-prep-popup")).not.toBeInTheDocument();

    expect(screen.queryByTestId("player-style-picker")).not.toBeInTheDocument();
    const offense = within(screen.getByTestId("offense-slots")).getAllByRole(
      "button",
    );
    const defense = within(screen.getByTestId("defense-slots")).getAllByRole(
      "button",
    );
    expect(offense).toHaveLength(4);
    expect(defense).toHaveLength(2);
    expect(screen.queryByTestId("slot-locked-offense-1")).not.toBeInTheDocument();
    expect(screen.getByTestId("combo-slot")).not.toBeDisabled();

    await user.click(screen.getByTestId("tactic-picker-ofensiva"));
    expect(usePreparationStore.getState().plan.tactica).toBe("ofensiva");

    await user.click(screen.getByTestId("defense-slot-1"));
    expect(screen.getByTestId("pick-esquiva")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/i }));
  });

  it("pelea 2: con Salir entrenado aparece en el picker defensivo", async () => {
    const user = userEvent.setup();
    usePreparationStore.getState().configureMatch({
      matchId: "tut-2-salir",
      eventType: "friendly",
      rounds: 3,
      player: {
        ...playerBase,
        skills: { ...playerBase.skills, footwork_out: 28 },
      },
      rival: rivalBase,
      tutorial: {
        fightIndex: 2,
        activeOffenseSlots: tutorialConfig.fight2ActiveSlots,
        activeDefenseSlots: tutorialConfig.fight2ActiveDefenseSlots,
        comboSlotEnabled: true,
        visibleMoveIds: [...tutorialConfig.basicMoves],
        introHint: tutorialConfig.copy.fight2SlotsHint,
        guardStanceHint: tutorialConfig.copy.guardStanceExplain,
        comboHint: tutorialConfig.copy.comboUnlockedHint,
        tacticHint: tutorialConfig.copy.tacticRpsExplain,
        percentsHint: tutorialConfig.copy.slotPercentsExplain,
        percentsEnabled: true,
        lockStanceGuard: false,
        lockTactic: false,
        fixedTactic: "normal",
        defaultStance: tutorialConfig.defaultStance,
        defaultGuard: tutorialConfig.defaultGuard,
      },
    });

    render(<RoundPreparation />);
    await user.click(screen.getByTestId("defense-slot-1"));
    expect(screen.getByTestId("pick-esquiva")).toBeInTheDocument();
    expect(screen.getByTestId("pick-footwork_out")).toBeInTheDocument();
  });

  it("pelea 2: sin Salir entrenado no aparece en el picker defensivo", async () => {
    const user = userEvent.setup();
    const { clinch: _clinch, ...offenseOnly } = playerBase.skills;
    usePreparationStore.getState().configureMatch({
      matchId: "tut-2-locked",
      eventType: "friendly",
      rounds: 3,
      player: { ...playerBase, skills: offenseOnly },
      rival: rivalBase,
      tutorial: {
        fightIndex: 2,
        activeOffenseSlots: tutorialConfig.fight2ActiveSlots,
        activeDefenseSlots: tutorialConfig.fight2ActiveDefenseSlots,
        comboSlotEnabled: true,
        visibleMoveIds: [...tutorialConfig.basicMoves],
        introHint: tutorialConfig.copy.fight2SlotsHint,
        guardStanceHint: tutorialConfig.copy.guardStanceExplain,
        comboHint: tutorialConfig.copy.comboUnlockedHint,
        tacticHint: tutorialConfig.copy.tacticRpsExplain,
        percentsHint: tutorialConfig.copy.slotPercentsExplain,
        percentsEnabled: true,
        lockStanceGuard: false,
        lockTactic: false,
        fixedTactic: "normal",
        defaultStance: tutorialConfig.defaultStance,
        defaultGuard: tutorialConfig.defaultGuard,
      },
    });

    render(<RoundPreparation />);
    await user.click(screen.getByTestId("defense-slot-1"));
    expect(screen.getByTestId("pick-esquiva")).toBeInTheDocument();
    expect(screen.queryByTestId("pick-footwork_out")).not.toBeInTheDocument();
  });
});
