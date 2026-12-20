import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { RoundPreparation } from "../src/components/preparation/RoundPreparation";
import { usePreparationStore } from "../src/stores/preparationStore";

describe("prep slot percents", () => {
  beforeEach(() => {
    usePreparationStore.getState().reset();
    usePreparationStore.getState().configureMatch({
      matchId: "pct-1",
      eventType: "friendly",
      rounds: 3,
      player: {
        id: "p",
        name: "Tú",
        imageUrl: null,
        fuerza: 60,
        agilidad: 55,
        vitalidad: 55,
        style: "estilista",
        availableStyles: ["estilista"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta"],
        skills: {
          jab: 40,
          cross: 35,
          hook: 30,
          uppercut: 25,
          esquiva: 20,
          guardia: 20,
        },
        combosSkill: 10,
        learnedCombos: ["jab_jab"],
      },
      rival: {
        id: "r",
        name: "Rival",
        imageUrl: null,
        fuerza: 55,
        agilidad: 55,
        vitalidad: 55,
        style: "fajador",
        availableStyles: ["fajador"],
        learnedStances: ["orthodox"],
        learnedGuards: ["alta"],
        skills: { jab: 30 },
        combosSkill: 5,
        learnedCombos: [],
      },
    });
    const store = usePreparationStore.getState();
    store.openSlotModal(1, "offense");
    store.assignSlot("jab");
    store.openSlotModal(2, "offense");
    store.assignSlot("uppercut");
    store.openSlotModal(5, "defense");
    store.assignSlot("esquiva");
  });

  it("shows sliders, summary and rebalances offense to 100", () => {
    render(<RoundPreparation />);

    expect(screen.getByTestId("percent-round-controls")).toBeInTheDocument();
    expect(screen.getByTestId("round-energy-summary")).toBeInTheDocument();
    expect(screen.getByTestId("offense-pct-1")).toHaveTextContent(/%/);
    expect(screen.queryByTestId("defense-percent-sliders")).not.toBeInTheDocument();

    usePreparationStore.getState().setSlotPercent("offense", 0, 70);

    const plan = usePreparationStore.getState().plan;
    expect(plan.pct1).toBe(70);
    expect(
      (plan.pct1 ?? 0) +
        (plan.pct2 ?? 0) +
        (plan.pct3 ?? 0) +
        (plan.pct4 ?? 0),
    ).toBe(100);
  });

  it("presets and copy from previous round", () => {
    usePreparationStore.getState().setSlotPercent("offense", 0, 80);
    const r1 = { ...usePreparationStore.getState().plan };
    usePreparationStore.getState().applyPercentPreset("mas_dano");
    const afterPreset = usePreparationStore.getState().plan;
    expect(
      (afterPreset.pct1 ?? 0) +
        (afterPreset.pct2 ?? 0) +
        (afterPreset.pct3 ?? 0) +
        (afterPreset.pct4 ?? 0),
    ).toBe(100);

    usePreparationStore.getState().setRound(2);
    usePreparationStore.getState().copyPercentsFromPreviousRound();
    // After preset on round 1, round 2 copy should match round 1 percents
    const r2 = usePreparationStore.getState().plan;
    expect(r2.pct1).toBe(afterPreset.pct1);
    expect(r2.pct2).toBe(afterPreset.pct2);
    void r1;
  });

  it("hides percent controls when the prep asks for it", () => {
    render(<RoundPreparation showPercents={false} />);
    expect(screen.queryByTestId("percent-round-controls")).not.toBeInTheDocument();
    expect(screen.queryByTestId("offense-percent-sliders")).not.toBeInTheDocument();
    expect(screen.queryByTestId("defense-percent-sliders")).not.toBeInTheDocument();
    expect(screen.getByTestId("offense-slot-1")).toBeInTheDocument();
  });

  it("syncs move slots across rounds but keeps percents per round", () => {
    usePreparationStore.getState().setSlotPercent("offense", 0, 60);
    usePreparationStore.getState().setRound(2);
    usePreparationStore.getState().applyPercentPreset("economico");
    usePreparationStore.getState().setRound(1);
    usePreparationStore.getState().openSlotModal(3, "offense");
    usePreparationStore.getState().assignSlot("hook");

    const s = usePreparationStore.getState();
    expect(s.plansByRound["1"]?.slot3).toBe("hook");
    expect(s.plansByRound["2"]?.slot3).toBe("hook");
    expect(s.plansByRound["1"]?.pct1).not.toBe(s.plansByRound["2"]?.pct1);
  });
});
