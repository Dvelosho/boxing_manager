/**
 * Configurable tournament events with registration: single elimination,
 * round robin (points) and single fight. Pure and deterministic — fight
 * outcomes still use the bout engine (ENGINE_VERSION); this module only
 * schedules, fills NPC slots and tracks brackets. Numbers live in
 * data/events.json.
 *
 * Daily velada (`daily: true`): repeats every game day; inscription by Valor
 * band; closes at registrationCloseTime; fights at eventStartTime. Cooldown:
 * the 3-day fight rest applies to *entering* the daily event; matches inside
 * the same daily bracket are exempt (`intraEventCooldownExempt`) so quarters /
 * semis / final can share the same calendar day. Fatigue and weigh-in are off
 * when configured (`fatigueApplies: false`, `skipWeighIn: true`). Ranking
 * fights and the other tournaments keep the weigh-in.
 *
 * ENGINE_VERSION: no bump. Bracket / desertion / NPC fill do not change
 * how the fight engine resolves a bout from the same seed + inputs.
 */

import { z } from "zod";
import eventsJson from "../data/events.json" with { type: "json" };
import { FIGHT_COOLDOWN_DAYS, fightSpacingConflict } from "./fightCooldown.js";
import { createRng, fightSeed } from "./rng.js";
import {
  DAILY_EVENT_REGISTRATION_CLOSE_TIME,
  DAILY_EVENT_START_TIME,
  timeReached,
} from "./serverTime.js";
import { addDays } from "./training.js";
import { valorBandMin } from "./career.js";

const DesertionPenaltySchema = z.object({
  /** Cash forfeited on desertion (on top of losing the entry fee refund). */
  fee: z.number().int().nonnegative(),
  /** Popularity / fame lost on desertion. */
  fame: z.number().nonnegative(),
});

const EventPrizesSchema = z.object({
  first: z.number().int().nonnegative(),
  second: z.number().int().nonnegative().optional(),
  third: z.number().int().nonnegative().optional(),
  participation: z.number().int().nonnegative().optional(),
});

const RoundPrizeSchema = z.object({
  cash: z.number().int().nonnegative(),
  fame: z.number().nonnegative(),
});

export const EventFormatSchema = z.enum([
  "single_elimination",
  "round_robin",
  "single_fight",
]);

export const EventConfigSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  description: z.string().min(1),
  format: EventFormatSchema,
  maxEntrants: z.number().int().positive(),
  rounds: z.number().int().positive(),
  /** Day offsets from registration close when fights are scheduled. */
  fightDays: z.array(z.number().int().nonnegative()).min(1),
  fatigueApplies: z.boolean(),
  desertionPenalty: DesertionPenaltySchema,
  entryFee: z.number().int().nonnegative(),
  /** Days registration stays open after the instance opens. */
  registrationDeadline: z.number().int().positive(),
  eventType: z.enum(["friendly", "ranking"]),
  weightClass: z.string().optional(),
  minPopularity: z.number().nonnegative().optional(),
  maxPopularity: z.number().nonnegative().optional(),
  /** Economy rival level id used to prefer similar NPCs. */
  npcLevel: z.string().optional(),
  prizes: EventPrizesSchema,
  topN: z.number().int().positive().optional(),
  alwaysListed: z.boolean().optional(),
  lockedUntilTopN: z.boolean().optional(),
  /** Skip weigh-in / weight limit on fight cards. */
  skipWeighIn: z.boolean().optional(),
  /** `valor` = free entry gated by Valor band; default money fee. */
  entryMode: z.enum(["fee", "valor"]).optional(),
  /** Repeats every game calendar day. */
  daily: z.boolean().optional(),
  /** HH:MM server time when inscription closes (daily). */
  registrationCloseTime: z.string().optional(),
  /** HH:MM server time when fights begin (daily). */
  eventStartTime: z.string().optional(),
  /** Valor band width for grouping brackets (daily). */
  valorBandWidth: z.number().positive().optional(),
  /**
   * When true, fights inside this event do not require the 3-day rest vs
   * other matches of the same tournament (same-day multi-round brackets).
   */
  intraEventCooldownExempt: z.boolean().optional(),
  /** Cash + fame prizes scaled by single-elim round index reached. */
  prizeByRound: z.record(z.string(), RoundPrizeSchema).optional(),
});

const EventsFileSchema = z.object({
  version: z.string(),
  registrationCloseHint: z.string(),
  events: z.array(EventConfigSchema).min(1),
});

export type EventFormat = z.infer<typeof EventFormatSchema>;
export type EventConfig = z.infer<typeof EventConfigSchema>;
export type DesertionPenalty = z.infer<typeof DesertionPenaltySchema>;
export type EventPrizes = z.infer<typeof EventPrizesSchema>;
export type RoundPrize = z.infer<typeof RoundPrizeSchema>;
export type EventsFile = z.infer<typeof EventsFileSchema>;

