import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { faceFromTemplate, faceKey } from "../src/data/boxerFaces";
import { emptyGymLogo } from "../src/data/gymLogo";
import { RoundPreparation } from "../src/components/preparation/RoundPreparation";
import { usePreparationStore } from "../src/stores/preparationStore";

beforeEach(() => {
  usePreparationStore.getState().reset();
});

describe("RoundPreparation", () => {
  it("muestra fichas, 4 ofensivos + 2 defensivos + combo y confirma pelea", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(<RoundPreparation onConfirm={onConfirm} />);

    expect(screen.getByTestId("round-preparation")).toBeInTheDocument();
    expect(screen.getByTestId("player-ficha")).toBeInTheDocument();
    expect(screen.getByTestId("rival-ficha")).toBeInTheDocument();
    expect(screen.getByTestId("player-portrait")).toBeInTheDocument();
    expect(screen.getByTestId("player-face")).toBeInTheDocument();
    expect(screen.getByTestId("rival-face")).toBeInTheDocument();
    expect(screen.getAllByText("Fuerza").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("round-nav")).toHaveTextContent(/Round 1/);

    const offense = within(screen.getByTestId("offense-slots")).getAllByRole(
      "button",
    );
    const defense = within(screen.getByTestId("defense-slots")).getAllByRole(
      "button",
    );
    expect(offense).toHaveLength(4);
    expect(defense).toHaveLength(2);
    expect(screen.getByTestId("combo-slot")).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Elegir golpe ofensivo slot 1/i }),
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/i }));

    await user.click(
      screen.getByRole("button", { name: /Elegir golpe ofensivo slot 1/i }),
    );
    await user.click(screen.getByTestId("pick-jab"));
    expect(screen.getByTestId("offense-slot-1-distance")).toHaveTextContent(
      "Media · Lejos",
    );

    await user.click(screen.getByRole("button", { name: /Confirmar pelea/i }));
    expect(onConfirm).toHaveBeenCalled();
    const confirmed = onConfirm.mock.calls[0]![0];
    expect(confirmed.rounds).toBe(3);
    expect(confirmed.plansByRound["1"]).toBeTruthy();
    expect(usePreparationStore.getState().confirmed).not.toBeNull();
  });

  it("navega entre rounds y guarda táctica por round (sin postura)", async () => {
    const user = userEvent.setup();
    render(<RoundPreparation />);

    expect(screen.queryByTestId("stance-picker")).not.toBeInTheDocument();
    expect(screen.getByTestId("tactic-picker")).toBeInTheDocument();
    expect(screen.getByTestId("win-percent-preview")).toBeInTheDocument();

    await user.click(screen.getByTestId("tactic-picker-ofensiva"));
    expect(usePreparationStore.getState().plan.tactica).toBe("ofensiva");
    expect(usePreparationStore.getState().plan.postura).toBe("orthodox");

    await user.click(screen.getByRole("button", { name: /Round siguiente/i }));
    expect(screen.getByTestId("round-nav")).toHaveTextContent(/Round 2/);
    expect(usePreparationStore.getState().plan.tactica).toBe("normal");

    await user.click(screen.getByRole("button", { name: /Round anterior/i }));
    expect(usePreparationStore.getState().plan.tactica).toBe("ofensiva");
  });

  it("cambia el tinte de fondo por round desde la sección Round", async () => {
    const user = userEvent.setup();
    render(<RoundPreparation />);

    const panel = screen.getByTestId("round-tint-panel");
    expect(panel).toHaveAttribute("data-round", "1");
    expect(panel).toHaveAttribute("data-round-tint", "round-1");
    const tint1 = panel.style.backgroundColor;
    expect(tint1).toBeTruthy();
    expect(within(panel).getByTestId("round-nav")).toBeInTheDocument();
    expect(within(panel).getByTestId("offense-slots")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Round siguiente/i }));
    expect(panel).toHaveAttribute("data-round", "2");
    expect(panel).toHaveAttribute("data-round-tint", "round-2");
    expect(panel.style.backgroundColor).not.toBe(tint1);

    await user.click(screen.getByRole("button", { name: /Round siguiente/i }));
    expect(panel).toHaveAttribute("data-round", "3");
    expect(panel).toHaveAttribute("data-round-tint", "round-3");
    expect(panel.style.backgroundColor).not.toBe(tint1);
  });

  it("muestra el estilo del jugador sin selector para cambiarlo", () => {
    render(<RoundPreparation />);
    expect(usePreparationStore.getState().player.style).toBe("estilista");
    expect(screen.getByTestId("player-ficha")).toHaveTextContent(/Estilo:/i);
    expect(screen.queryByTestId("player-style-picker")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Estilo siguiente/i }),
    ).not.toBeInTheDocument();
  });

  it("modal ofensivo solo lista moves ofensivos learned; defensivos aparte", async () => {
    const user = userEvent.setup();
    usePreparationStore.getState().configureMatch({
      matchId: "novice-1",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "p1",
        name: "Novato",
        imageUrl: null,
        fuerza: 45,
        agilidad: 45,
        vitalidad: 45,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta", "philly_shell"],
        skills: {
          jab: 30,
          hook: 30,
          esquiva: 20,
          juegoPies: 20,
          clinch: 20,
        },
        combosSkill: 10,
        learnedCombos: [],
      },
      rival: {
        id: "r1",
        name: "Rival",
        imageUrl: null,
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        style: "fajador",
        availableStyles: ["fajador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["baja"],
        skills: { jab: 40, cross: 40 },
        combosSkill: 10,
        learnedCombos: [],
      },
    });
    render(<RoundPreparation />);

    expect(usePreparationStore.getState().plan.guardia).toBe("alta");

    await user.click(
      screen.getByRole("button", { name: /Elegir golpe ofensivo slot 1/i }),
    );
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByTestId("pick-jab")).toBeInTheDocument();
    expect(within(dialog).getByTestId("pick-hook")).toBeInTheDocument();
    expect(within(dialog).getByTestId("formula-jab")).toHaveTextContent(
      /daño|energía/i,
    );
    expect(within(dialog).getByTestId("formula-jab")).toHaveTextContent(
      "Media · Lejos",
    );
    expect(within(dialog).getByTestId("formula-hook")).toHaveTextContent(
      "Cerca · Media",
    );
    expect(within(dialog).queryByTestId("pick-cross")).not.toBeInTheDocument();
    expect(
      within(dialog).queryByTestId("pick-uppercut"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByTestId("pick-overhand"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByTestId("pick-jab_fuerte"),
    ).not.toBeInTheDocument();
    // Defenses belong in the defense picker, not offense.
    expect(within(dialog).queryByTestId("pick-esquiva")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Cerrar/i }));

    await user.click(
      screen.getByRole("button", {
        name: /Elegir movimiento defensivo slot 1/i,
      }),
    );
    const defDialog = screen.getByRole("dialog");
    expect(within(defDialog).getByTestId("pick-esquiva")).toBeInTheDocument();
    expect(within(defDialog).getByTestId("pick-juegoPies")).toBeInTheDocument();
    expect(within(defDialog).getByTestId("pick-clinch")).toBeInTheDocument();
    expect(
      within(defDialog).queryByTestId("pick-esquiva_adelante"),
    ).not.toBeInTheDocument();
    expect(within(defDialog).queryByTestId("pick-jab")).not.toBeInTheDocument();
  });

  it("intercambia un movimiento ya puesto; jab y jab fuerte sí; combo de desbloqueados", async () => {
    const user = userEvent.setup();
    usePreparationStore.getState().configureMatch({
      matchId: "uniq-1",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "p1",
        name: "Pro",
        imageUrl: null,
        fuerza: 70,
        agilidad: 70,
        vitalidad: 70,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta"],
        skills: { jab: 100, jab_fuerte: 40, cross: 40 },
        combosSkill: 15,
        learnedCombos: ["jab_jab", "jab_cross"],
      },
      rival: {
        id: "r1",
        name: "Rival",
        imageUrl: null,
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        style: "fajador",
        availableStyles: ["fajador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["baja"],
        skills: { jab: 40 },
        combosSkill: 10,
        learnedCombos: [],
      },
    });
    render(<RoundPreparation />);

    await user.click(
      screen.getByRole("button", { name: /Elegir golpe ofensivo slot 1/i }),
    );
    await user.click(screen.getByTestId("pick-jab"));
    expect(usePreparationStore.getState().plan.slot1).toBe("jab");

    await user.click(
      screen.getByRole("button", { name: /Elegir golpe ofensivo slot 2/i }),
    );
    expect(screen.getByTestId("pick-jab")).not.toBeDisabled();
    await user.click(screen.getByTestId("pick-jab"));
    expect(usePreparationStore.getState().plan.slot1).toBe("jab_fuerte");
    expect(usePreparationStore.getState().plan.slot2).toBe("jab");

    await user.click(
      screen.getByRole("button", { name: /Elegir golpe ofensivo slot 2/i }),
    );
    await user.click(screen.getByTestId("pick-jab_fuerte"));
    expect(usePreparationStore.getState().plan.slot2).toBe("jab_fuerte");

    await user.click(screen.getByTestId("combo-slot"));
    expect(screen.getByTestId("pick-combo-jab_cross")).toBeInTheDocument();
    await user.click(screen.getByTestId("pick-combo-jab_cross"));
    expect(usePreparationStore.getState().plan.combo).toBe("jab_cross");
    expect(usePreparationStore.getState().plansByRound["2"]?.combo).toBe(
      "jab_cross",
    );

    await user.click(screen.getByTestId("clear-slots"));
    expect(usePreparationStore.getState().plan.slot1).toBeNull();
    expect(usePreparationStore.getState().plan.slot2).toBeNull();
    expect(usePreparationStore.getState().plan.combo).toBeNull();
  });

  it("carga el preset principal en configureMatch", () => {
    usePreparationStore.getState().configureMatch({
      matchId: "preset-1",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "p1",
        name: "Con preset",
        imageUrl: null,
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta"],
        skills: { jab: 40 },
        combosSkill: 10,
        learnedCombos: [],
      },
      rival: {
        id: "r1",
        name: "Rival",
        imageUrl: null,
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        style: "fajador",
        availableStyles: ["fajador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["baja"],
        skills: { jab: 40 },
        combosSkill: 10,
        learnedCombos: [],
      },
      primaryPreset: {
        id: "pr1",
        name: "Principal",
        plan: {
          postura: "southpaw",
          guardia: "baja",
          slot1: "jab",
          slot2: null,
          slot3: null,
          slot4: null,
          slot5: "esquiva",
          slot6: null,
          slot7: null,
          combo: "jab_jab",
          tactica: "ofensiva",
        },
      },
    });
    const plan = usePreparationStore.getState().plan;
    expect(plan.postura).toBe("orthodox");
    expect(plan.guardia).toBe("baja");
    expect(plan.tactica).toBe("ofensiva");
    expect(plan.slot1).toBe("jab");
    expect(plan.slot5).toBe("esquiva");
    expect(plan.combo).toBe("jab_jab");
    expect(usePreparationStore.getState().plansByRound["3"]?.slot1).toBe("jab");
  });

  it("muestra caras (con fallback) y tolera logo de gym ausente o presente", () => {
    const face = faceFromTemplate("t-novato");
    usePreparationStore.getState().configureMatch({
      matchId: "faces-1",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "p-face",
        name: "Con cara",
        imageUrl: null,
        face,
        fuerza: 50,
        agilidad: 50,
        vitalidad: 50,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta"],
        skills: { jab: 30 },
        combosSkill: 10,
        learnedCombos: [],
      },
      rival: {
        id: "r-face",
        name: "Sin cara",
        imageUrl: null,
        gymLogo: emptyGymLogo(),
        fuerza: 48,
        agilidad: 48,
        vitalidad: 48,
        style: "fajador",
        availableStyles: ["fajador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta"],
        skills: { jab: 30 },
        combosSkill: 10,
        learnedCombos: [],
      },
    });
    render(<RoundPreparation />);
    expect(screen.getByTestId("player-face")).toHaveAttribute(
      "data-face-id",
      faceKey(face),
    );
    expect(screen.getByTestId("rival-face")).toHaveAttribute("data-face-id");
    expect(screen.getByTestId("rival-gym-logo")).toBeInTheDocument();
    expect(screen.queryByTestId("player-gym-logo")).not.toBeInTheDocument();
  });

  it("muestra pista de guardia contra el estilo del rival", () => {
    usePreparationStore.setState({
      rival: {
        ...usePreparationStore.getState().rival,
        style: "fajador",
      },
    });
    render(<RoundPreparation />);
    const tip = screen.getByTestId("guard-style-tip");
    expect(tip).toHaveTextContent(/fajador/i);
    expect(tip).toHaveTextContent(/Philly Shell|cruzada/i);
  });

  it("permite minimizar Táctica y Guardia por round", async () => {
    const user = userEvent.setup();
    render(<RoundPreparation />);

    expect(screen.getByTestId("tactic-panel")).toBeInTheDocument();
    expect(screen.getByTestId("guard-panel")).toBeInTheDocument();

    await user.click(screen.getByTestId("tactic-toggle"));
    expect(screen.queryByTestId("tactic-panel")).not.toBeInTheDocument();
    expect(screen.getByTestId("guard-panel")).toBeInTheDocument();

    await user.click(screen.getByTestId("guard-toggle"));
    expect(screen.queryByTestId("guard-panel")).not.toBeInTheDocument();

    await user.click(screen.getByTestId("tactic-toggle"));
    expect(screen.getByTestId("tactic-panel")).toBeInTheDocument();
  });

  it("pelea 2 tutorial: tip defensiva — % gana con rival ofensiva fijo", async () => {
    const user = userEvent.setup();
    const equal = {
      fuerza: 50,
      agilidad: 50,
      vitalidad: 50,
      skills: {
        jab: 40,
        cross: 40,
        hook: 40,
        uppercut: 40,
        esquiva: 40,
        bloqueo: 40,
      },
    };
    const ofensivaPlan = {
      postura: "orthodox" as const,
      guardia: "alta",
      slot1: "jab",
      slot2: "cross",
      slot3: "hook",
      slot4: null,
      slot5: "esquiva",
      slot6: null,
      slot7: null,
      combo: null,
      tactica: "ofensiva" as const,
    };
    usePreparationStore.getState().configureMatch({
      matchId: "tut-fight2",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "p1",
        name: "Tutorial",
        imageUrl: null,
        ...equal,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta", "baja"],
        combosSkill: 20,
        learnedCombos: [],
      },
      rival: {
        id: "r1",
        name: "Rival",
        imageUrl: null,
        ...equal,
        style: "contragolpeador",
        availableStyles: ["contragolpeador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta"],
        combosSkill: 20,
        learnedCombos: [],
      },
      tutorial: {
        fightIndex: 2,
        activeOffenseSlots: 4,
        activeDefenseSlots: 2,
        comboSlotEnabled: true,
        visibleMoveIds: null,
        introHint: null,
        popupBody: null,
        guidedRoundEdit: false,
        guardStanceHint: null,
        comboHint: null,
        tacticHint: "tip",
        percentsHint: "tip",
        percentsEnabled: true,
        lockStanceGuard: false,
        lockTactic: false,
        fixedTactic: "defensiva",
        defaultStance: "orthodox",
        defaultGuard: "alta",
        rivalPlanHint: "rival ofensiva → defensiva",
        rivalPlans: {
          "1": ofensivaPlan,
          "2": ofensivaPlan,
          "3": ofensivaPlan,
        },
      },
    });
    render(<RoundPreparation />);

    await user.click(screen.getByTestId("tactic-picker-ofensiva"));
    const offensivePct = Number(
      screen.getByTestId("win-percent-preview").textContent?.replace(/\D/g, ""),
    );
    await user.click(screen.getByTestId("tactic-picker-defensiva"));
    const defensivePct = Number(
      screen.getByTestId("win-percent-preview").textContent?.replace(/\D/g, ""),
    );
    expect(defensivePct).toBeGreaterThan(offensivePct);
  });
});
