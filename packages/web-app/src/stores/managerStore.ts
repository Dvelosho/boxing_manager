/**
 * Manager domain state keyed by Firebase uid, persisted in localStorage.
 * No Django API in PR1.
 */
import { create } from "zustand";
import {
  roundsForEventType,
  type MatchEventType,
} from "@boxing-manager/sim-core/types";
import {
  clampPopularity,
  fighterRating,
  getSpecialEvent,
  resolveFightEconomy,
  type FightEconomyReport,
} from "@boxing-manager/sim-core/career";
import {
  advanceGym,
  buyExtraSlot,
  canAddBoxer,
  gymAlerts,
  initialGymState,
  migrateGymState,
  normalizeGymState,
  resolveGymFight,
  spendCash,
  upgradeGym,
  type GymFightReport,
  type GymState,
  type RosterEntry,
  type LegacyGymState,
  type WeeklyReport,
} from "@boxing-manager/sim-core/gym";
import {
  fireTrainer as fireTrainerIn,
  hireTrainer as hireTrainerIn,
  replaceTrainer as replaceTrainerIn,
  trainingBonusSources,
  upgradeFacility as upgradeFacilityIn,
} from "@boxing-manager/sim-core/gymStaff";
import {
  addMail,
  advanceOffice,
  answerOffer as answerOfferIn,
  emptyMailbox,
  markRead,
  openOffers,
  reportMail,
  seedOffers,
  syncAlerts,
  unreadCount,
  type Mailbox,
  type Office,
  type OfficeContext,
} from "@boxing-manager/sim-core/mail";
import {
  emptySponsorship,
  migrateSponsorship,
  settleContracts,
  sponsorStaff,
  trainingSponsor,
  type FightMethod,
  type SponsorCandidate,
  type SponsorContract,
  type SponsorshipState,
  type SponsorStaffMember,
  type TrainingSponsor,
} from "@boxing-manager/sim-core/sponsors";
import {
  addDays,
  daysBetween,
  runTrainingPlan,
  type TrainingDay,
  type TrainingRunReport,
} from "@boxing-manager/sim-core/training";
import { DEFAULT_BOXER_STYLE } from "../data/boxerCreate";
import {
  advanceBoxerCalendar,
  advanceBoxerEconomy,
  economyOf,
  fromProfile,
  withEconomy,
  toProfile,
  withTrainingDefaults,
} from "../data/boxerTraining";
import { rivalDefaultPopularity, seedRivals } from "../data/rivals";
import type {
  BoxerEconomyFields,
  BoxerTrainingFields,
  LegacyBoxer,
  ManagerBoxer,
  ManagerEvent,
  ManagerGym,
  ManagerSnapshot,
} from "../data/types";

/** Backfill unlocks, training and economy fields for snapshots saved by older versions. */
function normalizeBoxer(
  b: LegacyBoxer | ManagerBoxer,
  gameDate: string,
): ManagerBoxer {
  const popularity =
    b.popularity ?? (b.isRival ? rivalDefaultPopularity(b.id) : undefined);
  return withTrainingDefaults(
    { ...b, ...(popularity !== undefined ? { popularity } : {}) },
    gameDate,
  );
}

/** Local calendar date (YYYY-MM-DD) used to seed a new game clock. */
function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const STORAGE_PREFIX = "bm-manager-v1:";

/** Gym id used before the manager names a gym; re-keyed by setGym. */
const DEFAULT_GYM_ID = "gym";

function gymIdOf(gym: ManagerGym | null): string {
  return gym?.id ?? DEFAULT_GYM_ID;
}

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

function emptySnapshot(uid: string): ManagerSnapshot {
  const now = new Date().toISOString();
  const gameDate = todayIso();
  return {
    version: 1,
    uid,
    gym: null,
    boxers: seedRivals(gameDate, now),
    events: [],
    gameDate,
    gymState: initialGymState(gameDate),
    sponsorship: emptySponsorship(),
    mailbox: emptyMailbox(),
    updatedAt: now,
  };
}

function rosterEntries(boxers: readonly ManagerBoxer[]): RosterEntry[] {
  return boxers
    .filter((b) => !b.isRival)
    .map((b) => ({ id: b.id, name: b.name, popularity: b.popularity }));
}