export const eventsFile: EventsFile = EventsFileSchema.parse(eventsJson);
export const eventsConfig: readonly EventConfig[] = eventsFile.events;
export const registrationCloseHint = eventsFile.registrationCloseHint;

export const DAILY_EVENT_CONFIG_ID = "evento_diario";

export function listEventConfigs(): readonly EventConfig[] {
  return eventsConfig;
}

export function getEventConfig(id: string): EventConfig | undefined {
  return eventsConfig.find((e) => e.id === id);
}

export function getDailyEventConfig(): EventConfig | undefined {
  return (
    eventsConfig.find((e) => e.daily) ?? getEventConfig(DAILY_EVENT_CONFIG_ID)
  );
}

export function isDailyEventConfig(
  config: Pick<EventConfig, "daily" | "id"> | null | undefined,
): boolean {
  if (!config) return false;
  return Boolean(config.daily) || config.id === DAILY_EVENT_CONFIG_ID;
}

/** Spanish label for a format (UI). */
export function formatLabel(format: EventFormat): string {
  if (format === "single_elimination") return "Eliminación directa";
  if (format === "round_robin") return "Todos contra todos";
  return "Pelea única";
}

export function formatExplain(format: EventFormat): string {
  if (format === "single_elimination") {
    return "Bracket por rondas: quien pierde queda fuera.";
  }
  if (format === "round_robin") {
    return "Liga a puntos: todos pelean entre sí.";
  }
  return "Emparejamiento contra un rival, sin bracket.";
}

/* ------------------------------ eligibility --------------------------- */

export function eventConfigBlock(
  config: EventConfig,
  popularity: number,
): string | null {
  if (config.minPopularity !== undefined && popularity < config.minPopularity) {
    return `Requiere popularidad ${config.minPopularity}`;
  }
  if (config.maxPopularity !== undefined && popularity > config.maxPopularity) {
    return `Solo para boxeadores con popularidad hasta ${config.maxPopularity}`;
  }
  return null;
}

/* ------------------------------ instance state ------------------------ */

export type TournamentEntrant = {
  boxerId: string;
  isNpc: boolean;
  enrolledOn: string;
  /** Player paid this when registering (for refund / desertion accounting). */
  feePaid: number;
  status: "registered" | "active" | "eliminated" | "deserted" | "winner";
};

export type TournamentMatch = {
  id: string;
  /** 0-based round / matchday index. */
  roundIndex: number;
  slot: number;
  date: string;
  boxerAId: string | null;
  boxerBId: string | null;
  winnerId?: string | null;
  /** Linked ManagerEvent id once the fight card exists. */
  managerEventId?: string | null;
  status: "pending" | "scheduled" | "done" | "bye";
};

export type TournamentInstance = {
  id: string;
  configId: string;
  status: "open" | "closed" | "in_progress" | "done";
  openedOn: string;
  registrationDeadline: string;
  entrants: TournamentEntrant[];
  matches: TournamentMatch[];
  /** Round-robin points by boxer id. */
  points?: Record<string, number>;
  /** Daily event: game date this instance belongs to. */
  dayKey?: string;
  /** Daily event: Valor band floor for this bracket. */
  valorBandMin?: number;
  /** Daily event: Valor band exclusive ceiling. */
  valorBandMax?: number;
};

export type TournamentNpcCandidate = {
  id: string;
  /** Rough strength used to pick similar level (popularity or rating). */
  levelScore: number;
  /** Optional economy level id (novato / amateur / …). */
  levelId?: string;
};

/** Migrate older saves that lack tournaments (no-op when already an array). */
export function migrateTournaments(
  raw: unknown,
): TournamentInstance[] {
  if (!Array.isArray(raw)) return [];
  const out: TournamentInstance[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const t = item as Partial<TournamentInstance>;
    if (typeof t.id !== "string" || typeof t.configId !== "string") continue;
    if (!Array.isArray(t.entrants) || !Array.isArray(t.matches)) continue;
    out.push({
      id: t.id,
      configId: t.configId,
      status: t.status ?? "open",
      openedOn: t.openedOn ?? "1970-01-01",
      registrationDeadline: t.registrationDeadline ?? t.openedOn ?? "1970-01-01",
      entrants: t.entrants as TournamentEntrant[],
      matches: t.matches as TournamentMatch[],
      ...(t.points ? { points: t.points } : {}),
      ...(typeof t.dayKey === "string" ? { dayKey: t.dayKey } : {}),
      ...(typeof t.valorBandMin === "number"
        ? { valorBandMin: t.valorBandMin }
        : {}),
      ...(typeof t.valorBandMax === "number"
        ? { valorBandMax: t.valorBandMax }
        : {}),
    });
  }
  return out;
}

