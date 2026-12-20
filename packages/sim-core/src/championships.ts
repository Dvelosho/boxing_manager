/**
 * Events / championships listing for the Boxers tab: novatos bracket,
 * weekly weight ranking and always-listed summer/year-end specials.
 */

import { z } from "zod";
import championshipsJson from "../data/championships.json" with { type: "json" };
import {
  getSpecialEvent,
  listSpecialEvents,
  specialEventBlock,
  type SpecialEventDef,
} from "./career.js";
import {
  eventCardCopy,
  eventConfigBlock,
  getEventConfig,
  isDailyEventConfig,
  listEventConfigs,
  type EventConfig,
  type EventFormat,
  type TournamentInstance,
} from "./events.js";
import {
  assessEventWeight,
  type EventWeightAssessment,
  type EventWeightBody,
} from "./eventWeight.js";
import { weightLimitFor, type WeightLimit } from "./weighIn.js";
import { addDays } from "./training.js";

const ChampionshipsConfigSchema = z.object({
  version: z.string(),
  novatos: z.object({
    id: z.string(),
    bracketSize: z.number().int().positive(),
    daysUntilStart: z.number().int().positive(),
    windowDays: z.number().int().positive(),
    maxPopularity: z.number().nonnegative(),
    noFatigueUntilEnd: z.boolean(),
    noInjuryUntilEnd: z.boolean(),
    npcLevel: z.string(),
  }),
  /** Lead floor for special/circuit enrollments that need a weight cut. */
  weightGate: z.object({
    specialMinLeadDays: z.number().int().positive(),
  }),
  ranking: z.object({
    weeklyFight: z.boolean(),
    freeDayAfterFight: z.boolean(),
    skillGainOnUsedMoves: z.number().positive(),
  }),
  specials: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      description: z.string(),
      eventType: z.enum(["friendly", "ranking"]),
      rounds: z.number().int().positive(),
      topN: z.number().int().positive(),
      fixedPrize: z.number().int().nonnegative(),
      loserPrize: z.number().int().nonnegative(),
      popularityBonus: z.number(),
      alwaysListed: z.boolean(),
      lockedUntilTopN: z.boolean(),
    }),
  ),
});

export type ChampionshipsConfig = z.infer<typeof ChampionshipsConfigSchema>;
export type ChampionshipSpecial = ChampionshipsConfig["specials"][number];

export const championshipsConfig: ChampionshipsConfig =
  ChampionshipsConfigSchema.parse(championshipsJson);

export type EventListingKind =
  | "novatos"
  | "ranking"
  | "special"
  | "circuit"
  | "tournament";

export type EventListingTournament = {
  configId: string;
  format: EventFormat;
  maxEntrants: number;
  entrants: number;
  registrationDeadline: string | null;
  entryFee: number;
  fightDays: number[];
  fatigueApplies: boolean;
  desertionPenalty: EventConfig["desertionPenalty"];
  prizes: EventConfig["prizes"];
  instanceId: string | null;
  instanceStatus: TournamentInstance["status"] | null;
};

export type EventListing = {
  id: string;
  kind: EventListingKind;
  label: string;
  description: string;
  eventType: "friendly" | "ranking";
  rounds: number;
  eligible: boolean;
  locked: boolean;
  lockReason: string | null;
  /** Special event id when applicable. */
  specialEventId?: string;
  topN?: number;
  fixedPrize?: number;
  loserPrize?: number;
  /** Present when the listing is a configurable inscription tournament. */
  tournament?: EventListingTournament;
};

function listingKindForConfig(config: EventConfig): EventListingKind {
  if (config.id === championshipsConfig.novatos.id) return "novatos";
  if (config.alwaysListed || config.lockedUntilTopN) return "special";
  if (config.format === "single_fight") return "circuit";
  return "tournament";
}

export type ListingBoxer = {
  id: string;
  name: string;
  popularity: number;
  weightClass: string;
  wins: number;
  losses: number;
  draws: number;
};

/** Rough ranking score inside a weight class (wins-weighted fame). */
export function rankingScore(b: ListingBoxer): number {
  return b.popularity * 2 + b.wins * 5 - b.losses * 2 + b.draws;
}

export function rankInWeightClass(
  boxer: ListingBoxer,
  field: readonly ListingBoxer[],
): number {
  const same = field
    .filter((b) => b.weightClass === boxer.weightClass)
    .sort((a, b) => rankingScore(b) - rankingScore(a) || a.name.localeCompare(b.name));
  const idx = same.findIndex((b) => b.id === boxer.id);
  return idx < 0 ? same.length + 1 : idx + 1;
}

export function novatosEligible(boxer: Pick<ListingBoxer, "popularity">): boolean {
  return boxer.popularity <= championshipsConfig.novatos.maxPopularity;
}

