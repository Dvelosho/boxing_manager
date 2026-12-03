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

export type EventListingKind = "novatos" | "ranking" | "special" | "circuit";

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
};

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
 * Filtered list for a boxer: novatos + ranking + circuit specials that fit,
 * plus summer/year-end always listed (possibly locked).
 */
export function listEventsForBoxer(
  boxer: ListingBoxer,
  field: readonly ListingBoxer[],
): EventListing[] {
  const out: EventListing[] = [];
  const nov = championshipsConfig.novatos;
  const novDef = getSpecialEvent(nov.id);
  const novOk = novatosEligible(boxer);
  out.push({
    id: nov.id,
    kind: "novatos",
    label: novDef?.label ?? "Torneo de novatos",
    description:
      novDef?.description ??
      `Bracket de ${nov.bracketSize}. ${nov.daysUntilStart} días hasta el torneo; sin fatiga ni lesión hasta el final.`,
    eventType: novDef?.eventType ?? "friendly",
    rounds: novDef?.rounds ?? 3,
    eligible: novOk,
    locked: !novOk,
    lockReason: novOk
      ? null
      : `Solo novatos (popularidad ≤ ${nov.maxPopularity})`,
    specialEventId: nov.id,
    ...(novDef?.fixedPrize !== undefined ? { fixedPrize: novDef.fixedPrize } : {}),
    ...(novDef?.loserPrize !== undefined ? { loserPrize: novDef.loserPrize } : {}),
  });

  out.push({
    id: "ranking_peso",
    kind: "ranking",
    label: "Ranking de peso",
    description:
      "Inscripción con pelea semanal. El día siguiente a la pelea queda libre. Las peleas mejoran los skills usados.",
    eventType: "ranking",
    rounds: 5,
    eligible: true,
    locked: false,
    lockReason: null,
  });

  for (const special of championshipsConfig.specials) {
    const unlock = specialUnlock(special, boxer, field);
    out.push({
      id: special.id,
      kind: "special",
      label: special.label,
      description: special.description,
      eventType: special.eventType,
      rounds: special.rounds,
      eligible: !unlock.locked,
      locked: unlock.locked,
      lockReason: unlock.reason,
      specialEventId: special.id,
      topN: special.topN,
      fixedPrize: special.fixedPrize,
      loserPrize: special.loserPrize,
    });
  }

  for (const ev of listSpecialEvents()) {
    if (ev.id === nov.id) continue;
    if (championshipsConfig.specials.some((s) => s.id === ev.id)) continue;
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
