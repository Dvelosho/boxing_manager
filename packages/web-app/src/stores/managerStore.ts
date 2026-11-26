/**
 * Manager domain state keyed by Firebase uid, persisted in localStorage.
 * No Django API in PR1.
 */
import { create } from "zustand";
import {
  roundsForEventType,
  type MatchEventType,
} from "@boxing-manager/sim-core/types";
import { createFighterProfile } from "@boxing-manager/sim-core/unlocks";
import {
  DEFAULT_BOXER_STYLE,
  NOVICE_MOVE_SKILL,
  skillsFromMoves,
} from "../data/boxerCreate";
import { seedRivals } from "../data/rivals";
import type {
  ManagerBoxer,
  ManagerEvent,
  ManagerGym,
  ManagerSnapshot,
} from "../data/types";

/** Backfill unlocks for snapshots saved before create redesign. */
function normalizeBoxer(b: ManagerBoxer): ManagerBoxer {
  const learnedGuards =
    Array.isArray(b.learnedGuards) && b.learnedGuards.length > 0
      ? b.learnedGuards
      : ["alta", "baja"];
  const skills =
    b.skills && Object.keys(b.skills).length > 0
      ? b.skills
      : skillsFromMoves(["jab", "cross"], NOVICE_MOVE_SKILL);
  // New boxers start with the combos of their starting punches (sim-core rule).
  const starter = createFighterProfile({ skills });
  return {
    ...b,
    style: b.style || DEFAULT_BOXER_STYLE,
    learnedGuards,
    skills,
    combosSkill: b.combosSkill ?? starter.combosSkill,
    learnedCombos: b.learnedCombos ?? starter.learnedCombos,
  };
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
      boxers: deduped.map((b) => normalizeBoxer(b as ManagerBoxer)),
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
  hydrated: boolean;
  loadForUid: (uid: string) => void;
  clear: () => void;
  setGym: (input: {
    name: string;
    city: string;
    country: string;
    logoUrl?: string | null;
  }) => ManagerGym | null;
  addBoxer: (input: Omit<ManagerBoxer, "id" | "createdAt" | "isRival" | "wins" | "losses" | "draws"> & {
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
  getBoxer: (id: string) => ManagerBoxer | undefined;
  getEvent: (id: string) => ManagerEvent | undefined;
  roster: () => ManagerBoxer[];
  rivals: () => ManagerBoxer[];
};

function commit(
  set: (partial: Partial<ManagerState>) => void,
  get: () => ManagerState,
  patch: Partial<Pick<ManagerSnapshot, "gym" | "boxers" | "events">>,
): boolean {
  const { uid, gym, boxers, events } = get();
  // Without a uid, persist would write under a null key and leave React
  // state unchanged — callers (e.g. CreateGymPage) would look like a no-op.
  if (!uid) return false;
  const next: ManagerSnapshot = {
    version: 1,
    uid,
    gym: patch.gym !== undefined ? patch.gym : gym,
    boxers: patch.boxers ?? boxers,
    events: patch.events ?? events,
    updatedAt: new Date().toISOString(),
  };
  // Always update memory when uid is present. Persist is best-effort so a
  // blocked localStorage cannot throw out of setGym / AuthProvider hydrate.
  persist(next);
  set({
    gym: next.gym,
    boxers: next.boxers,
    events: next.events,
  });
  return true;
}

export const useManagerStore = create<ManagerState>((set, get) => ({
  uid: null,
  gym: null,
  boxers: [],
  events: [],
  hydrated: false,

  loadForUid: (uid) => {
    const snap = loadSnapshot(uid);
    set({
      uid,
      gym: snap.gym,
      boxers: snap.boxers,
      events: snap.events,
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
    const boxers = get().boxers.map((b) => {
      if (b.id !== event.boxerId || b.isRival) return b;
      if (result.outcome === "win") return { ...b, wins: b.wins + 1 };
      if (result.outcome === "loss") return { ...b, losses: b.losses + 1 };
      return { ...b, draws: b.draws + 1 };
    });
    commit(set, get, { events, boxers });
  },

  getBoxer: (id) => get().boxers.find((b) => b.id === id),
  getEvent: (id) => get().events.find((e) => e.id === id),
  roster: () => get().boxers.filter((b) => !b.isRival),
  rivals: () => get().boxers.filter((b) => b.isRival),
}));
