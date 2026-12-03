/**
 * Gym sponsorships: brands send offers attracted by one boxer of the gym
 * (a concrete reason from their stats, style, record or popularity). The
 * contract and its pay belong to the gym (`gymId`); the conditions are
 * measured with the fights of the boxer that attracted the brand. Contracts
 * last a number of game days and can be renewed near their end.
 *
 * Pure and deterministic: offers come from a mulberry32 seeded by
 * (seedKey, drop day); time only enters through game dates. Every number
 * lives in data/sponsors.json.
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

const StatSchema = z.enum(["fuerza", "agilidad", "vitalidad"]);

const ReasonRuleSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("stat"), stat: StatSchema, min: z.number() }),
  z.object({ type: z.literal("style"), style: z.string() }),
  z.object({ type: z.literal("popularity"), min: z.number() }),
  z.object({ type: z.literal("wins"), min: z.number().int().nonnegative() }),
  z.object({ type: z.literal("any") }),
]);

const BenefitsSchema = z.object({
  /** Share (0–1) of the paid training sessions the brand pays. */
  trainingDiscount: z.number().min(0).max(1).optional(),
  /** Share (0–1) of the food of every gym boxer the brand pays while the contract lasts. */
  foodDiscount: z.number().min(0).max(1).optional(),
  /** Staff role (see `staffRoles`) the brand lends to the gym, without wage. */
  staff: z.string().optional(),
});

const SponsorsConfigSchema = z.object({
  version: z.string(),
  maxActiveContracts: z.number().int().positive(),
  /** Cap of active contracts by gym level (string keys "1"…). */
  gymLevelCaps: z.record(z.string(), z.number().int().positive()).default({}),
  /** How many sponsors one boxer can attract, by their fame. */
  boxerFameSlots: z
    .array(
      z.object({
        minPopularity: z.number().nonnegative(),
        slots: z.number().int().positive(),
      }),
    )
    .default([]),
  cancellation: z
    .object({
      gymFamePenalty: z.number().nonnegative(),
      boxerFamePenalty: z.number().nonnegative(),
    })
    .default({ gymFamePenalty: 4, boxerFamePenalty: 1 }),
  payStep: z.number().int().positive(),
  historyLimit: z.number().int().nonnegative(),
  offers: z.object({
    /** A drop happens every N game days (counted from a fixed epoch). */
    everyDays: z.number().int().positive(),
    /** Probability that a drop brings an offer. */
    chance: z.number().min(0).max(1),
    maxPending: z.number().int().positive(),
    /** Game days to answer an offer, the arrival day included. */
    expiryDays: z.number().int().positive(),
    /** Always roll one offer after a relevant fight/event. */
    afterEvent: z.boolean().default(true),
  }),
  manualSearch: z
    .object({
      freePerWeek: z.number().int().positive(),
      /** 0=domingo … 3=miércoles. */
      resetWeekday: z.number().int().min(0).max(6),
    })
    .default({ freePerWeek: 1, resetWeekday: 3 }),
  renewal: z.object({
    /** The renewal mail arrives so this many days remain, the last day included. */
    noticeDays: z.number().int().positive(),
  }),
  staffRoles: z.record(
    z.string(),
    z.object({ label: z.string(), comingSoon: z.string().optional() }),
  ),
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
      benefits: BenefitsSchema.default({}),
      reasons: z
        .array(z.object({ when: ReasonRuleSchema, text: z.string(), body: z.string() }))
        .min(1),
    }),
  ),
});

export type SponsorsConfig = z.infer<typeof SponsorsConfigSchema>;
export type SponsorCondition = z.infer<typeof ConditionSchema>;
export type SponsorBenefits = z.infer<typeof BenefitsSchema>;
export type ReasonRule = z.infer<typeof ReasonRuleSchema>;
export type SponsorTier = SponsorsConfig["tiers"][number];
export type SponsorBrand = SponsorsConfig["brands"][number];
export type BrandReason = SponsorBrand["reasons"][number];

export const sponsorsConfig: SponsorsConfig =
  SponsorsConfigSchema.parse(sponsorsJson);

for (const brand of sponsorsConfig.brands) {
  if (!sponsorsConfig.tiers.some((t) => t.id === brand.tier)) {
    throw new Error(`Marca ${brand.id}: nivel desconocido ${brand.tier}`);
  }
  const staff = brand.benefits.staff;
  if (staff !== undefined && !sponsorsConfig.staffRoles[staff]) {
    throw new Error(`Marca ${brand.id}: rol de personal desconocido ${staff}`);
  }
}