export function openInstanceForConfig(
  tournaments: readonly TournamentInstance[],
  configId: string,
): TournamentInstance | undefined {
  return tournaments.find(
    (t) => t.configId === configId && t.status === "open",
  );
}

/**
 * Open daily bracket for a game day + Valor band, if any.
 */
export function openDailyBandInstance(
  tournaments: readonly TournamentInstance[],
  configId: string,
  dayKey: string,
  bandMin: number,
): TournamentInstance | undefined {
  return tournaments.find(
    (t) =>
      t.configId === configId &&
      t.status === "open" &&
      t.dayKey === dayKey &&
      t.valorBandMin === bandMin,
  );
}

export function createTournamentInstance(
  config: EventConfig,
  openedOn: string,
  id: string,
  opts?: {
    dayKey?: string;
    valorBandMin?: number;
    valorBandMax?: number;
  },
): TournamentInstance {
  const deadlineDays = isDailyEventConfig(config)
    ? 0
    : config.registrationDeadline;
  return {
    id,
    configId: config.id,
    status: "open",
    openedOn,
    // Daily: closes same calendar day at registrationCloseTime.
    registrationDeadline: addDays(openedOn, deadlineDays),
    entrants: [],
    matches: [],
    ...(opts?.dayKey ? { dayKey: opts.dayKey } : {}),
    ...(opts?.valorBandMin !== undefined
      ? { valorBandMin: opts.valorBandMin }
      : {}),
    ...(opts?.valorBandMax !== undefined
      ? { valorBandMax: opts.valorBandMax }
      : {}),
  };
}

/** Create (or reuse) the open daily bracket for this Valor. */
export function ensureDailyBandInstance(
  tournaments: readonly TournamentInstance[],
  config: EventConfig,
  gameDate: string,
  valor: number,
  newId: string,
): { tournaments: TournamentInstance[]; instance: TournamentInstance } {
  const width = config.valorBandWidth ?? 10;
  const bandMin = valorBandMin(valor, width);
  const bandMax = bandMin + width;
  const existing = openDailyBandInstance(
    tournaments,
    config.id,
    gameDate,
    bandMin,
  );
  if (existing) return { tournaments: [...tournaments], instance: existing };
  const instance = createTournamentInstance(config, gameDate, newId, {
    dayKey: gameDate,
    valorBandMin: bandMin,
    valorBandMax: bandMax,
  });
  return { tournaments: [instance, ...tournaments], instance };
}

/* ------------------------------ registration ------------------------- */

export type RegisterResult =
  | { ok: true; tournament: TournamentInstance; closed: boolean }
  | { ok: false; reason: string };

export function canRegisterBoxer(
  tournament: TournamentInstance,
  config: EventConfig,
  boxerId: string,
  gameDate: string,
): string | null {
  if (tournament.status !== "open") return "La inscripción ya cerró";
  if (gameDate > tournament.registrationDeadline) {
    return "Pasó la fecha límite de inscripción";
  }
  if (tournament.entrants.length >= config.maxEntrants) {
    return "El cupo está completo";
  }
  if (tournament.entrants.some((e) => e.boxerId === boxerId && e.status !== "deserted")) {
    return "Ese boxeador ya está inscrito";
  }
  return null;
}

export function registerEntrant(
  tournament: TournamentInstance,
  config: EventConfig,
  input: {
    boxerId: string;
    gameDate: string;
    isNpc?: boolean;
    feePaid?: number;
  },
): RegisterResult {
  const block = canRegisterBoxer(
    tournament,
    config,
    input.boxerId,
    input.gameDate,
  );
  if (block) return { ok: false, reason: block };

  const entrant: TournamentEntrant = {
    boxerId: input.boxerId,
    isNpc: Boolean(input.isNpc),
    enrolledOn: input.gameDate,
    feePaid: input.feePaid ?? config.entryFee,
    status: "registered",
  };
  const next: TournamentInstance = {
    ...tournament,
    entrants: [...tournament.entrants, entrant],
  };
  const full = next.entrants.filter((e) => e.status === "registered").length >= config.maxEntrants;
  if (full || input.gameDate >= tournament.registrationDeadline) {
    return { ok: true, tournament: next, closed: true };
  }
  return { ok: true, tournament: next, closed: false };
}

export type DesertResult =
  | {
      ok: true;
      tournament: TournamentInstance;
      feeForfeited: number;
      extraFee: number;
      fameLost: number;
    }
  | { ok: false; reason: string };

/**
 * Player deserts before or after close (while still registered/active).
 * Entry fee is not refunded; desertionPenalty.fee is charged extra and fame
 * is lost per config.
 */
