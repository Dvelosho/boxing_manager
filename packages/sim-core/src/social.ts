/**
 * Social hub: weight-class rooms, gym profiles and likes.
 *
 * Real players publish denormalized `gyms/{id}` docs; NPCs are visual fill
 * only (no NPC→player likes). Numbers live in data/social.json.
 *
 * Pure and deterministic (mulberry32) for NPC generation.
 */

import { z } from "zod";
import socialJson from "../data/social.json" with { type: "json" };
import { weightClassLabel, getWeightClass } from "./body.js";
import { PLAYABLE_WEIGHT_CLASS } from "./playableWeight.js";
import { createRng, fightSeed } from "./rng.js";

const PaletteSchema = z.object({
  id: z.string().min(1),
  primary: z.string().min(1),
  secondary: z.string().min(1),
});

const SocialConfigSchema = z
  .object({
    version: z.string(),
    likes: z.object({
      famePerLike: z.number().nonnegative(),
      dailyFameCap: z.number().int().nonnegative(),
    }),
    /**
     * Weight classes visible in Social. Empty → only PLAYABLE_WEIGHT_CLASS
     * (supports several when filled later).
     */
    openWeightClasses: z.array(z.string().min(1)),
    /** When true, pad the hub list with NPC gyms until npcSocialFillTarget. */
    npcSocialFill: z.boolean().default(true),
    /** Minimum hub profiles before NPC fill stops (real + NPC). */
    npcSocialFillTarget: z.number().int().positive().default(12),
    npcGyms: z.object({
      count: z.number().int().positive(),
      boxersPerGym: z.tuple([z.number().int().positive(), z.number().int().positive()]),
      fame: z.tuple([z.number().nonnegative(), z.number().nonnegative()]),
      names: z.array(z.string().min(1)).min(1),
      marks: z.array(z.string().min(1)).min(1),
      palettes: z.array(PaletteSchema).min(1),
      boxerFirst: z.array(z.string().min(1)).min(1),
      boxerLast: z.array(z.string().min(1)).min(1),
    }),
    npcDailyLikes: z.object({
      likesPerNpc: z.tuple([
        z.number().int().nonnegative(),
        z.number().int().nonnegative(),
      ]),
      chanceToLikePlayer: z.number().min(0).max(1),
    }),
  })
  .superRefine((cfg, ctx) => {
    const [lo, hi] = cfg.npcGyms.boxersPerGym;
    if (lo > hi) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "npcGyms.boxersPerGym: min > max",
      });
    }
    const [fameLo, fameHi] = cfg.npcGyms.fame;
    if (fameLo > fameHi) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "npcGyms.fame: min > max",
      });
    }
    const [likeLo, likeHi] = cfg.npcDailyLikes.likesPerNpc;
    if (likeLo > likeHi) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "npcDailyLikes.likesPerNpc: min > max",
      });
    }
    for (const id of cfg.openWeightClasses) {
      if (!getWeightClass(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `openWeightClasses: categoría desconocida ${id}`,
        });
      }
    }
  });

export type SocialConfig = z.infer<typeof SocialConfigSchema>;

export const socialConfig: SocialConfig = SocialConfigSchema.parse(socialJson);

function int(rng: { next(): number }, lo: number, hi: number): number {
  if (hi <= lo) return lo;
  return lo + Math.floor(rng.next() * (hi - lo + 1));
}

function pick<T>(rng: { next(): number }, list: readonly T[]): T {
  return list[Math.floor(rng.next() * list.length)]!;
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, n));
}

/* ------------------------------ weight classes ------------------------ */

/** Weight classes that Social exposes (multi-class ready). */
export function openSocialWeightClasses(): readonly string[] {
  if (socialConfig.openWeightClasses.length > 0) {
    return socialConfig.openWeightClasses;
  }
  return [PLAYABLE_WEIGHT_CLASS];
}

export type RosterWeightBoxer = {
  id: string;
  weightClass: string;
  isRival?: boolean;
};

