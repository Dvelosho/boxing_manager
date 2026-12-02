import { describe, expect, it } from "vitest";
import { emptyMailbox, addMail } from "../src/mail.js";
import { initialGymState, chargeCash, addIncome } from "../src/gym.js";
import { addDays } from "../src/training.js";
import {
  answerStoryOffer,
  emptyStoryState,
  fightMafiaLoan,
  injurySeverityForRounds,
  daysLeftOnInjury,
  offerStoryEvents,
  payMafiaLoan,
  storyConfig,
  syncCashStory,
  buildStoryRecruit,
  storyBonusSources,
  storyFoodPerk,
} from "../src/storyEvents.js";

const GYM = "gym-story";
const DAY = "2026-03-02";

describe("préstamo mafioso", () => {
  it("dispara el préstamo la primera vez que la caja queda negativa", () => {
    let gym = initialGymState(DAY, 100);
    gym = chargeCash(gym, {
      kind: "comida",
      label: "gasto",
      amount: 250,
      date: DAY,
    });
    expect(gym.cash).toBe(-150);

    const res = syncCashStory({
      story: emptyStoryState(),
      gymState: gym,
      mailbox: emptyMailbox(),
      gymId: GYM,
      date: DAY,
    });

    expect(res.story.mafiaStatus).toBe("active");
    expect(res.story.mafia?.base).toBe(150 + storyConfig.mafia.cashBuffer);
    expect(res.story.mafia?.amountDue).toBe(
      (150 + storyConfig.mafia.cashBuffer) * storyConfig.mafia.firstMultiplier,
    );
    expect(res.gymState.cash).toBe(-150 + res.story.mafia!.base);
    expect(res.mailbox.items.some((m) => m.kind === "mafia")).toBe(true);
  });

  it("escala a cobro2 tras el plazo y permite pagar", () => {
    const after = addDays(DAY, storyConfig.mafia.firstDueDays + 1);
    const started = syncCashStory({
      story: {
        ...emptyStoryState(),
        mafiaStatus: "active",
        mafia: {
          base: 600,
          phase: "cobro1",
          amountDue: 1200,
          dueDate: addDays(DAY, storyConfig.mafia.firstDueDays),
          startedOn: DAY,
          mailId: "mafia:x",
        },
      },
      gymState: addIncome(initialGymState(after, 0), {
        kind: "premio",
        label: "plata",
        amount: 5000,
        date: after,
      }),
      mailbox: emptyMailbox(),
      gymId: GYM,
      date: after,
    });
    expect(started.story.mafia?.phase).toBe("cobro2");
    expect(started.story.mafia?.amountDue).toBe(
      600 * storyConfig.mafia.secondMultiplier,
    );

    const paid = payMafiaLoan(
      started.story,
      started.gymState,
      started.mailbox,
      after,
    );
    expect(paid.ok).toBe(true);
    if (paid.ok) {
      expect(paid.story.mafiaStatus).toBe("resolved");
      expect(paid.gymState.cash).toBe(5000 - 600 * 5);
    }
  });

  it("la pelea siempre pierde, lesiona y perdona la deuda", () => {
    const story = {
      ...emptyStoryState(),
      mafiaStatus: "active" as const,
      mafia: {
        base: 700,
        phase: "cobro1" as const,
        amountDue: 1400,
        dueDate: "2026-03-05",
        startedOn: DAY,
        mailId: "mafia:test",
      },
    };
    const mailbox = addMail(emptyMailbox(), [
      {
        id: "mafia:test",
        gymId: GYM,
        date: DAY,
        read: false,
        kind: "mafia",
        sender: "Don",
        subject: "x",
        status: "pendiente",
        payload: {
          phase: "cobro1",
          base: 700,
          amountDue: 1400,
          dueDate: "2026-03-05",
          body: "hola",
        },
      },
    ]);
    const fight = fightMafiaLoan(story, initialGymState(DAY, 200), mailbox, {
      date: DAY,
      gymId: GYM,
      boxerId: "b1",
      boxerName: "Sofía",
      vitalidad: 70,
    });
    expect(fight.ok).toBe(true);
    if (fight.ok) {
      expect(fight.story.mafiaStatus).toBe("resolved");
      expect(fight.rounds).toBeGreaterThanOrEqual(1);
      expect(["leve", "media", "grave"]).toContain(fight.injury.severity);
      expect(fight.injury.severity).toBe(injurySeverityForRounds(fight.rounds));
    }
  });

  it("segunda vez en negativo tras resolver → game over", () => {
    const gym = chargeCash(initialGymState(DAY, 50), {
      kind: "comida",
      label: "x",
      amount: 80,
      date: DAY,
    });
    const res = syncCashStory({
      story: { ...emptyStoryState(), mafiaStatus: "resolved" },
      gymState: gym,
      mailbox: emptyMailbox(),
      gymId: GYM,
      date: DAY,
    });
    expect(res.story.mafiaStatus).toBe("gameover");
    expect(res.mailbox.items.some((m) => m.kind === "mafia" && m.status === "gameover")).toBe(
      true,
    );
  });
});

