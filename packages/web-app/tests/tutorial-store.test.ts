import { beforeEach, describe, expect, it } from "vitest";
import { getSpecialEvent } from "@boxing-manager/sim-core/career";
import {
  TUTORIAL_STYLES,
  tutorialConfig,
} from "@boxing-manager/sim-core/tutorial";
import { useManagerStore } from "../src/stores/managerStore";

const store = () => useManagerStore.getState();

function seedGym() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-tutorial");
  store().setGym({
    name: "Gym Tutorial",
    city: "Santiago",
    country: "Chile",
  });
  useManagerStore.setState({
    gameDate: "2026-04-01",
    gymState: {
      ...store().gymState,
      cash: 1000,
      weekBalanceStart: 1000,
      asOf: "2026-04-01",
      weekStart: "2026-04-01",
      lastActivityDate: "2026-04-01",
    },
  });
}

function firstBoxer() {
  return store().addBoxer({
    name: "Nico Rojas",
    nickname: "El Novato",
    weightClass: "ligero",
    fuerza: 50,
    agilidad: 55,
    vitalidad: 48,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 35, cross: 32, hook: 28, uppercut: 25 },
    age: 20,
  });
}

describe("tutorial torneo post-onboarding", () => {
  beforeEach(() => {
    seedGym();
  });

  it("al crear el primer boxeador llega el correo de invitación", () => {
    const boxer = firstBoxer();
    const tutorial = store().tutorial;
    expect(tutorial.status).toBe("offered");
    expect(tutorial.boxerId).toBe(boxer.id);
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial");
    expect(mail?.status).toBe("pendiente");
    expect(mail?.payload.boxerId).toBe(boxer.id);
  });

  it("aceptar agenda 3 peleas fijas con premios iguales gane/pierda", () => {
    firstBoxer();
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    const res = store().acceptTutorial(mail.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.fightIds).toHaveLength(3);
    expect(store().tutorial.status).toBe("active");
    expect(store().tutorial.phase).toBe("intro");
    expect(store().tutorial.nutritionLocked).toBe(true);

    const events = res.fightIds.map((id) => store().getEvent(id)!);
    expect(events.map((e) => e.date)).toEqual([
      "2026-04-01",
      "2026-04-03",
      "2026-04-05",
    ]);
    for (const e of events) {
      const special = getSpecialEvent(e.specialEventId!);
      expect(special?.fixedPrize).toBe(special?.loserPrize);
    }
    expect(store().tutorial.rivalIds).toHaveLength(3);
  });

  it("skip cancela el tutorial desde offered o active", () => {
    firstBoxer();
    expect(store().skipTutorial().ok).toBe(true);
    expect(store().tutorial.status).toBe("skipped");
    expect(store().tutorial.nutritionLocked).toBe(false);

    seedGym();
    firstBoxer();
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    store().acceptTutorial(mail.id);
    expect(store().skipTutorial().ok).toBe(true);
    expect(store().tutorial.status).toBe("skipped");
    for (const id of store().tutorial.fightIds) {
      const e = store().getEvent(id);
      expect(e?.status === "withdrawn" || e?.status === "done").toBe(true);
    }
  });

  it("intro → pelea 1 → train +2 días → pelea 2; nutrición bloqueada", () => {
    const boxer = firstBoxer();
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    store().acceptTutorial(mail.id);
    const intro = store().acknowledgeTutorialIntro();
    expect(intro.ok).toBe(true);
    if (!intro.ok) return;
    expect(store().tutorial.phase).toBe("fight1");

    const locked = store().setNutrition(boxer.id, { plan: "bajar" });
    expect(locked.ok).toBe(false);

    const event1 = store().getEvent(intro.eventId)!;
    store().finishEvent(event1.id, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial",
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.phase).toBe("train1");

    const before = store().getBoxer(boxer.id)!;
    const train = store().runTutorialTraining();
    expect(train.ok).toBe(true);
    if (!train.ok) return;
    expect(store().gameDate).toBe("2026-04-03");
    expect(store().tutorial.phase).toBe("fight2");
    const after = store().getBoxer(boxer.id)!;
    expect(after.agilidad).toBe(
      before.agilidad + tutorialConfig.trainingPrimaryGain.agilidad,
    );
    expect(train.nextEventId).toBe(store().tutorial.fightIds[1]);
  });

  it("pelea 3 paga bonus de torneo gane o pierda y desbloquea nutrición", () => {
    firstBoxer();
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    store().acceptTutorial(mail.id);
    store().acknowledgeTutorialIntro();
    const fightIds = store().tutorial.fightIds;
    for (const id of fightIds.slice(0, 2)) {
      store().finishEvent(id!, {
        outcome: "win",
        method: "decision",
        summary: "ok",
        finishedAt: new Date().toISOString(),
      });
      store().runTutorialTraining();
    }
    expect(store().tutorial.phase).toBe("fight3");
    expect(TUTORIAL_STYLES.length).toBeGreaterThanOrEqual(4);

    const cashBefore = store().gymState.cash;
    store().finishEvent(fightIds[2]!, {
      outcome: "loss",
      method: "decision",
      summary: "derrota final",
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.status).toBe("completed");
    expect(store().tutorial.tournamentBonusPaid).toBe(true);
    expect(store().tutorial.nutritionLocked).toBe(false);
    expect(store().gymState.cash).toBeGreaterThanOrEqual(
      cashBefore + tutorialConfig.prizes.tournamentBonus,
    );
  });

  it("syncTutorialRivalStyle aplica el matchup fuego/planta", () => {
    firstBoxer();
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    store().acceptTutorial(mail.id);
    useManagerStore.setState({
      tutorial: { ...store().tutorial, phase: "fight3" },
    });
    expect(store().syncTutorialRivalStyle("estilista").ok).toBe(true);
    const rivalId = store().tutorial.rivalIds[2]!;
    expect(store().getBoxer(rivalId)?.style).toBe("fajador");
  });
});