export function desertEntrant(
  tournament: TournamentInstance,
  config: EventConfig,
  boxerId: string,
): DesertResult {
  if (tournament.status === "done") {
    return { ok: false, reason: "El evento ya terminó" };
  }
  const idx = tournament.entrants.findIndex(
    (e) =>
      e.boxerId === boxerId &&
      (e.status === "registered" || e.status === "active"),
  );
  if (idx < 0) return { ok: false, reason: "No está inscrito en este evento" };
  const entrant = tournament.entrants[idx]!;
  if (entrant.isNpc) return { ok: false, reason: "No se puede desertar un NPC" };

  const entrants = tournament.entrants.map((e, i) =>
    i === idx ? { ...e, status: "deserted" as const } : e,
  );
  // Forfeit scheduled matches involving this boxer (opponent advances / bye).
  const matches = tournament.matches.map((m) => {
    if (m.status === "done" || m.status === "bye") return m;
    if (m.boxerAId !== boxerId && m.boxerBId !== boxerId) return m;
    const other =
      m.boxerAId === boxerId ? m.boxerBId : m.boxerAId;
    return {
      ...m,
      status: other ? ("done" as const) : ("bye" as const),
      winnerId: other,
      boxerAId: m.boxerAId,
      boxerBId: m.boxerBId,
    };
  });

  return {
    ok: true,
    tournament: { ...tournament, entrants, matches },
    feeForfeited: entrant.feePaid,
    extraFee: config.desertionPenalty.fee,
    fameLost: config.desertionPenalty.fame,
  };
}

/* ------------------------------ fight day schedule -------------------- */

/**
 * Resolve absolute fight dates from config.fightDays offsets after close.
 * Pads with FIGHT_COOLDOWN_DAYS spacing when the array is shorter than needed.
 * When `sameDay` is true (daily brackets), every round shares `closedOn` and
 * cooldown padding between rounds is skipped.
 */
export function resolveFightDates(
  closedOn: string,
  fightDays: readonly number[],
  needed: number,
  opts?: { sameDay?: boolean },
): string[] {
  if (opts?.sameDay) {
    return Array.from({ length: needed }, () => closedOn);
  }
  const dates: string[] = [];
  for (let i = 0; i < needed; i++) {
    const offset =
      i < fightDays.length
        ? fightDays[i]!
        : (fightDays[fightDays.length - 1] ?? 0) +
          FIGHT_COOLDOWN_DAYS * (i - fightDays.length + 1);
    let date = addDays(closedOn, offset);
    // Enforce cooldown vs previous scheduled day of this event.
    if (dates.length > 0) {
      const prev = dates[dates.length - 1]!;
      const conflict = fightSpacingConflict(date, [prev]);
      if (conflict) date = addDays(prev, FIGHT_COOLDOWN_DAYS);
    }
    dates.push(date);
  }
  return dates;
}

/* ------------------------------ NPC fill ------------------------------ */

/**
 * Pick NPC ids of similar level to fill empty slots. Deterministic from seed.
 * Prefers candidates whose levelId matches config.npcLevel, then closest
 * levelScore to the mean of player entrants (or 0).
 */
export function pickNpcFillIds(
  needed: number,
  players: readonly { id: string; levelScore: number }[],
  pool: readonly TournamentNpcCandidate[],
  config: EventConfig,
  seedParts: readonly string[],
): string[] {
  if (needed <= 0) return [];
  const taken = new Set(players.map((p) => p.id));
  const target =
    players.length > 0
      ? players.reduce((s, p) => s + p.levelScore, 0) / players.length
      : 0;
  let candidates = pool.filter((c) => !taken.has(c.id));
  if (config.npcLevel) {
    const matched = candidates.filter((c) => c.levelId === config.npcLevel);
    if (matched.length >= needed) candidates = matched;
  }
  const rng = createRng(fightSeed("npc-fill", config.id, ...seedParts));
  const ranked = [...candidates].sort((a, b) => {
    const da = Math.abs(a.levelScore - target);
    const db = Math.abs(b.levelScore - target);
    if (da !== db) return da - db;
    return a.id.localeCompare(b.id);
  });
  const picked: string[] = [];
  // Soft shuffle among near ties using rng for variety while staying deterministic.
  const near = ranked.slice(0, Math.max(needed * 3, needed));
  while (picked.length < needed && near.length > 0) {
    const i = Math.min(near.length - 1, Math.floor(rng.next() * near.length));
    const [c] = near.splice(i, 1);
    if (!c) break;
    picked.push(c.id);
    taken.add(c.id);
  }
  // Fallback: any remaining pool order.
  for (const c of ranked) {
    if (picked.length >= needed) break;
    if (taken.has(c.id)) continue;
    picked.push(c.id);
    taken.add(c.id);
  }
  return picked.slice(0, needed);
}

/* ------------------------------ bracket builders ---------------------- */

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

function matchId(tournamentId: string, round: number, slot: number): string {
  return `${tournamentId}-r${round}-s${slot}`;
}