describe("eventos de popularidad", () => {
  it("ofrece pareja con 3 cupos, fama media y slot libre", () => {
    const gym = {
      ...initialGymState(DAY, 1000),
      extraSlots: 1,
      popularity: 40,
    };
    expect(gym.extraSlots + 2).toBe(3);
    const res = offerStoryEvents({
      story: emptyStoryState(),
      mailbox: emptyMailbox(),
      gymId: GYM,
      date: DAY,
      gymState: gym,
      rosterSize: 1,
    });
    const pareja = res.mailbox.items.find(
      (m) => m.kind === "historia" && m.payload.eventId === "pareja",
    );
    expect(pareja).toBeTruthy();
    expect(res.story.offeredIds).toContain("pareja");
  });

  it("no reenvía el mismo evento", () => {
    const gym = { ...initialGymState(DAY, 1000), extraSlots: 1, popularity: 50 };
    const first = offerStoryEvents({
      story: emptyStoryState(),
      mailbox: emptyMailbox(),
      gymId: GYM,
      date: DAY,
      gymState: gym,
      rosterSize: 0,
    });
    const second = offerStoryEvents({
      story: first.story,
      mailbox: first.mailbox,
      gymId: GYM,
      date: DAY,
      gymState: gym,
      rosterSize: 0,
    });
    const historia = second.mailbox.items.filter((m) => m.kind === "historia");
    const ids = historia.map((m) => (m.kind === "historia" ? m.payload.eventId : ""));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("fichaje gratis crea boxeador con un atributo excelente", () => {
    const sheet = buildStoryRecruit({
      eventId: "gato-saltador",
      seedKey: GYM,
      date: DAY,
    });
    expect(sheet.excellentPrimary).toBe("agilidad");
    expect(sheet.agilidad).toBeGreaterThanOrEqual(storyConfig.recruit.excellentStat[0]);
  });

  it("aceptar buff de pago aplica beneficio de entrenamiento/comida", () => {
    const gym = { ...initialGymState(DAY, 1000), popularity: 40 };
    const offered = offerStoryEvents({
      story: emptyStoryState(),
      mailbox: emptyMailbox(),
      gymId: GYM,
      date: DAY,
      gymState: gym,
      rosterSize: 2,
    });
    const mail = offered.mailbox.items.find(
      (m) => m.kind === "historia" && m.payload.eventId === "baile-viral",
    );
    expect(mail).toBeTruthy();
    const ans = answerStoryOffer(offered.story, gym, offered.mailbox, {
      mailId: mail!.id,
      accept: true,
      date: DAY,
      gymId: GYM,
      rosterSize: 2,
    });
    expect(ans.ok).toBe(true);
    if (ans.ok) {
      expect(ans.gymState.cash).toBe(1000 - 220);
      expect(storyBonusSources(ans.story, DAY).length).toBe(1);
      expect(storyFoodPerk(ans.story, DAY)?.quality).toBe("buena");
    }
  });

  it("mezcla eventos graciosos (agilidad) y serios (fuerza)", () => {
    const funny = storyConfig.events.filter((e) => e.tone === "gracioso");
    const serious = storyConfig.events.filter((e) => e.tone === "serio");
    expect(funny).toHaveLength(2);
    expect(serious).toHaveLength(2);
    expect(funny.some((e) => e.excellentPrimary === "agilidad" || e.kind === "buff")).toBe(
      true,
    );
    expect(serious.some((e) => e.excellentPrimary === "fuerza" || e.kind === "buff")).toBe(
      true,
    );
    expect(storyConfig.events.some((e) => e.price === 0 && e.requireFreeSlot)).toBe(true);
    expect(storyConfig.events.some((e) => e.price > 0 && e.kind === "buff")).toBe(true);
  });
});

describe("daysLeftOnInjury", () => {
  it("cuenta los días restantes hasta untilDate", () => {
    const injury = {
      severity: "leve" as const,
      untilDate: "2026-03-09",
      source: "test",
    };
    expect(daysLeftOnInjury(injury, "2026-03-02")).toBe(7);
    expect(daysLeftOnInjury(injury, "2026-03-09")).toBe(0);
    expect(daysLeftOnInjury(injury, "2026-03-10")).toBe(0);
  });
});
