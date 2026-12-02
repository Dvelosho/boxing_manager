import { beforeEach, describe, expect, it } from "vitest";
import { chargeCash } from "@boxing-manager/sim-core/gym";
import { addDays } from "@boxing-manager/sim-core/training";
import { storyConfig } from "@boxing-manager/sim-core/storyEvents";
import { useManagerStore } from "../src/stores/managerStore";

const START = "2026-03-02";
const store = () => useManagerStore.getState();
const rest = (n: number) => Array.from({ length: n }, () => ({ sessions: [] }));

function seed(cash = 1000) {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-story");
  store().setGym({ name: "Gym Norte", city: "Santiago", country: "CL" });
  useManagerStore.setState({
    gameDate: START,
    gymState: {
      ...store().gymState,
      cash,
      weekBalanceStart: cash,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
      extraSlots: 1,
      popularity: 45,
    },
  });
  return store().addBoxer({
    name: "Sofía Vega",
    nickname: "La Flecha",
    weightClass: "ligero",
    fuerza: 45,
    agilidad: 70,
    vitalidad: 55,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 30, cross: 30 },
    age: 22,
  });
}

describe("story events in manager store", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("dispara el préstamo mafioso al primer saldo negativo y permite pelear", () => {
    const b = seed(80);
    useManagerStore.setState({
      gymState: chargeCash(store().gymState, {
        kind: "comida",
        label: "gasto",
        amount: 200,
        date: START,
      }),
    });
    // Advance calendar so syncStoryWorld runs (food/weekly path).
    const trained = store().trainBoxer(b.id, rest(1));
    expect(trained.ok).toBe(true);
    expect(store().story.mafiaStatus).toBe("active");
    expect(store().mailbox.items.some((m) => m.kind === "mafia")).toBe(true);

    const fight = store().fightMafia(b.id);
    expect(fight.ok).toBe(true);
    if (fight.ok) {
      expect(fight.rounds).toBeGreaterThanOrEqual(1);
      expect(store().story.mafiaStatus).toBe("resolved");
      const injured = store().getBoxer(b.id);
      expect(injured?.injury?.severity).toBeTruthy();
    }
  });

  it("segunda deuda tras resolver el préstamo es game over", () => {
    const b = seed(50);
    useManagerStore.setState({
      story: { ...store().story, mafiaStatus: "resolved" },
      gymState: chargeCash(store().gymState, {
        kind: "comida",
        label: "gasto",
        amount: 100,
        date: START,
      }),
    });
    store().trainBoxer(b.id, rest(1));
    expect(store().story.mafiaStatus).toBe("gameover");
    expect(store().trainBoxer(b.id, rest(1)).ok).toBe(false);
  });

  it("ofrece eventos de historia con fama/cupos y acepta fichaje gratis", () => {
    seed(1000);
    // Force offer pass without waiting for train (call via train rest).
    const b = store().roster()[0]!;
    store().trainBoxer(b.id, rest(1));
    const offers = store().mailbox.items.filter((m) => m.kind === "historia");
    expect(offers.length).toBeGreaterThan(0);
    const pareja = offers.find(
      (m) => m.kind === "historia" && m.payload.eventId === "pareja",
    );
    expect(pareja).toBeTruthy();
    const res = store().answerStoryMail(pareja!.id, true);
    expect(res.ok).toBe(true);
    if (res.ok && res.boxer) {
      const excellent = Math.max(
        res.boxer.fuerza,
        res.boxer.agilidad,
        res.boxer.vitalidad,
      );
      expect(excellent).toBeGreaterThanOrEqual(storyConfig.recruit.excellentStat[0]);
      expect(store().roster().length).toBe(2);
    }
  });

  it("acepta buff de pago con beneficio de comida/entrenamiento", () => {
    const b = seed(1000);
    store().trainBoxer(b.id, rest(1));
    const buffMail = store().mailbox.items.find(
      (m) => m.kind === "historia" && m.payload.eventId === "baile-viral",
    );
    expect(buffMail).toBeTruthy();
    const before = store().gymState.cash;
    const res = store().answerStoryMail(buffMail!.id, true);
    expect(res.ok).toBe(true);
    expect(store().gymState.cash).toBe(before - 220);
    expect(store().story.buffs.some((x) => x.id === "baile-viral")).toBe(true);
    expect(store().story.buffs[0]!.untilDate > store().gameDate).toBe(true);
    expect(addDays(store().gameDate, 1) < store().story.buffs[0]!.untilDate).toBe(
      true,
    );
  });
});