export function specialUnlock(
  special: ChampionshipSpecial,
  boxer: ListingBoxer,
  field: readonly ListingBoxer[],
): { locked: boolean; reason: string | null } {
  if (!special.lockedUntilTopN) return { locked: false, reason: null };
  const rank = rankInWeightClass(boxer, field);
  if (rank <= special.topN) return { locked: false, reason: null };
  return {
    locked: true,
    reason: `Requiere top ${special.topN} de ${boxer.weightClass} (vas ${rank}°)`,
  };
}

/**
 * Filtered list for a boxer: ranking + EventConfig tournaments (inscription),
 * including summer/year-end always listed (possibly locked). Legacy economy
 * specials not mirrored in events.json remain as circuit rows.
 */
export function listEventsForBoxer(
  boxer: ListingBoxer,
  field: readonly ListingBoxer[],
  tournaments: readonly TournamentInstance[] = [],
): EventListing[] {
  const out: EventListing[] = [];

  out.push({
    id: "ranking_peso",
    kind: "ranking",
    label: "Ranking de peso",
    description:
      "Inscripción con pelea semanal en fecha fija. El día siguiente a la pelea queda libre. Las peleas mejoran los skills usados.",
    eventType: "ranking",
    rounds: 5,
    eligible: true,
    locked: false,
    lockReason: null,
  });

  const covered = new Set<string>();
  for (const config of listEventConfigs()) {
    covered.add(config.id);
    const kind = listingKindForConfig(config);
    const popBlock = eventConfigBlock(config, boxer.popularity);
    let locked = popBlock !== null;
    let lockReason = popBlock;
    // Daily / skip-weigh-in events: hard class gate (no pesaje fallback).
    if (
      config.weightClass &&
      boxer.weightClass !== config.weightClass &&
      !locked &&
      (isDailyEventConfig(config) || config.skipWeighIn)
    ) {
      locked = true;
      lockReason = `Solo categoría ${config.weightClass}`;
    }
    if (config.lockedUntilTopN && config.topN !== undefined) {
      const rank = rankInWeightClass(boxer, field);
      if (rank > config.topN) {
        locked = true;
        lockReason = `Requiere top ${config.topN} de ${boxer.weightClass} (vas ${rank}°)`;
      }
    }
    // Daily: prefer the open bracket where this boxer is already enrolled.
    const open = isDailyEventConfig(config)
      ? tournaments.find(
          (t) =>
            t.configId === config.id &&
            (t.status === "open" || t.status === "in_progress") &&
            t.entrants.some(
              (e) =>
                e.boxerId === boxer.id &&
                (e.status === "registered" || e.status === "active"),
            ),
        ) ??
        tournaments.find((t) => t.configId === config.id && t.status === "open")
      : tournaments.find(
          (t) => t.configId === config.id && t.status === "open",
        );
    const registered = open
      ? open.entrants.filter((e) => e.status === "registered" || e.status === "active")
          .length
      : 0;
    out.push({
      id: config.id,
      kind,
      label: config.label,
      description: `${config.description} ${eventCardCopy(config).closeHint}`,
      eventType: config.eventType,
      rounds: config.rounds,
      eligible: !locked,
      locked,
      lockReason,
      specialEventId: config.id,
      ...(config.topN !== undefined ? { topN: config.topN } : {}),
      fixedPrize: config.prizes.first,
      ...(config.prizes.second !== undefined
        ? { loserPrize: config.prizes.second }
        : {}),
      tournament: {
        configId: config.id,
        format: config.format,
        maxEntrants: config.maxEntrants,
        entrants: registered,
        registrationDeadline: open?.registrationDeadline ?? null,
        entryFee: config.entryFee,
        fightDays: [...config.fightDays],
        fatigueApplies: config.fatigueApplies,
        desertionPenalty: config.desertionPenalty,
        prizes: config.prizes,
        instanceId: open?.id ?? null,
        instanceStatus: open?.status ?? null,
      },
    });
  }

  // Legacy economy specials not yet migrated into events.json.
  for (const ev of listSpecialEvents()) {
    if (covered.has(ev.id)) continue;
    if (ev.id.startsWith("tutorial_")) continue;
    const block = specialEventBlock(ev.id, boxer.popularity);
    out.push({
      id: ev.id,
      kind: "circuit",
      label: ev.label,
      description: ev.description,
      eventType: ev.eventType,
      rounds: ev.rounds,
      eligible: block === null,
      locked: block !== null,
      lockReason: block,
      specialEventId: ev.id,
      fixedPrize: ev.fixedPrize,
      loserPrize: ev.loserPrize,
    });
  }

  return out;
}

export type NovatosEntry = {
  boxerId: string;
  enrolledOn: string;
  startsOn: string;
  endsOn: string;
  /** NPC rival ids for the bracket (size bracketSize-1). */
  npcIds: string[];
  /** Semis then final event ids once generated. */
  eventIds: string[];
  status: "pending" | "active" | "done";
};

