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
  addDays,
  daysBetween,
  runTrainingPlan,
  type TrainingDay,
  type TrainingRunReport,
} from "@boxing-manager/sim-core/training";
import { DEFAULT_BOXER_STYLE } from "../data/boxerCreate";
import {
  advanceBoxerCalendar,
  fromProfile,
  toProfile,
  withTrainingDefaults,
} from "../data/boxerTraining";
import { seedRivals } from "../data/rivals";
import type {
  BoxerTrainingFields,
  LegacyBoxer,
  ManagerBoxer,
  ManagerEvent,
  ManagerGym,
  ManagerSnapshot,
} from "../data/types";

/** Backfill unlocks and training fields for snapshots saved by older versions. */
function normalizeBoxer(b: LegacyBoxer | ManagerBoxer): ManagerBoxer {
  return withTrainingDefaults(b);
}

/** Local calendar date (YYYY-MM-DD) used to seed a new game clock. */
function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const STORAGE_PREFIX = "bm-manager-v1:";

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

function emptySnapshot(uid: string): ManagerSnapshot {
  const now = new Date().toISOString();
  return {
    version: 1,
    uid,
    gym: null,
    boxers: seedRivals(now),
    events: [],
    gameDate: todayIso(),
    updatedAt: now,
  };
}

function loadSnapshot(uid: string): ManagerSnapshot {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return emptySnapshot(uid);
    const parsed = JSON.parse(raw) as ManagerSnapshot;
    if (parsed.version !== 1 || parsed.uid !== uid) return emptySnapshot(uid);
    // Ensure rivals always present (idempotent).
    const rivalIds = new Set(seedRivals().map((r) => r.id));
    const existingIds = new Set(parsed.boxers.map((b) => b.id));
    const missing = seedRivals().filter((r) => !existingIds.has(r.id));
    const boxers =
      missing.length > 0 ? [...parsed.boxers, ...missing] : parsed.boxers;
    // Drop duplicate rival seeds if somehow duplicated.
    const seen = new Set<string>();
    const deduped = boxers.filter((b) => {
      if (seen.has(b.id)) return false;
      seen.add(b.id);
      return true;
    });
    void rivalIds;
    return {
      ...parsed,
      gameDate: parsed.gameDate ?? todayIso(),
      boxers: deduped.map((b) => normalizeBoxer(b as LegacyBoxer)),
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
  hydrated: boolean;
  loadForUid: (uid: string) => void;
  clear: () => void;
  setGym: (input: {
    name: string;
    city: string;
    country: string;
    logoUrl?: string | null;
  }) => ManagerGym | null;
  addBoxer: (input: Omit<ManagerBoxer, "id" | "createdAt" | "isRival" | "wins" | "losses" | "draws" | keyof BoxerTrainingFields> & Partial<BoxerTrainingFields> & {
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
  createEvent: (input: {
    date: string;
    eventType: MatchEventType;
    rounds?: number;
    boxerId: string;
    rivalId: string;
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
  patch: Partial<Pick<ManagerSnapshot, "gym" | "boxers" | "events" | "gameDate">>,
): boolean {
  const { uid, gym, boxers, events, gameDate } = get();
  // Without a uid, persist would write under a null key and leave React
  // state unchanged — callers (e.g. CreateGymPage) would look like a no-op.
  if (!uid) return false;
  const next: ManagerSnapshot = {
    version: 1,
    uid,
    gym: patch.gym !== undefined ? patch.gym : gym,
    boxers: patch.boxers ?? boxers,
    events: patch.events ?? events,
    gameDate: patch.gameDate ?? gameDate,
    updatedAt: new Date().toISOString(),
  };
  // Always update memory when uid is present. Persist is best-effort so a
  // blocked localStorage cannot throw out of setGym / AuthProvider hydrate.
  persist(next);
  set({
    gym: next.gym,
    boxers: next.boxers,
    events: next.events,
    gameDate: next.gameDate ?? gameDate,
  });
  return true;
}

export const useManagerStore = create<ManagerState>((set, get) => ({
  uid: null,
  gym: null,
  boxers: [],
  events: [],
  gameDate: todayIso(),
  hydrated: false,

  loadForUid: (uid) => {
    const snap = loadSnapshot(uid);
    set({
      uid,
      gym: snap.gym,
      boxers: snap.boxers,
      events: snap.events,
      gameDate: snap.gameDate ?? todayIso(),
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
      hydrated: false,
    });
  },

  setGym: (input) => {
    const gym: ManagerGym = {
      id: get().gym?.id ?? newId("gym"),
      name: input.name.trim(),
      city: input.city.trim(),
      country: input.country.trim(),
      logoUrl: input.logoUrl?.trim() || null,
      createdAt: get().gym?.createdAt ?? new Date().toISOString(),
    };
    if (!commit(set, get, { gym })) return null;
    return gym;
  },

  addBoxer: (input) => {
    const boxer: ManagerBoxer = normalizeBoxer({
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
    });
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

  createEvent: (input) => {
    const rounds = input.rounds ?? roundsForEventType(input.eventType);
    const event: ManagerEvent = {
      id: newId("event"),
      date: input.date,
      eventType: input.eventType,
      rounds,
      boxerId: input.boxerId,
      rivalId: input.rivalId,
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
    if (!event) return;
    const events = get().events.map((e) =>
      e.id === id ? { ...e, status: "done" as const, result } : e,
    );
    // The fight takes place on its date: the calendar catches up (aging only).
    const elapsed = Math.max(0, daysBetween(get().gameDate, event.date));
    const boxers = get().boxers.map((b0) => {
      const b = advanceBoxerCalendar(b0, elapsed);
      if (b.id !== event.boxerId || b.isRival) return b;
      if (result.outcome === "win") return { ...b, wins: b.wins + 1 };
      if (result.outcome === "loss") return { ...b, losses: b.losses + 1 };
      return { ...b, draws: b.draws + 1 };
    });
    commit(set, get, {
      events,
      boxers,
      ...(elapsed > 0 ? { gameDate: addDays(get().gameDate, elapsed) } : {}),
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

  trainBoxer: (boxerId, days) => {
    const boxer = get().boxers.find((b) => b.id === boxerId);
    if (!boxer || boxer.isRival) {
      return { ok: false, reason: "Boxeador no encontrado" };
    }
    if (days.length === 0) {
      return { ok: false, reason: "Agenda vacía" };
    }
    const fromDate = get().gameDate;
    const res = runTrainingPlan(toProfile(boxer), days, {
      startDate: fromDate,
      fightDates: get().upcomingFightDates(boxerId),
    });
    if (!res.ok) return res;
    const boxers = get().boxers.map((b) =>
      b.id === boxerId
        ? fromProfile(b, res.profile)
        : advanceBoxerCalendar(b, days.length),
    );
    const toDate = addDays(fromDate, days.length);
    if (!commit(set, get, { boxers, gameDate: toDate })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, report: res.report, fromDate, toDate };
  },

  getBoxer: (id) => get().boxers.find((b) => b.id === id),
  getEvent: (id) => get().events.find((e) => e.id === id),
  roster: () => get().boxers.filter((b) => !b.isRival),
  rivals: () => get().boxers.filter((b) => b.isRival),
}));
