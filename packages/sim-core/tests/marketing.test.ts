import { describe, expect, it } from "vitest";
import {
  acceptMarketingOffer,
  buildMarketingHireOffer,
  dismissMarketingContract,
  listMarketingLevels,
  marketingFameWeek,
  playableMarketingLevels,
  updateMarketingContracts,
} from "../src/marketing.js";
import { addDays } from "../src/training.js";

const D0 = "2026-03-02";

describe("marketing catalog", () => {
  it("defines 6 levels with 3 playable", () => {
    expect(listMarketingLevels()).toHaveLength(6);
    expect(playableMarketingLevels().map((l) => l.level)).toEqual([1, 2, 3]);
    expect(playableMarketingLevels()[0]!.famePerWeek).toBe(2);
    expect(playableMarketingLevels()[2]!.famePerWeek).toBe(10);
  });
});

describe("marketing contracts", () => {
  it("hires a gym target and applies weekly fame/cost", () => {
    const offer = buildMarketingHireOffer({
      level: 1,
      target: { kind: "gym" },
      date: D0,
    })!;
    const res = acceptMarketingOffer([], offer, D0);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const week = marketingFameWeek(res.contracts, addDays(D0, 1));
    expect(week.gym).toBe(2);
    expect(week.weeklyCost).toBe(40);
  });

  it("dismisses immediately and ends the buff", () => {
    const offer = buildMarketingHireOffer({
      level: 2,
      target: { kind: "boxer", boxerId: "b1", boxerName: "Leo" },
      date: D0,
    })!;
    const hired = acceptMarketingOffer([], offer, D0);
    if (!hired.ok) throw new Error(hired.reason);
    const left = dismissMarketingContract(hired.contracts, hired.contract.id);
    expect(left).toEqual([]);
    expect(marketingFameWeek(left, D0).boxers).toEqual([]);
  });

  it("queues a renewal with worse terms before expiry", () => {
    const offer = buildMarketingHireOffer({
      level: 1,
      target: { kind: "gym" },
      date: D0,
    })!;
    const hired = acceptMarketingOffer([], offer, D0);
    if (!hired.ok) throw new Error(hired.reason);
    const notice = addDays(hired.contract.expiresOn, -2);
    const updated = updateMarketingContracts(
      hired.contracts,
      notice,
      new Set(),
    );
    expect(updated.renewals).toHaveLength(1);
    expect(updated.renewals[0]!.weeklyCost).toBeGreaterThan(offer.weeklyCost);
    expect(updated.renewals[0]!.hireCost).toBeGreaterThan(offer.hireCost);
  });
});
