import { describe, expect, it } from "vitest";
import {
  QUICK_BATTLE_MATCH_DELAY_MS,
  QUICK_BATTLE_PREP_MS,
  QUICK_BATTLE_STALE_MS,
  advanceQuickBattle,
  createQuickBattle,
  defaultQuickPlans,
  type QuickBattleSide,
  type QuickFighterSnapshot,
} from "../src/quickBattle.js";

function fighter(id: string): QuickFighterSnapshot {
  return {
    boxerId: id,
    name: id,
    nickname: "",
    weightClass: "welter",
    primaries: { fuerza: 50, agilidad: 50, vitalidad: 50 },
    style: "estilista",
    skills: { jab: 40, cross: 40, hook: 40 },
    combosSkill: 10,
    learnedCombos: [],
    learnedGuards: ["alta"],
  };
}

function side(uid: string): Omit<
  QuickBattleSide,
  "plan" | "draft" | "ready" | "heartbeatAt"
> {
  return {
    uid,
    gymId: `gym-${uid}`,
    gymName: `Gym ${uid}`,
    boxerId: `box-${uid}`,
    name: uid,
    nickname: "",
    weightClass: "welter",
    fighter: fighter(uid),
  };
}

function battle(now = 1_000) {
  return createQuickBattle({
    id: "qb-1",
    now,
    weightClass: "welter",
    waiter: side("a"),
    challenger: side("b"),
  });
}

describe("quickBattle", () => {
  it("abre la preparación 3 segundos después del cruce", () => {
    const start = battle(5_000);
    expect(start.status).toBe("found");
    expect(start.prepOpensAt).toBe(5_000 + QUICK_BATTLE_MATCH_DELAY_MS);
    expect(advanceQuickBattle(start, start.prepOpensAt - 1).status).toBe("found");
    expect(advanceQuickBattle(start, start.prepOpensAt).status).toBe("prep");
  });

  it("si los dos están listos, arranca la cuenta de 3 segundos", () => {
    let doc = advanceQuickBattle(battle(0), QUICK_BATTLE_MATCH_DELAY_MS);
    const plans = defaultQuickPlans("estilista", "alta");
    doc = {
      ...doc,
      a: { ...doc.a, ready: true, plan: plans, heartbeatAt: doc.prepOpensAt },
      b: { ...doc.b, ready: true, plan: plans, heartbeatAt: doc.prepOpensAt },
    };
    const readyAt = doc.prepOpensAt + 4_000;
    doc = {
      ...doc,
      a: { ...doc.a, heartbeatAt: readyAt },
      b: { ...doc.b, heartbeatAt: readyAt },
    };
    const next = advanceQuickBattle(doc, readyAt);
    expect(next.status).toBe("countdown");
    expect(next.fightStartsAt).toBe(readyAt + 3_000);
  });

  it("al terminar los 30 segundos deja listo a quien no marcó Listo", () => {
    let doc = advanceQuickBattle(battle(0), QUICK_BATTLE_MATCH_DELAY_MS);
    const draft = defaultQuickPlans("fajador", "baja");
    doc = {
      ...doc,
      a: {
        ...doc.a,
        draft,
        heartbeatAt: doc.prepEndsAt,
      },
      b: { ...doc.b, heartbeatAt: doc.prepEndsAt },
    };
    const next = advanceQuickBattle(doc, doc.prepEndsAt);
    expect(next.status).toBe("countdown");
    expect(next.a.ready).toBe(true);
    expect(next.b.ready).toBe(true);
    expect(next.a.plan).toEqual(draft);
    expect(next.fightStartsAt).toBe(doc.prepEndsAt + 3_000);
    expect(doc.prepEndsAt).toBe(
      QUICK_BATTLE_MATCH_DELAY_MS + QUICK_BATTLE_PREP_MS,
    );
  });

  it("resuelve la pelea una sola vez con el mismo seed", () => {
    let doc = battle(0);
    const plans = defaultQuickPlans("estilista", "alta");
    doc = {
      ...doc,
      status: "countdown",
      fightStartsAt: 10_000,
      a: { ...doc.a, ready: true, plan: plans, heartbeatAt: 10_000 },
      b: { ...doc.b, ready: true, plan: plans, heartbeatAt: 10_000 },
    };
    const first = advanceQuickBattle(doc, 10_000);
    const second = advanceQuickBattle(first, 20_000);
    expect(first.status).toBe("fight");
    expect(first.boutInput?.seed).toBe(doc.seed);
    expect(first.result).toEqual(second.result);
    expect(second.boutInput).toEqual(first.boutInput);
  });

  it("cancela si un lado deja de latir durante la preparación", () => {
    const doc = advanceQuickBattle(battle(0), QUICK_BATTLE_MATCH_DELAY_MS);
    const later = doc.prepOpensAt + QUICK_BATTLE_STALE_MS + 1;
    const next = advanceQuickBattle(
      {
        ...doc,
        a: { ...doc.a, heartbeatAt: later },
        b: { ...doc.b, heartbeatAt: doc.prepOpensAt },
      },
      later,
    );
    expect(next.status).toBe("cancelled");
    expect(next.cancelReason).toBe("disconnect");
  });
});
