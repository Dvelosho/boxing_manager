/**
 * Sponsorships: tiers unlocked by popularity, rotating offers, contracts with
 * per-fight pay and conditions. Pure and deterministic: offers come from a
 * mulberry32 seeded by (seedKey, offer window), time only from game dates.
 * All numbers live in data/sponsors.json.
 */

import { z } from "zod";
import sponsorsJson from "../data/sponsors.json" with { type: "json" };
import { createRng } from "./rng.js";
import { addDays, daysBetween } from "./training.js";

const ConditionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("win") }),
  z.object({ type: z.literal("ko") }),
  z.object({ type: z.literal("minPopularity"), value: z.number().nonnegative() }),
  z.object({ type: z.literal("fightEvery"), days: z.number().int().positive() }),
]);

const SponsorsConfigSchema = z.object({
  version: z.string(),
  maxActiveContracts: z.number().int().positive(),
  offersPerWindow: z.number().int().positive(),
  offerWindowDays: z.number().int().positive(),
  payStep: z.number().int().positive(),
  endedHistory: z.number().int().nonnegative(),
  tiers: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        minPopularity: z.number().nonnegative(),
      }),
    )
    .min(1),
  brands: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      tier: z.string(),
      pay: z.tuple([z.number().positive(), z.number().positive()]),
      durationDays: z.number().int().positive(),
      conditions: z.array(ConditionSchema),
    }),
  ),
});

export type SponsorsConfig = z.infer<typeof SponsorsConfigSchema>;
export type SponsorCondition = z.infer<typeof ConditionSchema>;
export type SponsorTier = SponsorsConfig["tiers"][number];
export type SponsorBrand = SponsorsConfig["brands"][number];

export const sponsorsConfig: SponsorsConfig =
  SponsorsConfigSchema.parse(sponsorsJson);

for (const brand of sponsorsConfig.brands) {
  if (!sponsorsConfig.tiers.some((t) => t.id === brand.tier)) {
    throw new Error(`Marca ${brand.id}: nivel desconocido ${brand.tier}`);
  }
}

export type FightOutcome = "win" | "loss" | "draw";
export type FightMethod = "ko" | "decision";

export type SponsorOffer = {
  /** `${brandId}:${windowIndex}`: stable while the offer window lasts. */
  id: string;
  brandId: string;
  brandName: string;
  tier: string;
  payPerFight: number;
  durationDays: number;
  conditions: SponsorCondition[];
  /** Last day (inclusive) the offer can be accepted. */
  expiresOn: string;
};

export type SponsorContract = {
  id: string;
  brandId: string;
  brandName: string;
  tier: string;
  payPerFight: number;
  conditions: SponsorCondition[];
  signedOn: string;
  /** Last day (inclusive) the contract is valid. */
  expiresOn: string;
  fightsPaid: number;
  fightsUnpaid: number;
  totalEarned: number;
};

export type EndReason = "vencido" | "inactividad";

export type EndedContract = {
  brandId: string;
  brandName: string;
  tier: string;
  reason: EndReason;
  date: string;
  totalEarned: number;
};

export type SponsorshipState = {
  contracts: SponsorContract[];
  /** Declined offer ids (only meaningful within their offer window). */
  declined: string[];
  ended: EndedContract[];
};

export function emptySponsorship(): SponsorshipState {
  return { contracts: [], declined: [], ended: [] };
}

export function tierDef(tierId: string): SponsorTier | undefined {
  return sponsorsConfig.tiers.find((t) => t.id === tierId);
}

export function isTierUnlocked(tierId: string, popularity: number): boolean {
  const tier = tierDef(tierId);
  return tier !== undefined && popularity >= tier.minPopularity;
}

export function conditionLabel(c: SponsorCondition): string {
  switch (c.type) {
    case "win":
      return "Ganar la pelea";
    case "ko":
      return "Ganar por KO";
    case "minPopularity":
      return `Popularidad mínima ${c.value}`;
    case "fightEvery":
      return `Pelear al menos cada ${c.days} días`;
  }
}

/* -------------------------------- offers ------------------------------ */

const WINDOW_EPOCH = "2000-01-01";

function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function windowIndex(date: string): number {
  return Math.floor(
    daysBetween(WINDOW_EPOCH, date) / sponsorsConfig.offerWindowDays,
  );
}

function windowEnd(index: number): string {
  const { offerWindowDays } = sponsorsConfig;
  return addDays(WINDOW_EPOCH, (index + 1) * offerWindowDays - 1);
}

export type OfferQuery = {
  /** Stable key per boxer so each one gets its own rotation. */
  seedKey: string;
  date: string;
  popularity: number;
  contracts: readonly SponsorContract[];
  declined: readonly string[];
};

/**
 * Offers available on `date`: a seeded shuffle of all brands per window,
 * filtered by unlocked tier, brands already under contract and declined ones.
 * The shuffle ignores the filters so accepting or declining one offer does
 * not reshuffle the rest.
 */