/** True when the player has at least one own boxer in that class. */
export function canEnterSocialWeightClass(
  roster: readonly RosterWeightBoxer[],
  weightClass: string,
): boolean {
  if (!openSocialWeightClasses().includes(weightClass)) return false;
  return roster.some((b) => !b.isRival && b.weightClass === weightClass);
}

/** Open classes the player can enter right now. */
export function accessibleSocialWeightClasses(
  roster: readonly RosterWeightBoxer[],
): string[] {
  return openSocialWeightClasses().filter((id) =>
    canEnterSocialWeightClass(roster, id),
  );
}

export function socialWeightClassLabel(id: string): string {
  return weightClassLabel(id);
}

/** Deep link for events inside a weight category. */
export function socialEventsPath(weightClass: string): string {
  return `/social/categoria/${weightClass}/eventos`;
}

/** Prefer the first accessible class; fall back to the first open class. */
export function defaultSocialEventsPath(
  roster: readonly RosterWeightBoxer[],
): string {
  const open = openSocialWeightClasses();
  const accessible = accessibleSocialWeightClasses(roster);
  const id = accessible[0] ?? open[0] ?? PLAYABLE_WEIGHT_CLASS;
  return socialEventsPath(id);
}

/* --------------------------------- state ------------------------------ */

export type SocialState = {
  /**
   * Last game date the player liked each gym (`targetGymId → YYYY-MM-DD`).
   * Anti-abuse: at most one like per gym per day.
   */
  likesGivenByDate: Record<string, string>;
  /** Lifetime likes received by the player's gym. */
  likesReceived: number;
  /** Game date of the running daily fame-from-likes counter. */
  likeFameDate: string | null;
  /** Fame already granted from received likes on `likeFameDate`. */
  likeFameToday: number;
  /** Cumulative likes received by each NPC gym id. */
  npcLikesReceived: Record<string, number>;
  /** Last game date when deterministic NPC daily likes were applied. */
  npcLikesSyncedOn: string | null;
};

export type LegacySocialState = Partial<SocialState> | null | undefined;

export function emptySocialState(): SocialState {
  return {
    likesGivenByDate: {},
    likesReceived: 0,
    likeFameDate: null,
    likeFameToday: 0,
    npcLikesReceived: {},
    npcLikesSyncedOn: null,
  };
}

/** Idempotent migration for saves made before Social existed. */
export function normalizeSocialState(raw: LegacySocialState): SocialState {
  const base = emptySocialState();
  if (!raw || typeof raw !== "object") return base;
  const likesGivenByDate: Record<string, string> = {};
  for (const [id, date] of Object.entries(raw.likesGivenByDate ?? {})) {
    if (typeof id === "string" && typeof date === "string" && date.length >= 8) {
      likesGivenByDate[id] = date;
    }
  }
  const npcLikesReceived: Record<string, number> = {};
  for (const [id, n] of Object.entries(raw.npcLikesReceived ?? {})) {
    if (typeof id === "string" && typeof n === "number" && Number.isFinite(n)) {
      npcLikesReceived[id] = Math.max(0, Math.floor(n));
    }
  }
  return {
    likesGivenByDate,
    likesReceived: Math.max(0, Math.floor(raw.likesReceived ?? 0)),
    likeFameDate:
      typeof raw.likeFameDate === "string" ? raw.likeFameDate : null,
    likeFameToday: Math.max(0, Math.floor(raw.likeFameToday ?? 0)),
    npcLikesReceived,
    npcLikesSyncedOn:
      typeof raw.npcLikesSyncedOn === "string" ? raw.npcLikesSyncedOn : null,
  };
}

/* ------------------------------ NPC gyms ------------------------------ */

export type SocialGymLogo = {
  paletteId: string;
  mark: string;
  primary: string;
  secondary: string;
};

export type SocialGymBoxer = {
  id: string;
  name: string;
  nickname: string;
  weightClass: string;
  popularity: number;
  wins: number;
  losses: number;
  draws: number;
};

/**
 * Gym card for Social. `ownerPlayerId` is null for NPCs today; real multiplayer
 * can fill it with the remote player's uid without changing the shape.
 */