/** Shuffle a copy deterministically. */
function shuffle<T>(list: readonly T[], seed: number): T[] {
  const rng = createRng(seed);
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng.next() * (i + 1));
    const tmp = out[i]!;
    out[i] = out[j]!;
    out[j] = tmp;
  }
  return out;
}

export function generateSingleElimination(
  tournamentId: string,
  boxerIds: readonly string[],
  dates: readonly string[],
  seed: number,
): TournamentMatch[] {
  const size = nextPow2(Math.max(2, boxerIds.length));
  const seeded = shuffle(boxerIds, seed);
  while (seeded.length < size) seeded.push(`bye:${seeded.length}`);
  const rounds = Math.log2(size);
  const matches: TournamentMatch[] = [];
  // Round 0
  for (let slot = 0; slot < size / 2; slot++) {
    const a = seeded[slot * 2]!;
    const b = seeded[slot * 2 + 1]!;
    const aBye = a.startsWith("bye:");
    const bBye = b.startsWith("bye:");
    const date = dates[0] ?? dates[dates.length - 1]!;
    if (aBye && bBye) {
      matches.push({
        id: matchId(tournamentId, 0, slot),
        roundIndex: 0,
        slot,
        date,
        boxerAId: null,
        boxerBId: null,
        status: "bye",
        winnerId: null,
      });
      continue;
    }
    if (aBye || bBye) {
      const winner = aBye ? b : a;
      matches.push({
        id: matchId(tournamentId, 0, slot),
        roundIndex: 0,
        slot,
        date,
        boxerAId: aBye ? null : a,
        boxerBId: bBye ? null : b,
        status: "bye",
        winnerId: winner,
      });
      continue;
    }
    matches.push({
      id: matchId(tournamentId, 0, slot),
      roundIndex: 0,
      slot,
      date,
      boxerAId: a,
      boxerBId: b,
      status: "scheduled",
    });
  }
  // Placeholder later rounds (winners filled as matches complete).
  for (let r = 1; r < rounds; r++) {
    const slots = size / 2 ** (r + 1);
    const date = dates[Math.min(r, dates.length - 1)]!;
    for (let slot = 0; slot < slots; slot++) {
      matches.push({
        id: matchId(tournamentId, r, slot),
        roundIndex: r,
        slot,
        date,
        boxerAId: null,
        boxerBId: null,
        status: "pending",
      });
    }
  }
  return matches;
}

/**
 * Circle method round-robin. Returns one match per pairing; roundIndex is
 * the matchday (0..n-2).
 */
export function generateRoundRobin(
  tournamentId: string,
  boxerIds: readonly string[],
  dates: readonly string[],
  seed: number,
): { matches: TournamentMatch[]; points: Record<string, number> } {
  const ordered = shuffle(boxerIds, seed);
  const n = ordered.length;
  if (n < 2) {
    return { matches: [], points: Object.fromEntries(ordered.map((id) => [id, 0])) };
  }
  // Circle method needs even count; bye placeholder if odd.
  const rotation = [...ordered];
  if (rotation.length % 2 === 1) rotation.push(`bye:${rotation.length}`);
  const total = rotation.length;
  const rounds = total - 1;
  const half = total / 2;
  const matches: TournamentMatch[] = [];
  const pts: Record<string, number> = {};
  for (const id of ordered) pts[id] = 0;

  const arr = [...rotation];
  for (let r = 0; r < rounds; r++) {
    const date = dates[Math.min(r, dates.length - 1)]!;
    let slot = 0;
    for (let i = 0; i < half; i++) {
      const a = arr[i]!;
      const b = arr[total - 1 - i]!;
      const aBye = a.startsWith("bye:");
      const bBye = b.startsWith("bye:");
      if (aBye || bBye) {
        matches.push({
          id: matchId(tournamentId, r, slot),
          roundIndex: r,
          slot,
          date,
          boxerAId: aBye ? null : a,
          boxerBId: bBye ? null : b,
          status: "bye",
          winnerId: aBye ? (bBye ? null : b) : a,
        });
      } else {
        matches.push({
          id: matchId(tournamentId, r, slot),
          roundIndex: r,
          slot,
          date,
          boxerAId: a,
          boxerBId: b,
          status: "scheduled",
        });
      }
      slot += 1;
    }
    // Rotate all but first.
    const fixed = arr[0]!;
    const rest = arr.slice(1);
    rest.unshift(rest.pop()!);
    arr.splice(0, arr.length, fixed, ...rest);
  }
  return { matches, points: pts };
}

