/**
 * Lobby chat for fighters in an event. Cloud: Firestore.
 * Offline / demo: localStorage so the UI still works.
 */
import {
  addDoc,
  collection,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  type Unsubscribe,
} from "firebase/firestore";
import { cloudSavesEnabled } from "./cloudSave";
import { getFirebaseFirestore } from "./firebase";

export type LobbyChatMessage = {
  id: string;
  uid: string;
  name: string;
  text: string;
  createdAt: number;
};

const MAX_TEXT = 200;
const localListeners = new Map<string, Set<(messages: LobbyChatMessage[]) => void>>();

function notifyLocal(lobbyId: string): void {
  const messages = readLocal(lobbyId);
  for (const cb of localListeners.get(lobbyId) ?? []) cb(messages);
}

function localKey(lobbyId: string): string {
  return `bm.lobbyChat.${lobbyId}`;
}

function readLocal(lobbyId: string): LobbyChatMessage[] {
  try {
    const raw = window.localStorage.getItem(localKey(lobbyId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LobbyChatMessage[]) : [];
  } catch {
    return [];
  }
}

function writeLocal(lobbyId: string, messages: LobbyChatMessage[]): void {
  try {
    window.localStorage.setItem(localKey(lobbyId), JSON.stringify(messages.slice(-80)));
  } catch {
    /* ignore quota */
  }
}

export function sanitizeChatText(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
}

export function subscribeLobbyChat(
  lobbyId: string,
  onMessages: (messages: LobbyChatMessage[]) => void,
): Unsubscribe {
  if (!cloudSavesEnabled()) {
    onMessages(readLocal(lobbyId));
    const set = localListeners.get(lobbyId) ?? new Set();
    set.add(onMessages);
    localListeners.set(lobbyId, set);
    const onStorage = (e: StorageEvent) => {
      if (e.key === localKey(lobbyId)) onMessages(readLocal(lobbyId));
    };
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("storage", onStorage);
      set.delete(onMessages);
    };
  }
  const db = getFirebaseFirestore();
  const q = query(
    collection(db, "eventLobbies", lobbyId, "messages"),
    orderBy("createdAt", "asc"),
  );
  return onSnapshot(q, (snap) => {
    onMessages(
      snap.docs.map((d) => {
        const data = d.data();
        const created =
          data.createdAt && typeof data.createdAt.toMillis === "function"
            ? data.createdAt.toMillis()
            : Date.now();
        return {
          id: d.id,
          uid: String(data.uid ?? ""),
          name: String(data.name ?? "Peleador"),
          text: String(data.text ?? ""),
          createdAt: created,
        };
      }),
    );
  });
}

export async function sendLobbyChat(input: {
  lobbyId: string;
  uid: string;
  name: string;
  text: string;
}): Promise<void> {
  const text = sanitizeChatText(input.text);
  if (!text) return;
  if (!cloudSavesEnabled()) {
    const next = [
      ...readLocal(input.lobbyId),
      {
        id: `local-${Date.now()}`,
        uid: input.uid,
        name: input.name,
        text,
        createdAt: Date.now(),
      },
    ];
    writeLocal(input.lobbyId, next);
    notifyLocal(input.lobbyId);
    return;
  }
  const db = getFirebaseFirestore();
  await addDoc(collection(db, "eventLobbies", input.lobbyId, "messages"), {
    uid: input.uid,
    name: input.name.slice(0, 48),
    text,
    createdAt: serverTimestamp(),
  });
}