export type FightOutcome = "win" | "loss" | "draw";
export type FightMethod = "ko" | "decision";

export function getBrand(id: string): SponsorBrand | undefined {
  return sponsorsConfig.brands.find((b) => b.id === id);
}

export function tierDef(tierId: string): SponsorTier | undefined {
  return sponsorsConfig.tiers.find((t) => t.id === tierId);
}

export function isTierUnlocked(tierId: string, popularity: number): boolean {
  const tier = tierDef(tierId);
  return tier !== undefined && popularity >= tier.minPopularity;
}

export function staffRole(id: string): SponsorsConfig["staffRoles"][string] | undefined {
  return sponsorsConfig.staffRoles[id];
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

/* --------------------------------- types ------------------------------ */

/** What a brand looks at in a boxer of the gym. */
export type SponsorCandidate = {
  id: string;
  name: string;
  popularity: number;
  stats: { fuerza: number; agilidad: number; vitalidad: number };
  style: string;
  wins: number;
  /** Last fight (or creation): `fightEvery` clauses count from it. */
  lastFightDate: string;
};

/** Terms shared by an offer and the contract it becomes. */
export type SponsorTerms = {
  brandId: string;
  brandName: string;
  tier: string;
  payPerFight: number;
  durationDays: number;
  conditions: SponsorCondition[];
  benefits: SponsorBenefits;
};

/** Why the brand wants the boxer, already written for the mail. */
export type OfferReason = { text: string; body: string };

export type SponsorOffer = SponsorTerms & {
  id: string;
  kind: "nueva" | "renovacion";
  gymId: string;
  /** Boxer that attracted the brand; the conditions use their fights. */
  boxerId: string;
  boxerName: string;
  reason: OfferReason;
  arrivedOn: string;
  /** Last day (inclusive) to answer. */
  expiresOn: string;
  /** Contract a renewal extends. */
  contractId?: string;
};

export type SponsorContract = SponsorTerms & {
  id: string;
  gymId: string;
  boxerId: string;
  boxerName: string;
  signedOn: string;
  /** Last day (inclusive) the contract is valid. */
  expiresOn: string;
  renewals: number;
  /** Renewal of the current term: offered by mail or declined. */
  renewalStatus?: "ofrecida" | "rechazada";
  fightsPaid: number;
  fightsUnpaid: number;
  totalEarned: number;
};

export type HistoryOutcome =
  | "rechazada"
  | "expirada"
  | "finalizado"
  | "inactividad"
  | "sin-boxeador"
  | "cancelado";

/** A resolved offer or an ended contract, as shown in the gym's history. */
export type SponsorHistoryEntry = {
  id: string;
  gymId: string;
  brandId: string;
  brandName: string;
  tier: string;
  boxerId: string;
  boxerName: string;
  outcome: HistoryOutcome;
  date: string;
  payPerFight: number;
  totalEarned: number;
  renewals: number;
};

/** Contracts and history of every gym of the manager (each item has its gymId). */
export type SponsorshipState = {
  contracts: SponsorContract[];
  history: SponsorHistoryEntry[];
  /** Last free manual sponsor search (YYYY-MM-DD). */
  lastManualSearchOn?: string | null;
};

export function emptySponsorship(): SponsorshipState {
  return { contracts: [], history: [], lastManualSearchOn: null };
}

/** UTC weekday of an ISO date (0=domingo … 6=sábado). */
export function weekdayOf(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/** Start of the free-search week (most recent reset weekday on or before `date`). */
export function searchWeekStart(date: string): string {
  const reset = sponsorsConfig.manualSearch.resetWeekday;
  const back = (weekdayOf(date) - reset + 7) % 7;
  return addDays(date, -back);
}

export function canManualSponsorSearch(
  state: Pick<SponsorshipState, "lastManualSearchOn">,
  date: string,
): boolean {
  const last = state.lastManualSearchOn;
  if (!last) return true;
  return searchWeekStart(last) < searchWeekStart(date);
}

/** Active contract cap for a gym level (L1 = 2 by default). */
export function maxGymSponsorContracts(gymLevel: number): number {
  const caps = sponsorsConfig.gymLevelCaps;
  const key = String(Math.max(1, Math.floor(gymLevel)));
  return caps[key] ?? sponsorsConfig.maxActiveContracts;
}

/** How many sponsors one boxer can attract at this fame. */
export function maxBoxerSponsorSlots(popularity: number): number {
  const tiers = sponsorsConfig.boxerFameSlots;
  if (tiers.length === 0) return sponsorsConfig.maxActiveContracts;
  let best = tiers[0]!.slots;
  for (const t of tiers) {
    if (popularity >= t.minPopularity) best = t.slots;
  }
  return best;
}

export type CancelContractResult =
  | {
      ok: true;
      state: SponsorshipState;
      gymFamePenalty: number;
      boxerFamePenalty: number;
      boxerId: string;
    }
  | { ok: false; reason: string };

/**
 * Cancel a contract anytime: fame penalty (heavier on the gym) and immediate
 * loss of benefits. The brand goes to history as `cancelado`.
 */
export function cancelContract(
  state: SponsorshipState,
  contractId: string,
  date: string,
): CancelContractResult {
  const contract = state.contracts.find((c) => c.id === contractId);
  if (!contract) return { ok: false, reason: "Contrato no encontrado" };
  const { gymFamePenalty, boxerFamePenalty } = sponsorsConfig.cancellation;
  return {
    ok: true,
    gymFamePenalty,
    boxerFamePenalty,
    boxerId: contract.boxerId,
    state: {
      ...state,
      contracts: state.contracts.filter((c) => c.id !== contractId),
      history: pushHistory(state.history, [
        historyEntry(contract, "cancelado", date),
      ]),
    },
  };
}

export function gymContracts(
  state: { readonly contracts: readonly SponsorContract[] },
  gymId: string,
): SponsorContract[] {
  return state.contracts.filter((c) => c.gymId === gymId);
}

export function gymHistory(
  state: Pick<SponsorshipState, "history">,
  gymId: string,
): SponsorHistoryEntry[] {
  return state.history.filter((h) => h.gymId === gymId);
}

export function pushHistory(
  history: readonly SponsorHistoryEntry[],
  entries: readonly SponsorHistoryEntry[],
): SponsorHistoryEntry[] {
  return [...entries, ...history].slice(0, sponsorsConfig.historyLimit);
}

/* -------------------------------- reasons ----------------------------- */

function ruleValue(rule: ReasonRule, boxer: SponsorCandidate): number | null {
  switch (rule.type) {
    case "stat":
      return boxer.stats[rule.stat] >= rule.min ? boxer.stats[rule.stat] : null;
    case "popularity":
      return boxer.popularity >= rule.min ? boxer.popularity : null;
    case "wins":
      return boxer.wins >= rule.min ? boxer.wins : null;
    case "style":
      return boxer.style === rule.style ? 0 : null;
    case "any":
      return 0;
  }
}

/** First reason of the brand the boxer meets, written for the mail; null when none. */
export function offerReason(
  brand: SponsorBrand,
  boxer: SponsorCandidate,
): OfferReason | null {
  for (const reason of brand.reasons) {
    const value = ruleValue(reason.when, boxer);
    if (value === null) continue;
    const fill = (s: string) =>
      s.replaceAll("{boxer}", boxer.name).replaceAll("{value}", String(Math.round(value)));
    return { text: fill(reason.text), body: fill(reason.body) };
  }
  return null;
}

/* -------------------------------- offers ------------------------------ */

const DROP_EPOCH = "2000-01-01";

function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export function isDropDay(date: string): boolean {
  return daysBetween(DROP_EPOCH, date) % sponsorsConfig.offers.everyDays === 0;
}

/** Last day (inclusive) to answer an offer that arrived on `arrivedOn`. */
export function offerExpiry(arrivedOn: string): string {
  return addDays(arrivedOn, sponsorsConfig.offers.expiryDays - 1);
}

/** Days left to answer, today included (0 = already expired). */
export function daysToAnswer(expiresOn: string, date: string): number {
  return Math.max(0, daysBetween(date, expiresOn) + 1);
}

/**
 * Drop days in (fromDate, toDate] whose offers would still be open on
 * `toDate`; older drops would have arrived and expired in between.
 */
export function openDropDays(fromDate: string, toDate: string): string[] {
  const days: string[] = [];
  const total = daysBetween(fromDate, toDate);
  for (let i = 1; i <= total; i++) {
    const day = addDays(fromDate, i);
    if (isDropDay(day) && offerExpiry(day) >= toDate) days.push(day);
  }
  return days;
}

export type OfferDropInput = {
  /** Stable key per gym so each one gets its own offers. */
  seedKey: string;
  gymId: string;
  date: string;
  roster: readonly SponsorCandidate[];
  gymPopularity: number;
  contracts: readonly SponsorContract[];
  /** Offers still waiting for an answer. */
  pending: readonly SponsorOffer[];
  /** Skip the arrival roll (a migrated save gets its first offer right away). */
  force?: boolean;
};

/**
 * Offer arriving on `date` (none or one): a seeded roll decides if a brand
 * writes, then picks one (brand, boxer) pair among brands of an unlocked tier
 * (the boxer's or the gym's popularity, whichever is higher) that have no
 * contract or pending offer with the gym and a reason to want that boxer.
 */
export function dropOffers(input: OfferDropInput): SponsorOffer[] {
  const { offers, payStep } = sponsorsConfig;
  const pending = input.pending.filter((o) => o.gymId === input.gymId);
  if (pending.length >= offers.maxPending) return [];
  const rng = createRng(
    hashString(`${input.seedKey}:${daysBetween(DROP_EPOCH, input.date)}`),
  );
  if (rng.next() >= offers.chance && !input.force) return [];
  const busy = new Set([
    ...gymContracts(input, input.gymId).map((c) => c.brandId),
    ...pending.map((o) => o.brandId),
  ]);
  const candidates: { brand: SponsorBrand; boxer: SponsorCandidate; reason: OfferReason }[] = [];
  for (const brand of sponsorsConfig.brands) {
    if (busy.has(brand.id)) continue;
    for (const boxer of input.roster) {
      if (!isTierUnlocked(brand.tier, Math.max(boxer.popularity, input.gymPopularity))) {
        continue;
      }
      const reason = offerReason(brand, boxer);
      if (reason) candidates.push({ brand, boxer, reason });
    }
  }
  if (candidates.length === 0) return [];
  const pick = candidates[Math.floor(rng.next() * candidates.length)]!;
  const [lo, hi] = pick.brand.pay;
  const raw = lo + (hi - lo) * rng.next();
  return [
    {
      id: `oferta:${input.gymId}:${pick.brand.id}:${input.date}`,
      kind: "nueva",
      gymId: input.gymId,
      boxerId: pick.boxer.id,
      boxerName: pick.boxer.name,
      reason: pick.reason,
      brandId: pick.brand.id,
      brandName: pick.brand.name,
      tier: pick.brand.tier,
      payPerFight: Math.max(payStep, Math.round(raw / payStep) * payStep),
      durationDays: pick.brand.durationDays,
      conditions: pick.brand.conditions,
      benefits: pick.brand.benefits,
      arrivedOn: input.date,
      expiresOn: offerExpiry(input.date),
    },
  ];
}

export function historyEntry(
  item: SponsorOffer | SponsorContract,
  outcome: HistoryOutcome,
  date: string,
): SponsorHistoryEntry {
  const contract = "signedOn" in item ? item : null;
  return {
    id: `${item.id}@${outcome}:${date}`,
    gymId: item.gymId,
    brandId: item.brandId,
    brandName: item.brandName,
    tier: item.tier,
    boxerId: item.boxerId,
    boxerName: item.boxerName,
    outcome,
    date,
    payPerFight: item.payPerFight,
    totalEarned: contract?.totalEarned ?? 0,
    renewals: contract?.renewals ?? 0,
  };
}

export type OfferCaps = {
  gymLevel?: number;
  /** Popularity of the boxer that attracted the brand. */
  boxerPopularity?: number;
};

export type OfferAnswer =
  | { ok: true; state: SponsorshipState; contract?: SponsorContract }
  | { ok: false; reason: string };

/** Sign a new offer or extend the contract of a renewal. */
export function acceptOffer(
  state: SponsorshipState,
  offer: SponsorOffer,
  date: string,
  rosterIds: readonly string[],
  caps: OfferCaps = {},
): OfferAnswer {
  if (date > offer.expiresOn) return { ok: false, reason: "La oferta ya venció" };
  if (!rosterIds.includes(offer.boxerId)) {
    return { ok: false, reason: `${offer.boxerName} ya no está en el gym` };
  }
  if (offer.kind === "renovacion") {
    const current = state.contracts.find((c) => c.id === offer.contractId);
    if (!current) return { ok: false, reason: "El contrato ya terminó" };
    const renewed: SponsorContract = {
      ...current,
      expiresOn: addDays(current.expiresOn, current.durationDays),
      renewals: current.renewals + 1,
    };
    delete renewed.renewalStatus;
    return {
      ok: true,
      state: {
        ...state,
        contracts: state.contracts.map((c) => (c.id === current.id ? renewed : c)),
      },
      contract: renewed,
    };
  }
  const active = gymContracts(state, offer.gymId);
  const gymCap = maxGymSponsorContracts(caps.gymLevel ?? 1);
  if (active.length >= gymCap) {
    return {
      ok: false,
      reason: `Máximo ${gymCap} contratos activos (nivel ${caps.gymLevel ?? 1} del gym)`,
    };
  }
  const boxerCap = maxBoxerSponsorSlots(caps.boxerPopularity ?? 0);
  const onBoxer = active.filter((c) => c.boxerId === offer.boxerId).length;
  if (onBoxer >= boxerCap) {
    return {
      ok: false,
      reason: `${offer.boxerName} ya tiene ${boxerCap} patrocinios (sube su fama para más)`,
    };
  }
  if (active.some((c) => c.brandId === offer.brandId)) {
    return { ok: false, reason: `Ya tienes un contrato con ${offer.brandName}` };
  }
  const contract: SponsorContract = {
    id: `contrato:${offer.gymId}:${offer.brandId}:${date}`,
    gymId: offer.gymId,
    boxerId: offer.boxerId,
    boxerName: offer.boxerName,
    brandId: offer.brandId,
    brandName: offer.brandName,
    tier: offer.tier,
    payPerFight: offer.payPerFight,
    durationDays: offer.durationDays,
    conditions: offer.conditions,
    benefits: offer.benefits,
    signedOn: date,
    expiresOn: addDays(date, offer.durationDays - 1),
    renewals: 0,
    fightsPaid: 0,
    fightsUnpaid: 0,
    totalEarned: 0,
  };
  return {
    ok: true,
    state: { ...state, contracts: [...state.contracts, contract] },
    contract,
  };
}

/** Turn an offer down: a new one goes to the history; a renewal lets the contract end. */
export function declineOffer(
  state: SponsorshipState,
  offer: SponsorOffer,
  date: string,
): SponsorshipState {
  if (offer.kind === "renovacion") {
    return {
      ...state,
      contracts: state.contracts.map((c) =>
        c.id === offer.contractId ? { ...c, renewalStatus: "rechazada" as const } : c,
      ),
    };
  }
  return {
    ...state,
    history: pushHistory(state.history, [historyEntry(offer, "rechazada", date)]),
  };
}

/* ------------------------------ contract life ------------------------- */

/** First day the renewal of the current term can be answered. */
export function renewalOpensOn(contract: Pick<SponsorContract, "expiresOn">): string {
  return addDays(contract.expiresOn, -(sponsorsConfig.renewal.noticeDays - 1));
}

function renewalOffer(c: SponsorContract): SponsorOffer {
  const arrivedOn = renewalOpensOn(c);
  return {
    id: `renovacion:${c.id}:${c.expiresOn}`,
    kind: "renovacion",
    gymId: c.gymId,
    boxerId: c.boxerId,
    boxerName: c.boxerName,
    reason: {
      text: "quiere renovar",
      body: `El contrato que firmamos por ${c.boxerName} está por terminar. Queremos renovarlo ${c.durationDays} días más con las mismas condiciones.`,
    },
    brandId: c.brandId,
    brandName: c.brandName,
    tier: c.tier,
    payPerFight: c.payPerFight,
    durationDays: c.durationDays,
    conditions: c.conditions,
    benefits: c.benefits,
    arrivedOn: arrivedOn > c.signedOn ? arrivedOn : c.signedOn,
    expiresOn: c.expiresOn,
    contractId: c.id,
  };
}

export type ContractsUpdate = {
  state: SponsorshipState;
  /** Contracts that ended, as history entries (already in `state.history`). */
  ended: SponsorHistoryEntry[];
  /** Renewal offers sent today. */
  renewals: SponsorOffer[];
};

/**
 * Bring the contracts of `gymId` to `date`: end those past their term, those
 * whose boxer broke a `fightEvery` clause or left the gym, and send the
 * renewal offer of the ones entering their last days.
 */
export function updateContracts(
  state: SponsorshipState,
  gymId: string,
  date: string,
  roster: readonly SponsorCandidate[],
): ContractsUpdate {
  const ended: SponsorHistoryEntry[] = [];
  const renewals: SponsorOffer[] = [];
  const contracts: SponsorContract[] = [];
  for (const c of state.contracts) {
    if (c.gymId !== gymId) {
      contracts.push(c);
      continue;
    }
    const boxer = roster.find((b) => b.id === c.boxerId);
    let outcome: HistoryOutcome | null = null;
    if (!boxer) {
      outcome = "sin-boxeador";
    } else if (date > c.expiresOn) {
      outcome = "finalizado";
    } else {
      const since = boxer.lastFightDate > c.signedOn ? boxer.lastFightDate : c.signedOn;
      for (const cond of c.conditions) {
        if (cond.type === "fightEvery" && daysBetween(since, date) > cond.days) {
          outcome = "inactividad";
        }
      }
    }
    if (outcome) {
      ended.push(historyEntry(c, outcome, outcome === "finalizado" ? c.expiresOn : date));
      continue;
    }
    if (c.renewalStatus === undefined && date >= renewalOpensOn(c)) {
      renewals.push(renewalOffer(c));
      contracts.push({ ...c, renewalStatus: "ofrecida" });
    } else {
      contracts.push(c);
    }
  }
  return {
    state: { contracts, history: pushHistory(state.history, ended) },
    ended,
    renewals,
  };
}

/* --------------------------------- payouts ---------------------------- */

export type SponsorPayout = {
  contractId: string;
  brandName: string;
  paid: boolean;
  amount: number;
  /** Labels of the conditions that were not met. */
  unmet: string[];
};

export type SettleInput = {
  boxerId: string;
  outcome: FightOutcome;
  method: FightMethod;
  /** Boxer popularity before the fight result is applied. */
  popularity: number;
};

/**
 * Force one passive offer after a fight/event (ignores the weekly drop roll).
 * Returns [] when the gym is full of pending offers or no brand fits.
 */
export function offerAfterEvent(input: OfferDropInput): SponsorOffer[] {
  if (!sponsorsConfig.offers.afterEvent) return [];
  return dropOffers({ ...input, force: true });
}

/**
 * Free manual sponsor search (1×/week, reset Wednesday). Marks the week as
 * used even when no brand answers, so the player cannot spam the roll.
 */
export function manualSponsorSearch(
  state: SponsorshipState,
  input: OfferDropInput,
): { ok: true; state: SponsorshipState; offers: SponsorOffer[] } | { ok: false; reason: string } {
  if (!canManualSponsorSearch(state, input.date)) {
    return {
      ok: false,
      reason: "La búsqueda gratis se reinicia el miércoles",
    };
  }
  const offers = dropOffers({ ...input, force: true });
  return {
    ok: true,
    offers,
    state: { ...state, lastManualSearchOn: input.date },
  };
}

/** Pay the contracts a boxer's fight is measured for (the money goes to their gym). */
export function settleContracts(
  contracts: readonly SponsorContract[],
  fight: SettleInput,
): { contracts: SponsorContract[]; payouts: SponsorPayout[]; total: number } {
  const payouts: SponsorPayout[] = [];
  let total = 0;
  const next = contracts.map((c) => {
    if (c.boxerId !== fight.boxerId) return c;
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
    payouts.push({ contractId: c.id, brandName: c.brandName, paid, amount, unmet });
    return {
      ...c,
      fightsPaid: c.fightsPaid + (paid ? 1 : 0),
      fightsUnpaid: c.fightsUnpaid + (paid ? 0 : 1),
      totalEarned: c.totalEarned + amount,
    };
  });
  return { contracts: next, payouts, total };
}

/* -------------------------------- benefits ---------------------------- */

export type TrainingSponsor = { pct: number; brandName: string; contractId: string };

function activeOn(c: SponsorContract, gymId: string, date: string): boolean {
  return c.gymId === gymId && c.signedOn <= date && date <= c.expiresOn;
}

/** Best training discount of the gym's active contracts on `date` (they do not add up). */
export function trainingSponsor(
  state: Pick<SponsorshipState, "contracts">,
  gymId: string,
  date: string,
): TrainingSponsor | null {
  let best: TrainingSponsor | null = null;
  for (const c of state.contracts) {
    const pct = c.benefits.trainingDiscount ?? 0;
    if (pct <= 0 || !activeOn(c, gymId, date)) continue;
    if (!best || pct > best.pct) best = { pct, brandName: c.brandName, contractId: c.id };
  }
  return best;
}

export type FoodSponsor = { pct: number; brandName: string; contractId: string };

/** Best food discount of the gym's active contracts on `date` (they do not add up). */
export function foodSponsor(
  state: Pick<SponsorshipState, "contracts">,
  gymId: string,
  date: string,
): FoodSponsor | null {
  let best: FoodSponsor | null = null;
  for (const c of state.contracts) {
    const pct = c.benefits.foodDiscount ?? 0;
    if (pct <= 0 || !activeOn(c, gymId, date)) continue;
    if (!best || pct > best.pct) best = { pct, brandName: c.brandName, contractId: c.id };
  }
  return best;
}

export type SponsorStaffMember = {
  role: string;
  label: string;
  comingSoon?: string;
  brandName: string;
  contractId: string;
  /** Last day (inclusive) the gym has them. */
  until: string;
};

/** Staff lent by the gym's active contracts; no wage while the contract lasts. */
export function sponsorStaff(
  state: Pick<SponsorshipState, "contracts">,
  gymId: string,
  date: string,
): SponsorStaffMember[] {
  return state.contracts.flatMap((c) => {
    const role = c.benefits.staff;
    const def = role ? staffRole(role) : undefined;
    if (!role || !def || !activeOn(c, gymId, date)) return [];
    return [
      {
        role,
        label: def.label,
        ...(def.comingSoon ? { comingSoon: def.comingSoon } : {}),
        brandName: c.brandName,
        contractId: c.id,
        until: c.expiresOn,
      },
    ];
  });
}

/* -------------------------------- migration --------------------------- */

/** Contract as saved per boxer before sponsorships moved to the gym. */
export type LegacyContract = {
  id: string;
  brandId: string;
  brandName: string;
  tier: string;
  payPerFight: number;
  conditions: SponsorCondition[];
  signedOn: string;
  expiresOn: string;
  fightsPaid: number;
  fightsUnpaid: number;
  totalEarned: number;
};

export type LegacyEnded = {
  brandId: string;
  brandName: string;
  tier: string;
  reason: "vencido" | "inactividad";
  date: string;
  totalEarned: number;
};

export type LegacyBoxerSponsorship = {
  id: string;
  name: string;
  isRival?: boolean;
  sponsorship?: {
    contracts?: readonly LegacyContract[];
    ended?: readonly LegacyEnded[];
  };
};

/**
 * Gym sponsorship built from the per-boxer contracts of older saves: every
 * contract keeps its terms, dates and earnings and becomes the gym's, still
 * measured with the same boxer. Ended contracts go to the history.
 */
export function migrateSponsorship(
  boxers: readonly LegacyBoxerSponsorship[],
  gymId: string,
): SponsorshipState {
  const contracts: SponsorContract[] = [];
  const history: SponsorHistoryEntry[] = [];
  for (const b of boxers) {
    if (b.isRival) continue;
    for (const c of b.sponsorship?.contracts ?? []) {
      contracts.push({
        id: `contrato:${gymId}:${c.id}`,
        gymId,
        boxerId: b.id,
        boxerName: b.name,
        brandId: c.brandId,
        brandName: c.brandName,
        tier: c.tier,
        payPerFight: c.payPerFight,
        durationDays: Math.max(1, daysBetween(c.signedOn, c.expiresOn) + 1),
        conditions: c.conditions,
        benefits: {},
        signedOn: c.signedOn,
        expiresOn: c.expiresOn,
        renewals: 0,
        fightsPaid: c.fightsPaid,
        fightsUnpaid: c.fightsUnpaid,
        totalEarned: c.totalEarned,
      });
    }
    for (const e of b.sponsorship?.ended ?? []) {
      history.push({
        id: `legacy:${b.id}:${e.brandId}:${e.date}`,
        gymId,
        brandId: e.brandId,
        brandName: e.brandName,
        tier: e.tier,
        boxerId: b.id,
        boxerName: b.name,
        outcome: e.reason === "vencido" ? "finalizado" : "inactividad",
        date: e.date,
        payPerFight: 0,
        totalEarned: e.totalEarned,
        renewals: 0,
      });
    }
  }
  history.sort((a, b) => b.date.localeCompare(a.date));
  return { contracts, history: history.slice(0, sponsorsConfig.historyLimit) };
}