/** What sponsors look at in each boxer of the gym. */
function sponsorRoster(boxers: readonly ManagerBoxer[]): SponsorCandidate[] {
  return boxers
    .filter((b) => !b.isRival)
    .map((b) => ({
      id: b.id,
      name: b.name,
      popularity: b.popularity,
      stats: { fuerza: b.fuerza, agilidad: b.agilidad, vitalidad: b.vitalidad },
      style: b.style,
      wins: b.wins,
      lastFightDate: b.lastFightDate,
    }));
}

function officeContext(
  gymId: string,
  boxers: readonly ManagerBoxer[],
  gymState: GymState,
): OfficeContext {
  return {
    gymId,
    seedKey: gymId,
    roster: sponsorRoster(boxers),
    gymPopularity: gymState.popularity,
  };
}

/** Mail the current debt and departure warnings (once per week each). */
function withAlertMail(
  mailbox: Mailbox,
  gymId: string,
  gymState: GymState,
  boxers: readonly ManagerBoxer[],
  gameDate: string,
): Mailbox {
  return syncAlerts(mailbox, gymAlerts(gymState, rosterEntries(boxers)), {
    gymId,
    date: gameDate,
    weekStart: gymState.weekStart,
  });
}

/**
 * Sponsorship and mail for a save made before them: the boxers' contracts
 * become the gym's, past weekly reports arrive as read mail and the gym gets
 * its first offer.
 */
function migrateOffice(
  gymId: string,
  legacy: readonly LegacyBoxer[],
  boxers: readonly ManagerBoxer[],
  gymState: GymState,
  gameDate: string,
): Office {
  const reports = gymState.reports.map((r) => ({ ...reportMail(r, gymId), read: true }));
  const ctx = officeContext(gymId, boxers, gymState);
  let office: Office = {
    sponsorship: migrateSponsorship(legacy, gymId),
    mailbox: addMail(emptyMailbox(), reports),
  };
  office = advanceOffice(office, gameDate, gameDate, ctx);
  return ctx.roster.length > 0 ? seedOffers(office, gameDate, ctx) : office;
}

function rekeyGym<T extends { gymId: string }>(items: readonly T[], from: string, to: string): T[] {
  return items.map((x) => (x.gymId === from ? { ...x, gymId: to } : x));
}

/** Boxers that left the gym go away with their pending fights. */
function withoutDeparted(
  boxers: ManagerBoxer[],
  events: ManagerEvent[],
  departed: readonly string[],
): { boxers: ManagerBoxer[]; events: ManagerEvent[] } {
  if (departed.length === 0) return { boxers, events };
  const gone = new Set(departed);
  return {
    boxers: boxers.filter((b) => !gone.has(b.id)),
    events: events.filter((e) => e.status === "done" || !gone.has(e.boxerId)),
  };
}

/** Popularity the press department added to each boxer at the weekly closes. */
function withPressPopularity(
  boxers: ManagerBoxer[],
  gains: Record<string, number>,
): ManagerBoxer[] {
  if (Object.keys(gains).length === 0) return boxers;
  return boxers.map((b) =>
    gains[b.id] ? { ...b, popularity: clampPopularity(b.popularity + gains[b.id]!) } : b,
  );
}

function departedNames(reports: readonly WeeklyReport[]): string[] {
  return reports.flatMap((r) => r.departures.map((d) => d.boxerName));
}