export function generateSingleFight(
  tournamentId: string,
  boxerIds: readonly string[],
  dates: readonly string[],
  seed: number,
): TournamentMatch[] {
  const seeded = shuffle(boxerIds, seed);
  const a = seeded[0] ?? null;
  const b = seeded[1] ?? null;
  const date = dates[0]!;
  if (!a || !b) {
    return [
      {
        id: matchId(tournamentId, 0, 0),
        roundIndex: 0,
        slot: 0,
        date,
        boxerAId: a,
        boxerBId: b,
        status: "bye",
        winnerId: a ?? b,
      },
    ];
  }
  return [
    {
      id: matchId(tournamentId, 0, 0),
      roundIndex: 0,
      slot: 0,
      date,
      boxerAId: a,
      boxerBId: b,
      status: "scheduled",
    },
  ];
}

export type CloseRegistrationInput = {
  tournament: TournamentInstance;
  config: EventConfig;
  closedOn: string;
  /** Player entrants still registered (non-NPC). */
  playerScores: readonly { id: string; levelScore: number }[];
  npcPool: readonly TournamentNpcCandidate[];
  seedKey: string;
};

export type CloseRegistrationResult = {
  tournament: TournamentInstance;
  /** NPC boxer ids added to fill the bracket. */
  npcIds: string[];
};

/**
 * Close inscription: fill empty slots with similar-level NPCs, then generate
 * matches for the config format on fixed calendar dates.
 */
export function closeRegistration(
  input: CloseRegistrationInput,
): CloseRegistrationResult {
  const { tournament, config, closedOn } = input;
  if (tournament.status !== "open") {
    return { tournament, npcIds: [] };
  }

  const active = tournament.entrants.filter((e) => e.status === "registered");
  const need = Math.max(0, config.maxEntrants - active.length);
  // single_fight needs exactly 2; fill up to maxEntrants otherwise.
  const fillTarget =
    config.format === "single_fight"
      ? Math.max(0, 2 - active.length)
      : need;

  const npcIds = pickNpcFillIds(
    fillTarget,
    input.playerScores,
    input.npcPool,
    config,
    [input.seedKey, closedOn, tournament.id],
  );

  const npcEntrants: TournamentEntrant[] = npcIds.map((id) => ({
    boxerId: id,
    isNpc: true,
    enrolledOn: closedOn,
    feePaid: 0,
    status: "registered" as const,
  }));

  const entrants = [
    ...tournament.entrants.map((e) =>
      e.status === "registered" ? { ...e, status: "active" as const } : e,
    ),
    ...npcEntrants.map((e) => ({ ...e, status: "active" as const })),
  ];

  const boxerIds = entrants
    .filter((e) => e.status === "active")
    .map((e) => e.boxerId);

  const roundsNeeded =
    config.format === "single_elimination"
      ? Math.max(1, Math.log2(nextPow2(Math.max(2, boxerIds.length))))
      : config.format === "round_robin"
        ? Math.max(1, (boxerIds.length % 2 === 0 ? boxerIds.length : boxerIds.length + 1) - 1)
        : 1;

  const sameDay =
    isDailyEventConfig(config) || Boolean(config.intraEventCooldownExempt);
  const dates = resolveFightDates(
    closedOn,
    config.fightDays,
    roundsNeeded,
    sameDay ? { sameDay: true } : undefined,
  );
  const seed = fightSeed("bracket", tournament.id, config.id, closedOn, input.seedKey);

  let matches: TournamentMatch[] = [];
  let points: Record<string, number> | undefined;
  if (config.format === "single_elimination") {
    matches = generateSingleElimination(tournament.id, boxerIds, dates, seed);
  } else if (config.format === "round_robin") {
    const rr = generateRoundRobin(tournament.id, boxerIds, dates, seed);
    matches = rr.matches;
    points = rr.points;
  } else {
    matches = generateSingleFight(tournament.id, boxerIds, dates, seed);
  }

  const closed: TournamentInstance = {
    ...tournament,
    status: "in_progress",
    entrants,
    matches,
    ...(points ? { points } : {}),
  };
  return { tournament: closed, npcIds };
}

/**
 * True when inscription should auto-close.
 * Daily: closes when cupo is full, when the game day is past the instance day,
 * or when gameDate == day and gameTime reached registrationCloseTime.
 */
export function shouldCloseRegistration(
  tournament: TournamentInstance,
  config: EventConfig,
  gameDate: string,
  gameTime?: string,
): boolean {
  if (tournament.status !== "open") return false;
  const registered = tournament.entrants.filter(
    (e) => e.status === "registered",
  ).length;
  if (registered >= config.maxEntrants) return true;

  if (isDailyEventConfig(config)) {
    const day = tournament.dayKey ?? tournament.openedOn;
    if (gameDate > day) return true;
    if (gameDate < day) return false;
    const closeHm =
      config.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME;
    if (gameTime && timeReached(gameTime, closeHm)) return true;
    // Day advance without an explicit clock still closes at end-of-day boundary.
    return false;
  }

  return gameDate >= tournament.registrationDeadline;
}