export function sponsorOffers(query: OfferQuery): SponsorOffer[] {
  const index = windowIndex(query.date);
  const rng = createRng(hashString(`${query.seedKey}:${index}`));
  const brands = [...sponsorsConfig.brands];
  for (let i = brands.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    [brands[i], brands[j]] = [brands[j]!, brands[i]!];
  }
  const { payStep } = sponsorsConfig;
  const active = new Set(query.contracts.map((c) => c.brandId));
  const declined = new Set(query.declined);
  const expiresOn = windowEnd(index);
  const offers: SponsorOffer[] = [];
  for (const brand of brands) {
    const roll = rng.next();
    const [lo, hi] = brand.pay;
    const raw = lo + (hi - lo) * roll;
    const payPerFight = Math.max(payStep, Math.round(raw / payStep) * payStep);
    const id = `${brand.id}:${index}`;
    if (!isTierUnlocked(brand.tier, query.popularity)) continue;
    if (active.has(brand.id) || declined.has(id)) continue;
    offers.push({
      id,
      brandId: brand.id,
      brandName: brand.name,
      tier: brand.tier,
      payPerFight,
      durationDays: brand.durationDays,
      conditions: brand.conditions,
      expiresOn,
    });
  }
  return offers.slice(0, sponsorsConfig.offersPerWindow);
}

export type AcceptResult =
  | { ok: true; contracts: SponsorContract[]; contract: SponsorContract }
  | { ok: false; reason: string };

export function acceptOffer(
  query: OfferQuery,
  offerId: string,
): AcceptResult {
  if (query.contracts.length >= sponsorsConfig.maxActiveContracts) {
    return {
      ok: false,
      reason: `Máximo ${sponsorsConfig.maxActiveContracts} contratos activos`,
    };
  }
  const offer = sponsorOffers(query).find((o) => o.id === offerId);
  if (!offer) return { ok: false, reason: "La oferta ya no está disponible" };
  const contract: SponsorContract = {
    id: `${offer.id}@${query.date}`,
    brandId: offer.brandId,
    brandName: offer.brandName,
    tier: offer.tier,
    payPerFight: offer.payPerFight,
    conditions: offer.conditions,
    signedOn: query.date,
    expiresOn: addDays(query.date, offer.durationDays),
    fightsPaid: 0,
    fightsUnpaid: 0,
    totalEarned: 0,
  };
  return { ok: true, contracts: [...query.contracts, contract], contract };
}

/** Declined ids that still matter on `date` (those of the current window). */
export function declineOffer(
  declined: readonly string[],
  offerId: string,
  date: string,
): string[] {
  const suffix = `:${windowIndex(date)}`;
  return [...declined, offerId].filter(
    (id, i, all) => id.endsWith(suffix) && all.indexOf(id) === i,
  );
}

/* ------------------------------ contract life ------------------------- */

export type ExpireResult = {
  contracts: SponsorContract[];
  ended: EndedContract[];
};

/**
 * Drop contracts whose term is over or that broke a `fightEvery` clause.
 * `lastFightDate` is the boxer's last fight; a contract signed later counts
 * from its signing day.
 */
export function expireContracts(
  contracts: readonly SponsorContract[],
  date: string,
  lastFightDate: string,
): ExpireResult {
  const kept: SponsorContract[] = [];
  const ended: EndedContract[] = [];
  for (const c of contracts) {
    let reason: EndReason | null = null;
    if (date > c.expiresOn) {
      reason = "vencido";
    } else {
      const since = lastFightDate > c.signedOn ? lastFightDate : c.signedOn;
      for (const cond of c.conditions) {
        if (cond.type === "fightEvery" && daysBetween(since, date) > cond.days) {
          reason = "inactividad";
        }
      }
    }
    if (reason) {
      ended.push({
        brandId: c.brandId,
        brandName: c.brandName,
        tier: c.tier,
        reason,
        date,
        totalEarned: c.totalEarned,
      });
    } else {
      kept.push(c);
    }
  }
  return { contracts: kept, ended };
}

export type SponsorPayout = {
  contractId: string;
  brandName: string;
  paid: boolean;
  amount: number;
  /** Labels of the conditions that were not met. */
  unmet: string[];
};

export type SettleInput = {
  outcome: FightOutcome;
  method: FightMethod;
  /** Boxer popularity before the fight result is applied. */
  popularity: number;
};

export function settleContracts(
  contracts: readonly SponsorContract[],
  fight: SettleInput,
): { contracts: SponsorContract[]; payouts: SponsorPayout[]; total: number } {
  const payouts: SponsorPayout[] = [];
  let total = 0;
  const next = contracts.map((c) => {
    const unmet: string[] = [];
    for (const cond of c.conditions) {
      if (cond.type === "win" && fight.outcome !== "win") unmet.push(conditionLabel(cond));
      if (cond.type === "ko" && !(fight.outcome === "win" && fight.method === "ko")) {
        unmet.push(conditionLabel(cond));
      }
      if (cond.type === "minPopularity" && fight.popularity < cond.value) {
        unmet.push(conditionLabel(cond));
      }
    }
    const paid = unmet.length === 0;
    const amount = paid ? c.payPerFight : 0;
    total += amount;
    payouts.push({
      contractId: c.id,
      brandName: c.brandName,
      paid,
      amount,
      unmet,
    });
    return {
      ...c,
      fightsPaid: c.fightsPaid + (paid ? 1 : 0),
      fightsUnpaid: c.fightsUnpaid + (paid ? 0 : 1),
      totalEarned: c.totalEarned + amount,
    };
  });
  return { contracts: next, payouts, total };
}

export function pushEnded(
  history: readonly EndedContract[],
  ended: readonly EndedContract[],
): EndedContract[] {
  const limit = sponsorsConfig.endedHistory;
  return [...ended, ...history].slice(0, limit);
}
