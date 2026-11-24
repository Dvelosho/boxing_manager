import { describe, expect, it } from "vitest";
import {
  InMemoryPreparationStorage,
  PreparationService,
} from "../src/preparation.js";
import {
  parseRoundPlan,
  roundsForEventType,
  type FightSchedule,
  type RoundPlan,
} from "../src/types.js";

const schedule: FightSchedule = {
  matchId: "m1",
  scheduledAt: "2026-11-01",
  fightDate: "2026-11-20",
  rounds: 4,
};

const plan: RoundPlan = {
  postura: "orthodox",
  guardia: "media",
  slot1: "jab",
  slot2: "directo",
  slot3: "gancho",
};

describe("PreparationService", () => {
  it("allows access from fijación through fight day", () => {
    const svc = new PreparationService();
    expect(svc.canAccessPreparation(schedule, "2026-10-31")).toBe(false);
    expect(svc.canAccessPreparation(schedule, "2026-11-01")).toBe(true);
    expect(svc.canAccessPreparation(schedule, "2026-11-10T15:00:00Z")).toBe(
      true,
    );
    expect(svc.canAccessPreparation(schedule, "2026-11-20")).toBe(true);
    expect(svc.canAccessPreparation(schedule, "2026-11-21")).toBe(false);
  });

  it("saves plans, locks, and blocks further edits", () => {
    const storage = new InMemoryPreparationStorage();
    const svc = new PreparationService(storage);
    let session = svc.ensureSession(schedule, "fighter1");
    session = svc.savePlan(session, 1, plan, "2026-11-05");
    expect(session.plansByRound["1"]?.slot1).toBe("jab");
    expect(svc.canModifyPlan(session, "2026-11-05")).toBe(true);

    session = svc.lockPreparation(session, "2026-11-05");
    expect(session.locked).toBe(true);
    expect(svc.canModifyPlan(session, "2026-11-05")).toBe(false);
    expect(() =>
      svc.savePlan(session, 2, plan, "2026-11-05"),
    ).toThrow(/cannot be modified/);
  });

  it("validatePlan rejects incomplete plans via Zod", () => {
    const svc = new PreparationService();
    expect(() =>
      svc.validatePlan({
        postura: "",
        guardia: "media",
        slot1: "jab",
        slot2: null,
        slot3: null,
      }),
    ).toThrow();
  });

  it("plansForRounds fills missing rounds with fallback", () => {
    const svc = new PreparationService();
    let session = svc.ensureSession(schedule, "fighter1");
    session = svc.savePlan(session, 1, plan, "2026-11-05");
    const fallback: RoundPlan = {
      postura: "southpaw",
      guardia: "alta",
      slot1: "guardia",
      slot2: "jab",
      slot3: null,
    };
    const plans = svc.plansForRounds(session, 3, fallback);
    expect(plans[0]?.slot1).toBe("jab");
    expect(plans[1]?.postura).toBe("southpaw");
    expect(plans[2]?.guardia).toBe("alta");
  });

  it("accepts 7-slot plans and defaults missing slots to null", () => {
    const parsed = parseRoundPlan({
      postura: "orthodox",
      guardia: "media",
      slot1: "jab",
      slot2: null,
      slot3: null,
      slot4: "esquiva",
      slot7: "gancho",
    });
    expect(parsed.slot4).toBe("esquiva");
    expect(parsed.slot5).toBeNull();
    expect(parsed.slot6).toBeNull();
    expect(parsed.slot7).toBe("gancho");
  });

  it("roundsForEventType maps friendly=3 and ranking=5", () => {
    expect(roundsForEventType("friendly")).toBe(3);
    expect(roundsForEventType("ranking")).toBe(5);
  });
});