/** Prize (cash + fame) for reaching a single-elim round index (0 = QF…). */
export function prizeForRound(
  config: EventConfig,
  roundIndex: number,
): RoundPrize {
  const table = config.prizeByRound;
  if (!table) {
    if (roundIndex === 0) {
      return { cash: config.prizes.participation ?? 0, fame: 0 };
    }
    return { cash: 0, fame: 0 };
  }
  const hit = table[String(roundIndex)];
  if (hit) return hit;
  // Fall back to highest defined round ≤ requested.
  const keys = Object.keys(table)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n <= roundIndex)
    .sort((a, b) => b - a);
  if (keys.length > 0) return table[String(keys[0]!)]!;
  return { cash: 0, fame: 0 };
}

/**
 * Highest round index a boxer played (won or lost). Champions get the final
 * round index; first-round losers get 0.
 */
export function furthestRoundReached(
  tournament: TournamentInstance,
  boxerId: string,
): number {
  let best = -1;
  for (const m of tournament.matches) {
    if (m.boxerAId !== boxerId && m.boxerBId !== boxerId) continue;
    if (m.status !== "done" && m.status !== "bye") continue;
    best = Math.max(best, m.roundIndex);
  }
  return best;
}

/**
 * Auto-resolve NPC-only (and bye) scheduled matches deterministically by
 * higher levelScore. Propagates winners into later rounds. Call after close
 * and after each player match so the bracket does not stall.
 */
export function autoResolveNpcMatches(
  tournament: TournamentInstance,
  config: EventConfig,
  scores: ReadonlyMap<string, number>,
  seedKey: string,
): TournamentInstance {
  let current = tournament;
  let guard = 0;
  while (guard++ < 64) {
    const npcMatch = current.matches.find((m) => {
      if (m.status !== "scheduled" || !m.boxerAId || !m.boxerBId) return false;
      const aNpc = current.entrants.find((e) => e.boxerId === m.boxerAId)?.isNpc;
      const bNpc = current.entrants.find((e) => e.boxerId === m.boxerBId)?.isNpc;
      return Boolean(aNpc && bNpc);
    });
    if (!npcMatch || !npcMatch.boxerAId || !npcMatch.boxerBId) break;
    const a = npcMatch.boxerAId;
    const b = npcMatch.boxerBId;
    const sa = scores.get(a) ?? 0;
    const sb = scores.get(b) ?? 0;
    let winnerId = sa >= sb ? a : b;
    if (sa === sb) {
      const rng = createRng(
        fightSeed("npc-bout", current.id, npcMatch.id, seedKey),
      );
      winnerId = rng.next() < 0.5 ? a : b;
    }
    current = applyMatchResult(current, config, npcMatch.id, { winnerId });
  }
  return current;
}

/** Fight wall-clock for a config (daily uses eventStartTime). */
export function eventFightTime(config: EventConfig): string {
  if (config.eventStartTime) return config.eventStartTime;
  if (isDailyEventConfig(config)) return DAILY_EVENT_START_TIME;
  return "21:00";
}

/**
 * After a match result, advance single-elim winners into the next round.
 * Round-robin: add points (3 win / 1 draw / 0 loss).
 */
export function applyMatchResult(
  tournament: TournamentInstance,
  config: EventConfig,
  matchId: string,
  result: { winnerId: string | null; draw?: boolean },
): TournamentInstance {
  const matches = tournament.matches.map((m) => {
    if (m.id !== matchId) return m;
    return {
      ...m,
      status: "done" as const,
      winnerId: result.draw ? null : result.winnerId,
    };
  });
  let points = tournament.points ? { ...tournament.points } : undefined;
  const match = tournament.matches.find((m) => m.id === matchId);
  if (!match) return tournament;

  if (config.format === "round_robin" && points) {
    const a = match.boxerAId;
    const b = match.boxerBId;
    if (result.draw) {
      if (a) points[a] = (points[a] ?? 0) + 1;
      if (b) points[b] = (points[b] ?? 0) + 1;
    } else if (result.winnerId) {
      points[result.winnerId] = (points[result.winnerId] ?? 0) + 3;
    }
  }

  if (config.format === "single_elimination" && result.winnerId) {
    const nextRound = match.roundIndex + 1;
    const nextSlot = Math.floor(match.slot / 2);
    const side = match.slot % 2; // 0 → A, 1 → B
    for (let i = 0; i < matches.length; i++) {
      const m = matches[i]!;
      if (m.roundIndex !== nextRound || m.slot !== nextSlot) continue;
      const patch =
        side === 0
          ? { boxerAId: result.winnerId }
          : { boxerBId: result.winnerId };
      const boxerAId = patch.boxerAId !== undefined ? patch.boxerAId : m.boxerAId;
      const boxerBId = patch.boxerBId !== undefined ? patch.boxerBId : m.boxerBId;
      const both = Boolean(boxerAId && boxerBId);
      matches[i] = {
        ...m,
        boxerAId,
        boxerBId,
        status: both ? "scheduled" : m.status === "bye" ? "bye" : both ? "scheduled" : "pending",
      };
      break;
    }
    // Mark loser eliminated.
  }

  let entrants = tournament.entrants;
  if (
    config.format === "single_elimination" &&
    result.winnerId &&
    match.boxerAId &&
    match.boxerBId
  ) {
    const loser =
      result.winnerId === match.boxerAId ? match.boxerBId : match.boxerAId;
    entrants = entrants.map((e) => {
      if (e.boxerId === loser && e.status === "active") {
        return { ...e, status: "eliminated" as const };
      }
      return e;
    });
  }

  const pending = matches.some(
    (m) => m.status === "pending" || m.status === "scheduled",
  );
  let status = tournament.status;
  if (!pending && tournament.status === "in_progress") {
    status = "done";
    if (config.format === "single_elimination" && result.winnerId) {
      const finals = matches.filter(
        (m) => m.roundIndex === Math.max(...matches.map((x) => x.roundIndex)),
      );
      const finalDone = finals.every((m) => m.status === "done" || m.status === "bye");
      if (finalDone) {
        const champ = finals[0]?.winnerId;
        if (champ) {
          entrants = entrants.map((e) =>
            e.boxerId === champ ? { ...e, status: "winner" as const } : e,
          );
        }
      }
    }
  }

  return {
    ...tournament,
    status,
    matches,
    entrants,
    ...(points ? { points } : {}),
  };
}