export type SocialGymProfile = {
  id: string;
  name: string;
  kind: "player" | "npc";
  /** Reserved for multiplayer; NPCs stay null. */
  ownerPlayerId: string | null;
  logo: SocialGymLogo | null;
  /** Optional flattened / uploaded logo URL (player gyms). */
  logoUrl: string | null;
  fame: number;
  likesReceived: number;
  boxers: SocialGymBoxer[];
};

export function socialNpcId(index: number): string {
  return `npc-social-${String(index).padStart(2, "0")}`;
}

/** True for visual-fill NPC gym ids (`npc-social-00`, …). */
export function isNpcSocialGymId(gymId: string): boolean {
  return /^npc-social-\d+$/.test(gymId);
}

function npcBoxerCount(rng: { next(): number }): number {
  const [lo, hi] = socialConfig.npcGyms.boxersPerGym;
  return int(rng, lo, hi);
}

/** Deterministic NPC gym roster for this save seed. */
export function listNpcGyms(seedKey: string): SocialGymProfile[] {
  const cfg = socialConfig.npcGyms;
  const open = openSocialWeightClasses();
  const out: SocialGymProfile[] = [];
  for (let i = 0; i < cfg.count; i++) {
    const rng = createRng(fightSeed("social-npc", seedKey, String(i)));
    const name = cfg.names[i % cfg.names.length]!;
    const mark = cfg.marks[i % cfg.marks.length]!;
    const palette = cfg.palettes[i % cfg.palettes.length]!;
    const fame = int(rng, cfg.fame[0], cfg.fame[1]);
    const boxers: SocialGymBoxer[] = [];
    const n = npcBoxerCount(rng);
    for (let b = 0; b < n; b++) {
      const weightClass = open[b % open.length]!;
      const first = pick(rng, cfg.boxerFirst);
      const last = pick(rng, cfg.boxerLast);
      boxers.push({
        id: `${socialNpcId(i)}-b${b}`,
        name: `${first} ${last}`,
        nickname: "",
        weightClass,
        popularity: int(rng, 0, Math.max(1, Math.floor(fame))),
        wins: int(rng, 0, 12),
        losses: int(rng, 0, 8),
        draws: int(rng, 0, 2),
      });
    }
    boxers.sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name));
    out.push({
      id: socialNpcId(i),
      name,
      kind: "npc",
      ownerPlayerId: null,
      logo: {
        paletteId: palette.id,
        mark,
        primary: palette.primary,
        secondary: palette.secondary,
      },
      logoUrl: null,
      fame,
      likesReceived: 0,
      boxers,
    });
  }
  return out;
}

export function getNpcGym(
  seedKey: string,
  gymId: string,
): SocialGymProfile | undefined {
  return listNpcGyms(seedKey).find((g) => g.id === gymId);
}

/** NPC profiles with live like counters from SocialState. */
export function npcGymProfiles(
  seedKey: string,
  social: SocialState,
): SocialGymProfile[] {
  return listNpcGyms(seedKey).map((g) => ({
    ...g,
    likesReceived: social.npcLikesReceived[g.id] ?? 0,
  }));
}

export type PlayerGymSocialInput = {
  id: string;
  name: string;
  logoUrl?: string | null;
  logo?: SocialGymLogo | null;
  fame: number;
  ownerPlayerId?: string | null;
  boxers: readonly SocialGymBoxer[];
};

export function playerSocialProfile(
  input: PlayerGymSocialInput,
  social: SocialState,
): SocialGymProfile {
  const boxers = [...input.boxers].sort(
    (a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name),
  );
  return {
    id: input.id,
    name: input.name,
    kind: "player",
    ownerPlayerId: input.ownerPlayerId ?? null,
    logo: input.logo ?? null,
    logoUrl: input.logoUrl ?? null,
    fame: input.fame,
    likesReceived: social.likesReceived,
    boxers: boxers.slice(0, 6),
  };
}

/* --------------------------------- likes ------------------------------ */

export type LikeBlock =
  | { kind: "self" }
  | { kind: "already" }
  | { kind: "unknown" };

