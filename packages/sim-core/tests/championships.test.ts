import { describe, expect, it } from "vitest";
import {
  championshipsConfig,
  listEventsForBoxer,
  novatosEligible,
  novatosWindow,
  rankInWeightClass,
  specialUnlock,
  type ListingBoxer,
} from "../src/championships.js";
import { matchupMultiplier, matchupRelation } from "../src/moveMatchups.js";
import {
  canManualSponsorSearch,
  cancelContract,
  emptySponsorship,
  maxBoxerSponsorSlots,
  maxGymSponsorContracts,
  searchWeekStart,
} from "../src/sponsors.js";

function boxer(over: Partial<ListingBoxer> = {}): ListingBoxer {
  return {
    id: "b1",
    name: "A",
    popularity: 10,
    weightClass: "ligero",
    wins: 1,
    losses: 0,
    draws: 0,
    ...over,
  };
}

describe("championships listing", () => {
  it("lists novatos, ranking and always-listed specials", () => {
    const list = listEventsForBoxer(boxer(), [boxer()]);
    expect(list.some((e) => e.kind === "novatos")).toBe(true);
    expect(list.some((e) => e.kind === "ranking")).toBe(true);
    expect(list.some((e) => e.id === "verano")).toBe(true);
    expect(list.some((e) => e.id === "fin_de_ano")).toBe(true);
  });

  it("locks summer until top N of weight class", () => {
    const field = [
      boxer({ id: "b1", popularity: 5, wins: 0 }),
      boxer({ id: "b2", popularity: 80, wins: 10 }),
      boxer({ id: "b3", popularity: 70, wins: 8 }),
      boxer({ id: "b4", popularity: 60, wins: 6 }),
      boxer({ id: "b5", popularity: 50, wins: 4 }),
    ];
    const me = field[0]!;
    const summer = championshipsConfig.specials.find((s) => s.id === "verano")!;
    const unlock = specialUnlock(summer, me, field);
    expect(unlock.locked).toBe(true);
    expect(rankInWeightClass(me, field)).toBeGreaterThan(summer.topN);
  });

  it("novatos window is daysUntilStart then windowDays", () => {
    const w = novatosWindow("2026-03-02");
    const lead = championshipsConfig.novatos.daysUntilStart;
    expect(lead).toBeGreaterThanOrEqual(14);
    expect(w.startsOn).toBe("2026-03-16");
    expect(w.endsOn).toBe("2026-03-18");
    expect(novatosEligible(boxer({ popularity: 20 }))).toBe(true);
    expect(novatosEligible(boxer({ popularity: 40 }))).toBe(false);
  });
});

describe("move matchups", () => {
  it("jab vs clinch is advantage; heavy vs evasion is disadvantage", () => {
    expect(matchupRelation("jab", "clinch")).toBe("advantage");
    expect(matchupMultiplier("jab", "clinch")).toBeGreaterThan(1);
    expect(matchupRelation("hook_fuerte", "esquiva")).toBe("disadvantage");
    expect(matchupMultiplier("hook_fuerte", "esquiva")).toBeLessThan(1);
  });
});

describe("sponsor cancel and weekly search", () => {
  it("gym L1 caps at 2; boxer fame scales slots", () => {
    expect(maxGymSponsorContracts(1)).toBe(2);
    expect(maxBoxerSponsorSlots(0)).toBe(1);
    expect(maxBoxerSponsorSlots(25)).toBe(2);
  });

  it("manual search resets on Wednesday week", () => {
    expect(searchWeekStart("2026-03-04")).toBe("2026-03-04"); // miércoles
    expect(searchWeekStart("2026-03-05")).toBe("2026-03-04");
    expect(canManualSponsorSearch({ lastManualSearchOn: null }, "2026-03-05")).toBe(
      true,
    );
    expect(
      canManualSponsorSearch({ lastManualSearchOn: "2026-03-04" }, "2026-03-05"),
    ).toBe(false);
    expect(
      canManualSponsorSearch({ lastManualSearchOn: "2026-03-03" }, "2026-03-04"),
    ).toBe(true);
  });

  it("cancel removes contract with cancelado history", () => {
    const contract = {
      id: "c1",
      gymId: "g1",
      boxerId: "b1",
      boxerName: "A",
      brandId: "energetica_real",
      brandName: "Energética Real",
      tier: "local",
      payPerFight: 80,
      durationDays: 7,
      conditions: [],
      benefits: { trainingDiscount: 0.5 },
      signedOn: "2026-03-02",
      expiresOn: "2026-03-08",
      renewals: 0,
      fightsPaid: 0,
      fightsUnpaid: 0,
      totalEarned: 0,
    };
    const res = cancelContract(
      { ...emptySponsorship(), contracts: [contract] },
      "c1",
      "2026-03-03",
    );
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.state.contracts).toHaveLength(0);
    expect(res.state.history[0]?.outcome).toBe("cancelado");
    expect(res.gymFamePenalty).toBeGreaterThan(res.boxerFamePenalty);
  });
});
