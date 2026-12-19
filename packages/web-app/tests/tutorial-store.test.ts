import { beforeEach, describe, expect, it } from "vitest";
import { getSpecialEvent } from "@boxing-manager/sim-core/career";
import {
  remainingBasicMoves,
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
    countryId: "CL",
    cityId: "santiago",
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
    weightClass: "welter",
    fuerza: 50,
    agilidad: 55,
    vitalidad: 48,
    style: "estilista",
    learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
    learnedStances: ["orthodox", "southpaw"],
    skills: { jab: 35, cross: 32, esquiva: 20 },
    age: 20,
    heightCm: 175,
    tutorialChosenMoves: ["jab", "cross"],
  });
}

describe("tutorial v2 post-onboarding", () => {
  beforeEach(() => {
    seedGym();
  });

  it("al crear el primer boxeador llega el correo de intro", () => {
    const boxer = firstBoxer();
    const tutorial = store().tutorial;
    expect(tutorial.status).toBe("offered");
    expect(tutorial.boxerId).toBe(boxer.id);
    expect(tutorial.chosenMoves).toEqual(["jab", "cross"]);
    expect(tutorial.nutritionLocked).toBe(false);
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial");
    expect(mail?.status).toBe("pendiente");
    expect(mail?.payload.boxerId).toBe(boxer.id);
  });

  it("aceptar agenda pelea 1 sin avanzar gameDate; pelea 2 después del train", () => {
    const boxer = firstBoxer();
    expect((store().getBoxer(boxer.id)?.learnedCombos ?? []).length).toBeGreaterThan(
      0,
    );
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    const res = store().acceptTutorial(mail.id);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.fightIds).toHaveLength(1);
    expect(store().tutorial.status).toBe("active");
    expect(store().tutorial.phase).toBe("manager_talk");
    expect(store().tutorial.nutritionLocked).toBe(true);
    expect(store().gameDate).toBe("2026-04-01");
    expect(store().getBoxer(boxer.id)?.learnedCombos ?? []).toEqual([]);

    const event = store().getEvent(res.fightIds[0]!)!;
    expect(event.date).toBe("2026-04-01");
    const special = getSpecialEvent(event.specialEventId!);
    expect(special?.fixedPrize).toBe(special?.loserPrize);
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
  });

  it("flujo: charla → pelea 1 → train → pelea 2 → sponsor → train2 → pelea 3 → fin", () => {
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
      punches: { player: 40, rival: 28 },
      knockdowns: { player: 1, rival: 0 },
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.phase).toBe("post_fight1");
    expect(store().gameDate).toBe("2026-04-01");

    expect(store().acknowledgeTutorialPostFight1().ok).toBe(true);
    expect(store().tutorial.phase).toBe("train1");

    const needed = remainingBasicMoves(["jab", "cross"]);
    expect(needed).toEqual(["hook", "uppercut"]);
    expect(tutorialConfig.copy.trainingExplain).toMatch(/Salir/i);
    expect(tutorialConfig.fight1ActiveOffenseSlots).toBe(2);
    expect(tutorialConfig.fight2ActiveSlots).toBe(4);
    const before = store().getBoxer(boxer.id)!;
    expect(before.learnedCombos ?? []).toEqual([]);
    expect(before.skills.esquiva).toBeGreaterThan(0);
    expect(before.skills.footwork_out).toBeUndefined();
    // Normal UI may call this after trainBoxer without forcing move picks.
    const train = store().runTutorialTraining();
    expect(train.ok).toBe(true);
    if (!train.ok) return;
    expect(store().gameDate).toBe("2026-04-01");
    expect(store().tutorial.phase).toBe("fight2");
    expect(store().tutorial.fightIds).toHaveLength(2);
    const after = store().getBoxer(boxer.id)!;
    expect(after.skills.esquiva).toBeGreaterThan(0);
    expect(after.skills.footwork_out).toBeGreaterThan(0);
    expect(after.agilidad).toBe(
      before.agilidad + tutorialConfig.trainingPrimaryGain.agilidad,
    );
    expect(after.skills.hook).toBeGreaterThan(0);
    expect(after.skills.uppercut).toBeGreaterThan(0);
    expect(train.grantedCombos?.length).toBeGreaterThan(0);
    expect(after.learnedCombos?.length).toBeGreaterThan(0);
    expect(after.learnedCombos).toEqual(
      expect.arrayContaining(train.grantedCombos ?? []),
    );
    const trainMail = store().mailbox.items.find(
      (m) => m.kind === "tutorial" && m.payload.variant === "training_report",
    );
    expect(trainMail).toBeTruthy();
    expect(String(trainMail?.payload.body ?? "")).toMatch(/[Cc]ombo/);
    expect(trainMail?.payload.training?.statDeltas.length).toBeGreaterThan(0);
    expect(trainMail?.payload.training?.skillDeltas.length).toBeGreaterThan(0);

    expect(
      store().mailbox.items.filter((m) => m.kind === "pelea"),
    ).toHaveLength(0);

    const event2 = store().getEvent(train.nextEventId)!;
    store().finishEvent(event2.id, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial 2",
      punches: { player: 55, rival: 40 },
      knockdowns: { player: 0, rival: 1 },
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.phase).toBe("sponsor_mail");
    expect(store().tutorial.tournamentBonusPaid).toBe(false);
    expect(store().gameDate).toBe("2026-04-01");
    expect(store().tutorial.calendarDiscovered).toBe(true);
    expect(
      store().mailbox.items.filter((m) => m.kind === "pelea"),
    ).toHaveLength(0);
    expect(
      store().mailbox.items.some(
        (m) => m.kind === "tutorial" && m.payload.variant === "fight_report",
      ),
    ).toBe(false);

    const sponsorMail = store().mailbox.items.find(
      (m) => m.kind === "oferta" && m.status === "pendiente",
    );
    expect(sponsorMail).toBeTruthy();
    if (!sponsorMail) return;

    expect(store().answerOffer(sponsorMail.id, true).ok).toBe(true);
    expect(store().tutorial.status).toBe("active");
    expect(store().tutorial.phase).toBe("train2");

    const train2 = store().runTutorialTraining();
    expect(train2.ok).toBe(true);
    if (!train2.ok) return;
    expect(store().tutorial.phase).toBe("fight3");
    expect(store().gameDate).toBe("2026-04-02");
    expect(train2.dayChange).toBe(true);
    expect(train2.fight3).toBe(true);

    const event3 = store().getEvent(train2.nextEventId)!;
    expect(event3.tutorialRivalPlans?.["1"]?.guardia).toBe("alta");
    store().finishEvent(event3.id, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial 3",
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.status).toBe("completed");
    expect(store().tutorial.phase).toBe("done");
    expect(store().tutorial.completeMessagePending).toBe(true);
    expect(store().tutorial.tournamentBonusPaid).toBe(true);
    expect(
      store().mailbox.items.some(
        (m) => m.kind === "tutorial" && m.payload.variant === "prize",
      ),
    ).toBe(true);
  });

  it("la pelea 1 no envía ofertas; tras pelea 2 sí (paso sponsor)", () => {
    const boxer = firstBoxer();
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    store().acceptTutorial(mail.id);
    const intro = store().acknowledgeTutorialIntro();
    expect(intro.ok).toBe(true);
    if (!intro.ok) return;
    const event1 = store().getEvent(intro.eventId)!;
    store().finishEvent(event1.id, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial",
      finishedAt: new Date().toISOString(),
    });
    expect(
      store().mailbox.items.filter((m) => m.kind === "oferta"),
    ).toHaveLength(0);

    store().acknowledgeTutorialPostFight1();
    const needed = remainingBasicMoves(["jab", "cross"]);
    const train = store().runTutorialTraining(needed);
    expect(train.ok).toBe(true);
    if (!train.ok) return;
    store().finishEvent(train.nextEventId, {
      outcome: "win",
      method: "decision",
      summary: "Victoria tutorial 2",
      finishedAt: new Date().toISOString(),
    });
    expect(store().tutorial.phase).toBe("sponsor_mail");
    expect(
      store().mailbox.items.filter((m) => m.kind === "oferta").length,
    ).toBeGreaterThan(0);
    expect(boxer.id).toBeTruthy();
  });
});