function loadSnapshot(uid: string): ManagerSnapshot {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return emptySnapshot(uid);
    const parsed = JSON.parse(raw) as ManagerSnapshot;
    if (parsed.version !== 1 || parsed.uid !== uid) return emptySnapshot(uid);
    const gameDate = parsed.gameDate ?? todayIso();
    // Ensure rivals always present (idempotent).
    const existingIds = new Set(parsed.boxers.map((b) => b.id));
    const missing = seedRivals(gameDate).filter((r) => !existingIds.has(r.id));
    const boxers =
      missing.length > 0 ? [...parsed.boxers, ...missing] : parsed.boxers;
    // Drop duplicate rival seeds if somehow duplicated.
    const seen = new Set<string>();
    const deduped = boxers.filter((b) => {
      if (seen.has(b.id)) return false;
      seen.add(b.id);
      return true;
    });
    // Saves from before the manager: the boxers' balances become its cash.
    const legacy = deduped as LegacyBoxer[];
    const gymState = normalizeGymState(
      (parsed.gymState as LegacyGymState | undefined) ??
        migrateGymState(gameDate, legacy),
    );
    const normalized = legacy.map((b) => normalizeBoxer(b, gameDate));
    const gymId = gymIdOf(parsed.gym);
    const office: Office =
      parsed.sponsorship && parsed.mailbox
        ? { sponsorship: parsed.sponsorship, mailbox: parsed.mailbox }
        : migrateOffice(gymId, legacy, normalized, gymState, gameDate);
    return {
      ...parsed,
      gameDate,
      gymState,
      boxers: normalized,
      sponsorship: office.sponsorship,
      mailbox: withAlertMail(office.mailbox, gymId, gymState, normalized, gameDate),
    };
  } catch {
    return emptySnapshot(uid);
  }
}

/** Best-effort localStorage write. Returns false when storage is blocked/full. */
function persist(snapshot: ManagerSnapshot): boolean {
  try {
    localStorage.setItem(storageKey(snapshot.uid), JSON.stringify(snapshot));
    return true;
  } catch {
    // Safari private mode / quota / security errors — keep in-memory state.
    return false;
  }
}