export function novatosWindow(enrolledOn: string): {
  startsOn: string;
  endsOn: string;
} {
  const { daysUntilStart, windowDays } = championshipsConfig.novatos;
  const startsOn = addDays(enrolledOn, daysUntilStart);
  return { startsOn, endsOn: addDays(startsOn, windowDays - 1) };
}

/** Default lead days for a listing kind (before tightening with the gap). */
export function defaultEnrollmentLeadDays(
  kind: EventListingKind,
  configId?: string,
): number {
  if (kind === "ranking") return 7;
  const config = configId ? getEventConfig(configId) : undefined;
  if (config) {
    const firstFight = config.fightDays[0] ?? 0;
    return config.registrationDeadline + firstFight;
  }
  if (kind === "novatos") return championshipsConfig.novatos.daysUntilStart;
  return championshipsConfig.weightGate.specialMinLeadDays;
}

/**
 * Weight limit used when enrolling into a listing. Prefer the special's own
 * class; otherwise the boxer's class (so verano / ranking still have a scale).
 */
export function enrollmentWeightLimit(
  listing: Pick<EventListing, "eventType" | "specialEventId">,
  boxerWeightClass: string,
): WeightLimit | undefined {
  if (listing.specialEventId) {
    const config = getEventConfig(listing.specialEventId);
    if (config?.skipWeighIn) return undefined;
  }
  return weightLimitFor({
    eventType: listing.eventType,
    ...(listing.specialEventId ? { specialEventId: listing.specialEventId } : {}),
    weightClass: boxerWeightClass,
  });
}

/** Assess whether the boxer can make the listing's weigh-in in its lead time. */
export function assessListingWeight(
  listing: Pick<EventListing, "kind" | "eventType" | "specialEventId" | "tournament">,
  body: EventWeightBody,
  gameDate: string,
): EventWeightAssessment | null {
  const limit = enrollmentWeightLimit(listing, body.weightClass);
  if (!limit) return null;
  return assessEventWeight({
    body,
    limit,
    fromDate: gameDate,
    daysAvailable: defaultEnrollmentLeadDays(
      listing.kind,
      listing.tournament?.configId ?? listing.specialEventId,
    ),
  });
}

/**
 * Fight date for an enrollment. Ranking is weekly; inscription tournaments
 * schedule on close (caller uses tournament matches). Other listings use
 * weight lead or same-day when already on weight.
 */
export function enrollmentFightDate(
  kind: EventListingKind,
  gameDate: string,
  assessment: EventWeightAssessment | null,
  configId?: string,
): string {
  if (kind === "ranking") return nextRankingFightDate(gameDate);
  const config = configId ? getEventConfig(configId) : undefined;
  if (config) {
    // Plan weight cuts against the deadline close (cupo may close earlier;
    // weigh-in still enforces the real fight date).
    return addDays(
      gameDate,
      config.registrationDeadline + (config.fightDays[0] ?? 0),
    );
  }
  if (kind === "novatos") return novatosWindow(gameDate).startsOn;
  if (!assessment || (assessment.status === "ok" && (assessment.daysNeeded ?? 0) <= 0)) {
    return gameDate;
  }
  const need = Math.max(
    assessment.daysNeeded ?? 0,
    championshipsConfig.weightGate.specialMinLeadDays,
  );
  return addDays(gameDate, need);
}

/** Lock a listing when the boxer cannot make weight in its lead time. */
export function applyWeightGateToListing(
  listing: EventListing,
  body: EventWeightBody,
  gameDate: string,
): EventListing {
  if (listing.locked) return listing;
  const configId = listing.tournament?.configId ?? listing.specialEventId;
  const config = configId ? getEventConfig(configId) : undefined;
  if (config?.skipWeighIn) return listing;
  const assessment = assessListingWeight(listing, body, gameDate);
  if (!assessment || assessment.status !== "impossible") return listing;
  return {
    ...listing,
    locked: true,
    eligible: false,
    lockReason: assessment.message,
  };
}

export function isInsideNovatosShield(
  entry: Pick<NovatosEntry, "status" | "endsOn"> | null | undefined,
  date: string,
): boolean {
  if (!entry || entry.status === "done") return false;
  if (!championshipsConfig.novatos.noFatigueUntilEnd) return false;
  return date <= entry.endsOn;
}

export type RankingEnrollment = {
  boxerId: string;
  weightClass: string;
  enrolledOn: string;
  /** Next weekly fight date. */
  nextFightOn: string;
  /** Day after last fight is free of obligations. */
  freeUntil?: string | null;
};

export function nextRankingFightDate(fromDate: string): string {
  return addDays(fromDate, 7);
}

export function freeDayAfter(fightDate: string): string {
  return addDays(fightDate, 1);
}

export function rankingSkillGain(): number {
  return championshipsConfig.ranking.skillGainOnUsedMoves;
}

export function specialDefOrEconomy(id: string): SpecialEventDef | ChampionshipSpecial | undefined {
  return (
    championshipsConfig.specials.find((s) => s.id === id) ?? getSpecialEvent(id)
  );
}
