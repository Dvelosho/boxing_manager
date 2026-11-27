import { describe, expect, it } from "vitest";
import {
  acceptOffer,
  declineOffer,
  expireContracts,
  isTierUnlocked,
  settleContracts,
  sponsorOffers,
  sponsorsConfig,
  type OfferQuery,
  type SponsorContract,
} from "../src/sponsors.js";

const query = (over: Partial<OfferQuery> = {}): OfferQuery => ({
  seedKey: "boxer-1",
  date: "2026-05-04",
  popularity: 50,
  contracts: [],
  declined: [],
  ...over,
});

function sign(over: Partial<SponsorContract> = {}): SponsorContract {
  return {
    id: "c1",
    brandId: "x",
    brandName: "X",
    tier: "local",
    payPerFight: 100,
    conditions: [],
    signedOn: "2026-05-04",
    expiresOn: "2026-06-04",
    fightsPaid: 0,
    fightsUnpaid: 0,
    totalEarned: 0,
    ...over,
  };
}

describe("sponsor offers", () => {
  it("are deterministic for the same boxer and window", () => {
    expect(sponsorOffers(query())).toEqual(sponsorOffers(query()));
    expect(sponsorOffers(query({ date: "2026-05-05" })).map((o) => o.id)).toEqual(
      sponsorOffers(query({ date: "2026-05-05" })).map((o) => o.id),
    );
  });

  it("rotate between windows and differ between boxers", () => {
    const a = sponsorOffers(query()).map((o) => o.brandId);
    const next = sponsorOffers(query({ date: "2026-05-25" })).map((o) => o.brandId);
    const other = sponsorOffers(query({ seedKey: "boxer-2" })).map((o) => o.brandId);
    const seen = new Set([a.join(), next.join(), other.join()]);
    expect(seen.size).toBeGreaterThan(1);
  });

  it("only offers brands of unlocked tiers", () => {
    const low = sponsorOffers(query({ popularity: 0 }));
    expect(low.length).toBeGreaterThan(0);
    expect(low.every((o) => o.tier === "local")).toBe(true);
    const high = sponsorOffers(query({ popularity: 100 }));
    for (const o of high) expect(isTierUnlocked(o.tier, 100)).toBe(true);
    expect(isTierUnlocked("global", 69)).toBe(false);
    expect(isTierUnlocked("global", 70)).toBe(true);
  });

  it("caps the number of offers and keeps pay within the brand range", () => {
    const offers = sponsorOffers(query({ popularity: 100 }));
    expect(offers.length).toBeLessThanOrEqual(sponsorsConfig.offersPerWindow);
    for (const o of offers) {
      const brand = sponsorsConfig.brands.find((b) => b.id === o.brandId)!;
      expect(o.payPerFight).toBeGreaterThanOrEqual(brand.pay[0] - sponsorsConfig.payStep);
      expect(o.payPerFight).toBeLessThanOrEqual(brand.pay[1] + sponsorsConfig.payStep);
    }
  });

  it("declining hides an offer and accepting hides its brand", () => {
    const offers = sponsorOffers(query());
    const first = offers[0]!;
    const declined = declineOffer([], first.id, "2026-05-04");
    expect(sponsorOffers(query({ declined })).some((o) => o.id === first.id)).toBe(false);
    const acc = acceptOffer(query(), first.id);
    if (!acc.ok) throw new Error(acc.reason);
    expect(
      sponsorOffers(query({ contracts: acc.contracts })).some((o) => o.brandId === first.brandId),
    ).toBe(false);
  });

  it("forgets declined offers of older windows", () => {
    const old = declineOffer([], "x:1", "2026-05-04");
    expect(old).toEqual([]);
  });
});

describe("accept", () => {
  it("creates a contract with the offer terms and expiry", () => {
    const offer = sponsorOffers(query())[0]!;
    const acc = acceptOffer(query(), offer.id);
    if (!acc.ok) throw new Error(acc.reason);
    expect(acc.contract.payPerFight).toBe(offer.payPerFight);
    expect(acc.contract.signedOn).toBe("2026-05-04");
    expect(acc.contract.expiresOn > acc.contract.signedOn).toBe(true);
  });

  it("limits active contracts", () => {
    const full = Array.from({ length: sponsorsConfig.maxActiveContracts }, (_, i) =>
      sign({ id: `c${i}`, brandId: `b${i}` }),
    );
    const offer = sponsorOffers(query({ contracts: full }))[0]!;
    const res = acceptOffer(query({ contracts: full }), offer.id);
    expect(res.ok).toBe(false);
  });

  it("rejects unknown or stale offers", () => {
    expect(acceptOffer(query(), "nope:1").ok).toBe(false);
    const offer = sponsorOffers(query())[0]!;
    expect(acceptOffer(query({ date: "2026-08-01" }), offer.id).ok).toBe(false);
  });
});

describe("contract life", () => {
  it("expires after the term", () => {
    const c = sign({ expiresOn: "2026-06-04" });
    expect(expireContracts([c], "2026-06-04", "2026-06-01").contracts).toHaveLength(1);
    const res = expireContracts([c], "2026-06-05", "2026-06-01");
    expect(res.contracts).toHaveLength(0);
    expect(res.ended[0]?.reason).toBe("vencido");
  });

  it("ends for inactivity when a fightEvery clause is broken", () => {
    const c = sign({ conditions: [{ type: "fightEvery", days: 10 }] });
    expect(expireContracts([c], "2026-05-14", "2026-05-01").contracts).toHaveLength(1);
    const res = expireContracts([c], "2026-05-15", "2026-05-01");
    expect(res.ended[0]?.reason).toBe("inactividad");
    expect(
      expireContracts([c], "2026-05-30", "2026-05-29").contracts,
    ).toHaveLength(1);
  });
});

describe("settle", () => {
  const fight = { outcome: "win" as const, method: "decision" as const, popularity: 30 };

  it("pays when every condition is met", () => {
    const c = sign({ conditions: [{ type: "win" }] });
    const r = settleContracts([c], fight);
    expect(r.total).toBe(100);
    expect(r.contracts[0]!.fightsPaid).toBe(1);
    expect(r.contracts[0]!.totalEarned).toBe(100);
  });

  it("does not pay a loss when a win is required", () => {
    const c = sign({ conditions: [{ type: "win" }] });
    const r = settleContracts([c], { ...fight, outcome: "loss" });
    expect(r.total).toBe(0);
    expect(r.payouts[0]!.paid).toBe(false);
    expect(r.payouts[0]!.unmet).toHaveLength(1);
    expect(r.contracts[0]!.fightsUnpaid).toBe(1);
  });

  it("KO clause needs a win by KO", () => {
    const c = sign({ conditions: [{ type: "ko" }] });
    expect(settleContracts([c], fight).total).toBe(0);
    expect(settleContracts([c], { ...fight, method: "ko" }).total).toBe(100);
    expect(settleContracts([c], { ...fight, method: "ko", outcome: "loss" }).total).toBe(0);
  });

  it("minimum popularity clause", () => {
    const c = sign({ conditions: [{ type: "minPopularity", value: 40 }] });
    expect(settleContracts([c], fight).total).toBe(0);
    expect(settleContracts([c], { ...fight, popularity: 40 }).total).toBe(100);
  });

  it("pays every contract with no clauses even on a loss", () => {
    const r = settleContracts([sign(), sign({ id: "c2" })], { ...fight, outcome: "loss" });
    expect(r.total).toBe(200);
  });
});