function newId(prefix: string): string {
  const uuid =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${uuid}`;
}

type ManagerState = {
  uid: string | null;
  gym: ManagerGym | null;
  boxers: ManagerBoxer[];
  events: ManagerEvent[];
  /** In-game calendar date (YYYY-MM-DD). */
  gameDate: string;
  /** Manager's cash, gym level, slots, popularity and weekly finances. */
  gymState: GymState;
  /** Sponsor contracts and history of the gym. */
  sponsorship: SponsorshipState;
  mailbox: Mailbox;
  hydrated: boolean;
  loadForUid: (uid: string) => void;
  clear: () => void;
  setGym: (input: {
    name: string;
    city: string;
    country: string;
    logoUrl?: string | null;
  }) => ManagerGym | null;
  addBoxer: (input: Omit<ManagerBoxer, "id" | "createdAt" | "isRival" | "wins" | "losses" | "draws" | keyof BoxerTrainingFields | keyof BoxerEconomyFields> & Partial<BoxerTrainingFields> & {
    wins?: number;
    losses?: number;
    draws?: number;
  }) => ManagerBoxer;
  updateBoxer: (
    id: string,
    patch: Partial<
      Pick<
        ManagerBoxer,
        | "name"
        | "nickname"
        | "weightClass"
        | "fuerza"
        | "agilidad"
        | "vitalidad"
        | "style"
        | "learnedGuards"
        | "skills"
      >
    >,
  ) => void;
  deleteBoxer: (id: string) => void;
  /** True when every boxer slot of the gym is taken. */
  rosterFull: () => boolean;
  buyGymSlot: () => { ok: true } | { ok: false; reason: string };
  upgradeGymLevel: () => { ok: true } | { ok: false; reason: string };
  hireTrainer: (id: string) => { ok: true } | { ok: false; reason: string };
  fireTrainer: (id: string) => { ok: true } | { ok: false; reason: string };
  /** Fire one trainer and hire another in a single step. */
  replaceTrainer: (
    fireId: string,
    hireId: string,
  ) => { ok: true } | { ok: false; reason: string };
  /** Buy a facility or upgrade it by one level. */
  upgradeFacility: (id: string) => { ok: true } | { ok: false; reason: string };
  createEvent: (input: {
    date: string;
    eventType: MatchEventType;
    rounds?: number;
    boxerId: string;
    rivalId: string;
    specialEventId?: string;
  }) => ManagerEvent;
  updateEvent: (id: string, patch: Partial<ManagerEvent>) => void;
  finishEvent: (
    id: string,
    result: NonNullable<ManagerEvent["result"]>,
  ) => void;
  /** Scheduled (not done) fight dates of a boxer after the current game date. */
  upcomingFightDates: (boxerId: string) => string[];
  /** Nearest upcoming scheduled event of a boxer (strictly after gameDate). */
  nextEvent: (boxerId: string) => ManagerEvent | undefined;
  /** Id of the current gym (contracts and mail are keyed by it). */
  gymId: () => string;
  unreadMail: () => number;
  readMail: (id: string) => void;
  /** Accept or decline a sponsor offer (or renewal) received by mail. */
  answerOffer: (
    mailId: string,
    accept: boolean,
  ) => { ok: true; contract?: SponsorContract } | { ok: false; reason: string };
  /** Accept the open renewal offer of a contract. */
  renewContract: (
    contractId: string,
  ) => { ok: true; contract?: SponsorContract } | { ok: false; reason: string };
  /** Sponsor paying part of today's paid training sessions, if any. */
  trainingSponsorToday: () => TrainingSponsor | null;
  /** Staff lent to the gym by its sponsors today. */
  sponsorStaffToday: () => SponsorStaffMember[];
  /** Apply a training agenda starting today and advance the calendar. */
  trainBoxer: (
    boxerId: string,
    days: TrainingDay[],
  ) =>
    | {
        ok: true;
        report: TrainingRunReport;
        fromDate: string;
        toDate: string;
        /** Weekly closes that happened while training. */
        weeklyReports: WeeklyReport[];
        /** Names of boxers that left the gym at those closes. */
        departed: string[];
      }
    | { ok: false; reason: string };
  getBoxer: (id: string) => ManagerBoxer | undefined;
  getEvent: (id: string) => ManagerEvent | undefined;
  roster: () => ManagerBoxer[];
  rivals: () => ManagerBoxer[];
};

function commit(
  set: (partial: Partial<ManagerState>) => void,
  get: () => ManagerState,
  patch: Partial<
    Pick<
      ManagerState,
      "gym" | "boxers" | "events" | "gameDate" | "gymState" | "sponsorship" | "mailbox"
    >
  >,
): boolean {
  const { uid, gym, boxers, events, gameDate, gymState, sponsorship, mailbox } = get();
  // Without a uid, persist would write under a null key and leave React
  // state unchanged — callers (e.g. CreateGymPage) would look like a no-op.
  if (!uid) return false;
  const nextGym = patch.gym !== undefined ? patch.gym : gym;
  const nextBoxers = patch.boxers ?? boxers;
  const nextDate = patch.gameDate ?? gameDate;
  const nextGymState = patch.gymState ?? gymState;
  const next = {
    version: 1 as const,
    uid,
    gym: nextGym,
    boxers: nextBoxers,
    events: patch.events ?? events,
    gameDate: nextDate,
    gymState: nextGymState,
    sponsorship: patch.sponsorship ?? sponsorship,
    mailbox: withAlertMail(
      patch.mailbox ?? mailbox,
      gymIdOf(nextGym),
      nextGymState,
      nextBoxers,
      nextDate,
    ),
    updatedAt: new Date().toISOString(),
  } satisfies ManagerSnapshot;
  // Always update memory when uid is present. Persist is best-effort so a
  // blocked localStorage cannot throw out of setGym / AuthProvider hydrate.
  persist(next);
  set({
    gym: next.gym,
    boxers: next.boxers,
    events: next.events,
    gameDate: next.gameDate,
    gymState: next.gymState,
    sponsorship: next.sponsorship,
    mailbox: next.mailbox,
  });
  return true;
}

export const useManagerStore = create<ManagerState>((set, get) => ({
  uid: null,
  gym: null,
  boxers: [],
  events: [],
  gameDate: todayIso(),
  gymState: initialGymState(todayIso()),
  sponsorship: emptySponsorship(),
  mailbox: emptyMailbox(),
  hydrated: false,

  loadForUid: (uid) => {
    const snap = loadSnapshot(uid);
    const gameDate = snap.gameDate ?? todayIso();
    set({
      uid,
      gym: snap.gym,
      boxers: snap.boxers,
      events: snap.events,
      gameDate,
      gymState: snap.gymState ?? initialGymState(gameDate),
      sponsorship: snap.sponsorship ?? emptySponsorship(),
      mailbox: snap.mailbox ?? emptyMailbox(),
      hydrated: true,
    });
    persist(snap);
  },

  clear: () => {
    set({
      uid: null,
      gym: null,
      boxers: [],
      events: [],
      gameDate: todayIso(),
      gymState: initialGymState(todayIso()),
      sponsorship: emptySponsorship(),
      mailbox: emptyMailbox(),
      hydrated: false,
    });
  },

  setGym: (input) => {
    const previousId = gymIdOf(get().gym);
    const gym: ManagerGym = {
      id: get().gym?.id ?? newId("gym"),
      name: input.name.trim(),
      city: input.city.trim(),
      country: input.country.trim(),
      logoUrl: input.logoUrl?.trim() || null,
      createdAt: get().gym?.createdAt ?? new Date().toISOString(),
    };
    const { sponsorship, mailbox } = get();
    const rekeyed =
      gym.id === previousId
        ? {}
        : {
            sponsorship: {
              contracts: rekeyGym(sponsorship.contracts, previousId, gym.id),
              history: rekeyGym(sponsorship.history, previousId, gym.id),
            },
            mailbox: {
              items: rekeyGym(mailbox.items, previousId, gym.id).map((m) =>
                m.kind === "oferta" && m.offer.gymId === previousId
                  ? { ...m, offer: { ...m.offer, gymId: gym.id } }
                  : m,
              ),
            },
          };
    if (!commit(set, get, { gym, ...rekeyed })) return null;
    return gym;
  },

  addBoxer: (input) => {
    if (get().rosterFull()) {
      throw new Error("No quedan cupos en el gym: compra un cupo o sube de nivel");
    }
    const boxer: ManagerBoxer = normalizeBoxer(
      {
        id: newId("boxer"),
        name: input.name.trim(),
        nickname: input.nickname.trim(),
        weightClass: input.weightClass,
        fuerza: input.fuerza,
        agilidad: input.agilidad,
        vitalidad: input.vitalidad,
        style: input.style || DEFAULT_BOXER_STYLE,
        learnedGuards: input.learnedGuards ?? [],
        skills: input.skills ?? {},
        ...(input.age !== undefined ? { age: input.age } : {}),
        ...(input.learnedStances ? { learnedStances: input.learnedStances } : {}),
        wins: input.wins ?? 0,
        losses: input.losses ?? 0,
        draws: input.draws ?? 0,
        isRival: false,
        createdAt: new Date().toISOString(),
      },
      get().gameDate,
    );
    commit(set, get, { boxers: [...get().boxers, boxer] });
    return boxer;
  },

  updateBoxer: (id, patch) => {
    const boxers = get().boxers.map((b) => {
      if (b.id !== id || b.isRival) return b;
      return { ...b, ...patch };
    });
    commit(set, get, { boxers });
  },

  deleteBoxer: (id) => {
    const target = get().boxers.find((b) => b.id === id);
    if (!target || target.isRival) return;
    commit(set, get, {
      boxers: get().boxers.filter((b) => b.id !== id),
    });
  },

  rosterFull: () =>
    !canAddBoxer(get().gymState, get().boxers.filter((b) => !b.isRival).length),

  buyGymSlot: () => {
    const res = buyExtraSlot(get().gymState, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  upgradeGymLevel: () => {
    const res = upgradeGym(get().gymState, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  hireTrainer: (id) => {
    const res = hireTrainerIn(get().gymState, id, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  fireTrainer: (id) => {
    const res = fireTrainerIn(get().gymState, id, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  replaceTrainer: (fireId, hireId) => {
    const res = replaceTrainerIn(get().gymState, fireId, hireId, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  upgradeFacility: (id) => {
    const res = upgradeFacilityIn(get().gymState, id, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  createEvent: (input) => {
    const special = input.specialEventId
      ? getSpecialEvent(input.specialEventId)
      : undefined;
    const eventType = special?.eventType ?? input.eventType;
    const rounds =
      input.rounds ?? special?.rounds ?? roundsForEventType(eventType);
    const event: ManagerEvent = {
      id: newId("event"),
      date: input.date,
      eventType,
      rounds,
      boxerId: input.boxerId,
      rivalId: input.rivalId,
      ...(special ? { specialEventId: special.id } : {}),
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };
    commit(set, get, { events: [event, ...get().events] });
    return event;
  },

  updateEvent: (id, patch) => {
    const events = get().events.map((e) =>
      e.id === id ? { ...e, ...patch } : e,
    );
    commit(set, get, { events });
  },

  finishEvent: (id, result) => {
    const event = get().events.find((e) => e.id === id);
    if (!event || event.status === "done") return;
    // The fight takes place on its date: the calendar catches up first.
    const fromDate = get().gameDate;
    const elapsed = Math.max(0, daysBetween(fromDate, event.date));
    const fightDate = addDays(fromDate, elapsed);
    const rival = get().boxers.find((b) => b.id === event.rivalId);
    const aged = get().boxers.map((b) =>
      advanceBoxerCalendar(b, fromDate, elapsed),
    );
    const week = advanceGym(get().gymState, fightDate, rosterEntries(aged));
    const advanced = withPressPopularity(aged, week.boxerPopularity);
    let gymState = week.state;
    const gymId = gymIdOf(get().gym);
    const gone = new Set(week.departures);
    let office = advanceOffice(
      {
        sponsorship: get().sponsorship,
        mailbox: addMail(
          get().mailbox,
          week.reports.map((r) => reportMail(r, gymId)),
        ),
      },
      fromDate,
      fightDate,
      officeContext(
        gymId,
        advanced.filter((b) => !gone.has(b.id)),
        gymState,
      ),
    );
    const economyMethod: FightMethod =
      result.method === "ko" || result.method === "tko" ? "ko" : "decision";
    let economy: FightEconomyReport | undefined;
    let gymReport: GymFightReport | undefined;
    const fought = advanced.map((b) => {
      if (b.id !== event.boxerId || b.isRival) return b;
      const tallied =
        result.outcome === "win"
          ? { ...b, wins: b.wins + 1 }
          : result.outcome === "loss"
            ? { ...b, losses: b.losses + 1 }
            : { ...b, draws: b.draws + 1 };
      const settled = settleContracts(office.sponsorship.contracts, {
        boxerId: b.id,
        outcome: result.outcome,
        method: economyMethod,
        popularity: b.popularity,
      });
      office = {
        ...office,
        sponsorship: { ...office.sponsorship, contracts: settled.contracts },
      };
      const resolved = resolveFightEconomy(economyOf(b), {
        date: fightDate,
        sponsorPayouts: settled.payouts,
        outcome: result.outcome,
        method: economyMethod,
        eventType: event.eventType,
        ...(event.specialEventId
          ? { specialEventId: event.specialEventId }
          : {}),
        rivalPopularity: rival?.popularity ?? 0,
        rivalRating: rival
          ? fighterRating({
              baseStats: {
                fuerza: rival.fuerza,
                agilidad: rival.agilidad,
                vitalidad: rival.vitalidad,
              },
              skills: rival.skills,
            })
          : 0,
      });
      economy = resolved.report;
      const paid = resolveGymFight(gymState, {
        date: fightDate,
        boxerId: b.id,
        boxerName: b.name,
        boxerPopularity: b.popularity,
        outcome: result.outcome,
        method: economyMethod,
        prize: resolved.report.prize.amount,
        sponsorTotal: resolved.report.sponsorTotal,
      });
      gymState = paid.state;
      gymReport = paid.report;
      return withEconomy(tallied, resolved.state);
    });
    const closed = get().events.map((e) =>
      e.id === id
        ? {
            ...e,
            status: "done" as const,
            result: {
              ...result,
              ...(economy ? { economy } : {}),
              ...(gymReport ? { gym: gymReport } : {}),
            },
          }
        : e,
    );
    const { boxers, events } = withoutDeparted(fought, closed, week.departures);
    commit(set, get, {
      events,
      boxers,
      gymState,
      sponsorship: office.sponsorship,
      mailbox: office.mailbox,
      ...(elapsed > 0 ? { gameDate: fightDate } : {}),
    });
  },

  upcomingFightDates: (boxerId) => {
    const { events, gameDate } = get();
    return events
      .filter(
        (e) =>
          e.boxerId === boxerId && e.status !== "done" && e.date > gameDate,
      )
      .map((e) => e.date)
      .sort();
  },

  nextEvent: (boxerId) => {
    const { events, gameDate } = get();
    return events
      .filter(
        (e) =>
          e.boxerId === boxerId && e.status !== "done" && e.date > gameDate,
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];
  },

  gymId: () => gymIdOf(get().gym),

  unreadMail: () => unreadCount(get().mailbox, gymIdOf(get().gym)),

  readMail: (id) => {
    const mailbox = markRead(get().mailbox, id);
    if (mailbox !== get().mailbox) commit(set, get, { mailbox });
  },

  answerOffer: (mailId, accept) => {
    const rosterIds = get().roster().map((b) => b.id);
    const res = answerOfferIn(
      { sponsorship: get().sponsorship, mailbox: get().mailbox },
      mailId,
      accept,
      get().gameDate,
      rosterIds,
    );
    if (!res.ok) return res;
    if (
      !commit(set, get, {
        sponsorship: res.office.sponsorship,
        mailbox: res.office.mailbox,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, ...(res.contract ? { contract: res.contract } : {}) };
  },

  renewContract: (contractId) => {
    const mail = openOffers(get().mailbox, gymIdOf(get().gym)).find(
      (m) => m.offer.contractId === contractId,
    );
    if (!mail) return { ok: false, reason: "La renovación aún no está disponible" };
    return get().answerOffer(mail.id, true);
  },

  trainingSponsorToday: () =>
    trainingSponsor(get().sponsorship, gymIdOf(get().gym), get().gameDate),

  sponsorStaffToday: () =>
    sponsorStaff(get().sponsorship, gymIdOf(get().gym), get().gameDate),

  trainBoxer: (boxerId, days) => {
    const boxer = get().boxers.find((b) => b.id === boxerId);
    if (!boxer || boxer.isRival) {
      return { ok: false, reason: "Boxeador no encontrado" };
    }
    if (days.length === 0) {
      return { ok: false, reason: "Agenda vacía" };
    }
    const fromDate = get().gameDate;
    const gymId = gymIdOf(get().gym);
    const sponsor = get().trainingSponsorToday();
    const res = runTrainingPlan(toProfile(boxer), days, {
      startDate: fromDate,
      fightDates: get().upcomingFightDates(boxerId),
      budget: Math.max(0, get().gymState.cash),
      bonuses: trainingBonusSources(get().gymState),
      discount: sponsor ? { pct: sponsor.pct, label: sponsor.brandName } : null,
    });
    if (!res.ok) return res;
    const covered = res.report.costBreakdown.discount;
    const paid = spendCash(get().gymState, {
      kind: "entrenamiento",
      label: covered
        ? `Entrenamiento de ${boxer.name} (${covered.label} cubre ${Math.round(covered.pct * 100)}%)`
        : `Entrenamiento de ${boxer.name}`,
      amount: res.report.cost,
      date: fromDate,
      boxerId,
    });
    if (!paid.ok) return paid;
    const toDate = addDays(fromDate, days.length);
    const trained = get().boxers.map((b) =>
      b.id === boxerId
        ? advanceBoxerEconomy(fromProfile(b, res.profile), fromDate, toDate)
        : advanceBoxerCalendar(b, fromDate, days.length),
    );
    const week = advanceGym(paid.state, toDate, rosterEntries(trained));
    const { boxers, events } = withoutDeparted(
      withPressPopularity(trained, week.boxerPopularity),
      get().events,
      week.departures,
    );
    const office = advanceOffice(
      {
        sponsorship: get().sponsorship,
        mailbox: addMail(
          get().mailbox,
          week.reports.map((r) => reportMail(r, gymId)),
        ),
      },
      fromDate,
      toDate,
      officeContext(gymId, boxers, week.state),
    );
    if (
      !commit(set, get, {
        boxers,
        events,
        gameDate: toDate,
        gymState: week.state,
        sponsorship: office.sponsorship,
        mailbox: office.mailbox,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      report: res.report,
      fromDate,
      toDate,
      weeklyReports: week.reports,
      departed: departedNames(week.reports),
    };
  },

  getBoxer: (id) => get().boxers.find((b) => b.id === id),
  getEvent: (id) => get().events.find((e) => e.id === id),
  roster: () => get().boxers.filter((b) => !b.isRival),
  rivals: () => get().boxers.filter((b) => b.isRival),
}));
