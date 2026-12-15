/**
 * Firestore persistence for `saves/{uid}` (private manager snapshot).
 * Debounced writes; localStorage remains the offline cache.
 */
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import type { ManagerSnapshot } from "../data/types";
import { getFirebaseFirestore, isFirebaseConfigured } from "./firebase";

export const CLOUD_SAVE_DEBOUNCE_MS = 3000;

export type CloudSaveDoc = {
  version: number;
  engineVersion: number;
  blob: string;
  updatedAt: string;
  migratedFromLocal?: boolean;
};

export function cloudSavesEnabled(): boolean {
  if (import.meta.env.VITE_DEMO_AUTH === "1") return false;
  return isFirebaseConfigured();
}

export function saveDocPath(uid: string): string {
  return `saves/${uid}`;
}

/** Parse the JSON blob from a cloud document into a ManagerSnapshot. */
export function parseCloudBlob(
  docData: CloudSaveDoc,
  expectedUid: string,
): ManagerSnapshot | null {
  try {
    const parsed = JSON.parse(docData.blob) as ManagerSnapshot;
    if (parsed.version !== 1 || parsed.uid !== expectedUid) return null;
    if (!parsed.updatedAt) {
      parsed.updatedAt = docData.updatedAt;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchCloudSave(
  uid: string,
): Promise<{ doc: CloudSaveDoc; snapshot: ManagerSnapshot } | null> {
  if (!cloudSavesEnabled()) return null;
  const ref = doc(getFirebaseFirestore(), "saves", uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) return null;
  const data = snap.data() as CloudSaveDoc;
  if (typeof data.blob !== "string" || typeof data.updatedAt !== "string") {
    return null;
  }
  const snapshot = parseCloudBlob(data, uid);
  if (!snapshot) return null;
  return { doc: data, snapshot };
}

export async function writeCloudSave(
  uid: string,
  snapshot: ManagerSnapshot,
  opts?: { migratedFromLocal?: boolean },
): Promise<void> {
  if (!cloudSavesEnabled()) return;
  if (snapshot.uid !== uid) {
    throw new Error("uid del snapshot no coincide con la sesión");
  }
  const payload: CloudSaveDoc = {
    version: snapshot.version,
    engineVersion: ENGINE_VERSION,
    blob: JSON.stringify(snapshot),
    updatedAt: snapshot.updatedAt,
    ...(opts?.migratedFromLocal ? { migratedFromLocal: true } : {}),
  };
  await setDoc(doc(getFirebaseFirestore(), "saves", uid), payload, { merge: true });
}

type PendingWrite = {
  uid: string;
  snapshot: ManagerSnapshot;
  migratedFromLocal?: boolean;
};

let pending: PendingWrite | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let flushPromise: Promise<void> | null = null;
let listenersBound = false;

export type CloudSyncListener = (state: {
  status: "idle" | "pending" | "saving" | "saved" | "error";
  error?: string;
}) => void;

const syncListeners = new Set<CloudSyncListener>();

export function subscribeCloudSync(listener: CloudSyncListener): () => void {
  syncListeners.add(listener);
  return () => {
    syncListeners.delete(listener);
  };
}

function emitSync(
  status: "idle" | "pending" | "saving" | "saved" | "error",
  error?: string,
): void {
  for (const listener of syncListeners) {
    listener(error ? { status, error } : { status });
  }
}

function ensureLifecycleFlush(): void {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;
  const flush = () => {
    void flushCloudPersist();
  };
  window.addEventListener("online", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  window.addEventListener("pagehide", flush);
}

/** Queue a debounced cloud write (local persist should already have run). */
export function scheduleCloudPersist(
  uid: string,
  snapshot: ManagerSnapshot,
  opts?: { migratedFromLocal?: boolean; debounceMs?: number },
): void {
  if (!cloudSavesEnabled()) return;
  ensureLifecycleFlush();
  pending = {
    uid,
    snapshot,
    ...(opts?.migratedFromLocal ? { migratedFromLocal: true } : {}),
  };
  emitSync("pending");
  if (timer) clearTimeout(timer);
  const delay = opts?.debounceMs ?? CLOUD_SAVE_DEBOUNCE_MS;
  timer = setTimeout(() => {
    void flushCloudPersist();
  }, delay);
}

/** Flush any pending cloud write immediately. */
export async function flushCloudPersist(): Promise<void> {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (flushPromise) return flushPromise;
  const job = pending;
  pending = null;
  if (!job) return;

  emitSync("saving");
  flushPromise = (async () => {
    try {
      await writeCloudSave(job.uid, job.snapshot, {
        ...(job.migratedFromLocal ? { migratedFromLocal: true } : {}),
      });
      emitSync("saved");
    } catch (e) {
      // Keep last pending so a later commit / online event can retry.
      pending = job;
      const message =
        e instanceof Error ? e.message : "No se pudo guardar en la nube";
      emitSync("error", message);
    } finally {
      flushPromise = null;
    }
  })();
  return flushPromise;
}