export function likeBlockReason(block: LikeBlock): string {
  switch (block.kind) {
    case "self":
      return "No puedes darte like a tu propio gym";
    case "already":
      return "Ya diste like a este gym hoy";
    case "unknown":
      return "Gym no encontrado";
  }
}

export function canLikeGym(input: {
  social: SocialState;
  fromGymId: string;
  targetGymId: string;
  gameDate: string;
  knownGymIds: ReadonlySet<string>;
}): LikeBlock | null {
  if (input.fromGymId === input.targetGymId) return { kind: "self" };
  if (!input.knownGymIds.has(input.targetGymId)) return { kind: "unknown" };
  const last = input.social.likesGivenByDate[input.targetGymId];
  if (last === input.gameDate) return { kind: "already" };
  return null;
}

export type LikeGymResult =
  | {
      ok: true;
      social: SocialState;
      /** Fame granted to the target when the target is the player. */
      fameGranted: number;
      targetKind: "player" | "npc";
    }
  | { ok: false; reason: string };

/**
 * Player gives one like to another gym. Fame only applies when the target is
 * the player (NPC→player and future PvP); liking an NPC just raises their
 * counter. Cap: `likes.dailyFameCap` fame from likes per game day on the
 * receiver side.
 */
export function likeGym(input: {
  social: SocialState;
  fromGymId: string;
  targetGymId: string;
  /** Player gym id — used to detect self / player target. */
  playerGymId: string;
  gameDate: string;
  knownGymIds: ReadonlySet<string>;
}): LikeGymResult {
  const block = canLikeGym({
    social: input.social,
    fromGymId: input.fromGymId,
    targetGymId: input.targetGymId,
    gameDate: input.gameDate,
    knownGymIds: input.knownGymIds,
  });
  if (block) return { ok: false, reason: likeBlockReason(block) };

  const likesGivenByDate = {
    ...input.social.likesGivenByDate,
    [input.targetGymId]: input.gameDate,
  };

  if (input.targetGymId === input.playerGymId) {
    // Future PvP: another player likes this gym. Self-likes stay blocked above.
    const credited = creditLikeFame(
      { ...input.social, likesGivenByDate },
      input.gameDate,
    );
    return {
      ok: true,
      social: credited.social,
      fameGranted: credited.fameGranted,
      targetKind: "player",
    };
  }

  const prev = input.social.npcLikesReceived[input.targetGymId] ?? 0;
  return {
    ok: true,
    social: {
      ...input.social,
      likesGivenByDate,
      npcLikesReceived: {
        ...input.social.npcLikesReceived,
        [input.targetGymId]: prev + 1,
      },
    },
    fameGranted: 0,
    targetKind: "npc",
  };
}

function creditLikeFame(
  social: SocialState,
  gameDate: string,
): { social: SocialState; fameGranted: number } {
  const { famePerLike, dailyFameCap } = socialConfig.likes;
  const sameDay = social.likeFameDate === gameDate;
  const used = sameDay ? social.likeFameToday : 0;
  const room = Math.max(0, dailyFameCap - used);
  const fameGranted = clamp(famePerLike, 0, room);
  return {
    fameGranted,
    social: {
      ...social,
      likeFameDate: gameDate,
      likeFameToday: used + fameGranted,
      likesReceived: social.likesReceived + 1,
    },
  };
}

/**
 * Apply one received like to the player gym (from an NPC or, later, a peer).
 * Respects the daily fame cap.
 */
export function receivePlayerLike(
  social: SocialState,
  gameDate: string,
): { social: SocialState; fameGranted: number } {
  return creditLikeFame(social, gameDate);
}

export type NpcDailyLikeSync = {
  social: SocialState;
  /** Fame the player gym gained from NPC likes today. */
  playerFameGained: number;
  /** How many likes the player gym received from NPCs. */
  playerLikesGained: number;
};

/**
 * Once per game date: each NPC gives a seeded number of likes to other NPCs
 * (visual fill only). Never likes the player gym — fame from likes is
 * server-side for real gyms only. Idempotent via `npcLikesSyncedOn`.
 */