/** Fatigue shield: when config.fatigueApplies is false, shield until event ends. */
export function isInsideEventFatigueShield(
  tournament: Pick<TournamentInstance, "status"> | null | undefined,
  config: Pick<EventConfig, "fatigueApplies"> | null | undefined,
): boolean {
  if (!tournament || !config) return false;
  if (config.fatigueApplies) return false;
  return tournament.status === "in_progress" || tournament.status === "closed";
}

/** UI blurb lines for an event card (Spanish, neutral). */
export function eventCardCopy(config: EventConfig): {
  formatLine: string;
  cupoLine: string;
  closeHint: string;
  roundsLine: string;
  fightDaysLine: string;
  fatigueLine: string;
  desertionLine: string;
  feeLine: string;
  prizesLine: string;
  deadlineLine: string;
} {
  const days = config.fightDays;
  const fightDaysLine = isDailyEventConfig(config)
    ? `Peleas el mismo día a las ${config.eventStartTime ?? DAILY_EVENT_START_TIME}`
    : days.length === 1
      ? `Pelea a ${days[0]} ${days[0] === 1 ? "día" : "días"} de cerrar la inscripción`
      : `Peleas a ${days.join(", ")} días de cerrar la inscripción`;
  const prizeParts = [`1.º $${config.prizes.first}`];
  if (config.prizes.second !== undefined) prizeParts.push(`2.º $${config.prizes.second}`);
  if (config.prizes.third !== undefined) prizeParts.push(`3.º $${config.prizes.third}`);
  if (config.prizeByRound) {
    prizeParts.push("premios por ronda (fama y dinero)");
  }
  const valorEntry = config.entryMode === "valor" || config.entryFee === 0;
  const desertionFeeNote =
    config.entryFee > 0
      ? `pierdes la cuota ($${config.entryFee}) y `
      : "";
  return {
    formatLine: `${formatLabel(config.format)} — ${formatExplain(config.format)}`,
    cupoLine: `Cupo máximo: ${config.maxEntrants} boxeadores`,
    closeHint: isDailyEventConfig(config)
      ? `Hasta las ${config.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME} (Chile) inscribes la velada de hoy (pelea ${config.eventStartTime ?? DAILY_EVENT_START_TIME}); después, la del día siguiente.`
      : registrationCloseHint,
    roundsLine: `${config.rounds} rounds por pelea`,
    fightDaysLine,
    fatigueLine: config.fatigueApplies
      ? "Las peleas aplican fatiga normal"
      : "Este evento no aplica fatiga de pelea",
    desertionLine: `Desertar: ${desertionFeeNote}${config.desertionPenalty.fame} de fama${
      config.desertionPenalty.fee > 0
        ? `, más $${config.desertionPenalty.fee} de penalización`
        : ""
    }`,
    feeLine: valorEntry
      ? "Entrada por Valor (sin cuota en dinero); entras al bracket de tu rango"
      : `Cuota de inscripción: $${config.entryFee}`,
    prizesLine: `Premios: ${prizeParts.join(" · ")}`,
    deadlineLine: isDailyEventConfig(config)
      ? `Se repite cada día del calendario · cierra a las ${config.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME}`
      : `Inscripción abierta ${config.registrationDeadline} días desde que abre el evento`,
  };
}
