/**
 * IndexedDB persistence (ÉPICA 8 B.10).
 * Stores: fighters, matches, preparations, settings.
 */

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

const DB_NAME = "boxing-manager";
const DB_VERSION = 1;

export type StoredFighter = {
  id: string;
  name: string;
  data: Record<string, unknown>;
  updatedAt: string;
};

export type StoredMatch = {
  id: string;
  data: Record<string, unknown>;
  updatedAt: string;
};

export type StoredPreparation = {
  id: string;
  matchId: string;
  data: Record<string, unknown>;
  updatedAt: string;
};

export type StoredSettings = {
  id: "settings";
  reduceVibration: boolean;
  reduceMotion: boolean;
  locale: string;
  updatedAt: string;
};

interface BoxingDB extends DBSchema {
  fighters: {
    key: string;
    value: StoredFighter;
  };
  matches: {
    key: string;
    value: StoredMatch;
  };
  preparations: {
    key: string;
    value: StoredPreparation;
    indexes: { "by-match": string };
  };
  settings: {
    key: string;
    value: StoredSettings;
  };
}

let dbPromise: Promise<IDBPDatabase<BoxingDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<BoxingDB>> {
  if (!dbPromise) {
    dbPromise = openDB<BoxingDB>(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (oldVersion < 1) {
          db.createObjectStore("fighters", { keyPath: "id" });
          db.createObjectStore("matches", { keyPath: "id" });
          const prep = db.createObjectStore("preparations", { keyPath: "id" });
          prep.createIndex("by-match", "matchId");
          db.createObjectStore("settings", { keyPath: "id" });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveFighter(fighter: StoredFighter): Promise<void> {
  const db = await getDb();
  await db.put("fighters", fighter);
}

export async function getFighter(id: string): Promise<StoredFighter | undefined> {
  const db = await getDb();
  return db.get("fighters", id);
}

export async function listFighters(): Promise<StoredFighter[]> {
  const db = await getDb();
  return db.getAll("fighters");
}

export async function saveMatch(match: StoredMatch): Promise<void> {
  const db = await getDb();
  await db.put("matches", match);
}

export async function getMatch(id: string): Promise<StoredMatch | undefined> {
  const db = await getDb();
  return db.get("matches", id);
}

export async function listMatches(): Promise<StoredMatch[]> {
  const db = await getDb();
  return db.getAll("matches");
}

export async function savePreparation(
  prep: StoredPreparation,
): Promise<void> {
  const db = await getDb();
  await db.put("preparations", prep);
}

export async function getPreparation(
  id: string,
): Promise<StoredPreparation | undefined> {
  const db = await getDb();
  return db.get("preparations", id);
}

export async function listPreparationsByMatch(
  matchId: string,
): Promise<StoredPreparation[]> {
  const db = await getDb();
  return db.getAllFromIndex("preparations", "by-match", matchId);
}

export async function getSettings(): Promise<StoredSettings> {
  const db = await getDb();
  const existing = await db.get("settings", "settings");
  if (existing) return existing;
  const defaults: StoredSettings = {
    id: "settings",
    reduceVibration: false,
    reduceMotion: false,
    locale: "es",
    updatedAt: new Date(0).toISOString(),
  };
  await db.put("settings", defaults);
  return defaults;
}

export async function saveSettings(
  patch: Partial<Omit<StoredSettings, "id">>,
): Promise<StoredSettings> {
  const current = await getSettings();
  const next: StoredSettings = {
    ...current,
    ...patch,
    id: "settings",
    updatedAt: new Date().toISOString(),
  };
  const db = await getDb();
  await db.put("settings", next);
  return next;
}

export type BackupPayload = {
  version: 1;
  exportedAt: string;
  fighters: StoredFighter[];
  matches: StoredMatch[];
  preparations: StoredPreparation[];
  settings: StoredSettings;
};

/** JSON backup of all stores. */
export async function exportBackup(): Promise<BackupPayload> {
  const db = await getDb();
  const [fighters, matches, preparations, settings] = await Promise.all([
    db.getAll("fighters"),
    db.getAll("matches"),
    db.getAll("preparations"),
    getSettings(),
  ]);
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    fighters,
    matches,
    preparations,
    settings,
  };
}

/** Restore from JSON backup (replaces existing keys). */
export async function importBackup(payload: BackupPayload): Promise<void> {
  if (payload.version !== 1) {
    throw new Error(`Versión de backup no soportada: ${payload.version}`);
  }
  const db = await getDb();
  const tx = db.transaction(
    ["fighters", "matches", "preparations", "settings"],
    "readwrite",
  );
  await Promise.all([
    ...payload.fighters.map((f) => tx.objectStore("fighters").put(f)),
    ...payload.matches.map((m) => tx.objectStore("matches").put(m)),
    ...payload.preparations.map((p) => tx.objectStore("preparations").put(p)),
    tx.objectStore("settings").put(payload.settings),
    tx.done,
  ]);
}