export function syncNpcDailyLikes(input: {
  social: SocialState;
  seedKey: string;
  gameDate: string;
  playerGymId: string;
}): NpcDailyLikeSync {
  if (input.social.npcLikesSyncedOn === input.gameDate) {
    return {
      social: input.social,
      playerFameGained: 0,
      playerLikesGained: 0,
    };
  }

  const npcs = listNpcGyms(input.seedKey);
  const npcIds = npcs.map((g) => g.id);
  const social = {
    ...input.social,
    npcLikesReceived: { ...input.social.npcLikesReceived },
  };
  const [likeLo, likeHi] = socialConfig.npcDailyLikes.likesPerNpc;

  for (const from of npcs) {
    const rng = createRng(
      fightSeed("social-like-day", input.seedKey, input.gameDate, from.id),
    );
    // Draw once so seeds stay stable even though we never like the player.
    void (rng.next() < socialConfig.npcDailyLikes.chanceToLikePlayer);
    const n = int(rng, likeLo, likeHi);
    const targets = new Set<string>();
    for (let i = 0; i < n; i++) {
      const others = npcIds.filter((id) => id !== from.id && !targets.has(id));
      if (others.length === 0) break;
      const target = pick(rng, others);
      targets.add(target);
      social.npcLikesReceived[target] =
        (social.npcLikesReceived[target] ?? 0) + 1;
    }
  }

  return {
    social: { ...social, npcLikesSyncedOn: input.gameDate },
    playerFameGained: 0,
    playerLikesGained: 0,
  };
}

/**
 * Hub list = real public gyms first, then NPC fill until `npcSocialFillTarget`
 * (when `npcSocialFill` is on). Excludes the viewer's own gym from "others".
 */
export function fillSocialHubProfiles(input: {
  realGyms: readonly SocialGymProfile[];
  npcGyms: readonly SocialGymProfile[];
  excludeGymId?: string | null;
  fill?: boolean;
  target?: number;
}): SocialGymProfile[] {
  const fill = input.fill ?? socialConfig.npcSocialFill;
  const target = input.target ?? socialConfig.npcSocialFillTarget;
  const exclude = input.excludeGymId ?? null;
  const real = input.realGyms.filter(
    (g) => g.kind === "player" && g.id !== exclude,
  );
  if (!fill) return [...real];
  const need = Math.max(0, target - real.length);
  if (need <= 0) return [...real];
  return [...real, ...input.npcGyms.slice(0, need)];
}

/** Known gym ids for like validation (player + NPCs). */
export function socialKnownGymIds(
  seedKey: string,
  playerGymId: string,
): Set<string> {
  return new Set([playerGymId, ...listNpcGyms(seedKey).map((g) => g.id)]);
}

export function featuredBoxers(
  boxers: readonly SocialGymBoxer[],
  limit = 3,
): SocialGymBoxer[] {
  return [...boxers]
    .sort((a, b) => b.popularity - a.popularity || a.name.localeCompare(b.name))
    .slice(0, limit);
}

/**
 * Server-side fame credit for a real gym receiving a like.
 * Uses the same famePerLike / dailyFameCap as local SocialState.
 */
export function creditPublicGymLikeFame(input: {
  dayKey: string;
  fame: number;
  likesTotal: number;
  likeFameDate?: string | null;
  likeFameToday?: number;
}): {
  fame: number;
  likesTotal: number;
  likeFameDate: string;
  likeFameToday: number;
  fameGranted: number;
} {
  const { famePerLike, dailyFameCap } = socialConfig.likes;
  const sameDay = input.likeFameDate === input.dayKey;
  const used = sameDay ? (input.likeFameToday ?? 0) : 0;
  const room = Math.max(0, dailyFameCap - used);
  const fameGranted = Math.min(famePerLike, room);
  return {
    fame: input.fame + fameGranted,
    likesTotal: input.likesTotal + 1,
    likeFameDate: input.dayKey,
    likeFameToday: used + fameGranted,
    fameGranted,
  };
}

/** Normalize a gym name for duplicate / search keys. */
export function normalizeGymName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}
