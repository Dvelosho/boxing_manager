/**
 * Denormalized public gym profile (`gyms/{gymId}`).
 * Owner writes cosmetics + featured boxers; fame/likes are server-only.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  where,
  type DocumentData,
} from "firebase/firestore";
import { validateGymName } from "@boxing-manager/sim-core/moderation";
import {
  featuredBoxers,
  type SocialGymBoxer,
  type SocialGymLogo,
  type SocialGymProfile,
} from "@boxing-manager/sim-core/social";
import type { ManagerBoxer, ManagerGym } from "../data/types";
import { cloudSavesEnabled } from "./cloudSave";
import { getFirebaseFirestore } from "./firebase";

export const PUBLIC_GYM_HUB_LIMIT = 40;
export const PUBLIC_FEATURED_BOXERS = 6;

export type PublicGymDoc = {
  ownerUid: string;
  name: string;
  mark: string;
  palette: SocialGymLogo | null;
  logoUrl: string | null;
  fame: number;
  likesTotal: number;
  featuredBoxers: SocialGymBoxer[];
  weightClassesPresent: string[];
  updatedAt: string;
  nameNormalized: string;
  moderated?: string | null;
  likeFameDate?: string | null;
  likeFameToday?: number;
};

export function publicGymsEnabled(): boolean {
  return cloudSavesEnabled();
}

function markFromName(name: string): string {
  const trimmed = name.trim();
  return trimmed ? trimmed.charAt(0).toUpperCase() : "?";
}

function paletteFromGym(gym: ManagerGym): SocialGymLogo | null {
  const layers = gym.logo?.layers;
  if (!layers) return null;
  const primary = layers[0]?.color?.trim() || "#1f2937";
  const secondary = layers[1]?.color?.trim() || "#f8fafc";
  return {
    paletteId: "owner",
    mark: markFromName(gym.name),
    primary,
    secondary,
  };
}

function boxerToSocial(b: ManagerBoxer): SocialGymBoxer {
  return {
    id: b.id,
    name: b.name,
    nickname: b.nickname ?? "",
    weightClass: b.weightClass,
    popularity: b.popularity ?? 0,
    wins: b.wins ?? 0,
    losses: b.losses ?? 0,
    draws: b.draws ?? 0,
  };
}

/** Build the owner-writable slice of a public gym doc (no fame/likes). */
export function buildPublicGymCosmetic(input: {
  uid: string;
  gym: ManagerGym;
  boxers: readonly ManagerBoxer[];
  updatedAt?: string;
}): Omit<
  PublicGymDoc,
  "fame" | "likesTotal" | "likeFameDate" | "likeFameToday"
> {
  const validated = validateGymName(input.gym.name);
  if (!validated.ok) {
    throw new Error(validated.reason);
  }
  const roster = input.boxers.filter((b) => !b.isRival && !b.isOnboardingDemo);
  const featured = featuredBoxers(
    roster.map(boxerToSocial),
    PUBLIC_FEATURED_BOXERS,
  );
  const weightClassesPresent = [
    ...new Set(roster.map((b) => b.weightClass).filter(Boolean)),
  ].sort();
  const mark = markFromName(validated.name);
  const palette = paletteFromGym({ ...input.gym, name: validated.name });
  return {
    ownerUid: input.uid,
    name: validated.name,
    mark,
    palette,
    logoUrl: input.gym.logoUrl ?? null,
    featuredBoxers: featured,
    weightClassesPresent,
    updatedAt: input.updatedAt ?? new Date().toISOString(),
    nameNormalized: validated.nameNormalized,
    moderated: null,
  };
}

export function publicGymDocToProfile(
  gymId: string,
  data: PublicGymDoc | DocumentData,
): SocialGymProfile {
  const palette =
    data.palette &&
    typeof data.palette === "object" &&
    typeof (data.palette as SocialGymLogo).primary === "string"
      ? (data.palette as SocialGymLogo)
      : null;
  const boxers = Array.isArray(data.featuredBoxers)
    ? (data.featuredBoxers as SocialGymBoxer[])
    : [];
  return {
    id: gymId,
    name: typeof data.name === "string" ? data.name : "Gym",
    kind: "player",
    ownerPlayerId: typeof data.ownerUid === "string" ? data.ownerUid : null,
    logo: palette,
    logoUrl: typeof data.logoUrl === "string" ? data.logoUrl : null,
    fame: typeof data.fame === "number" ? data.fame : 0,
    likesReceived: typeof data.likesTotal === "number" ? data.likesTotal : 0,
    boxers,
  };
}

/** Create or merge cosmetic fields; preserve server fame/likes on update. */
export async function publishPublicGym(input: {
  uid: string;
  gym: ManagerGym;
  boxers: readonly ManagerBoxer[];
}): Promise<void> {
  if (!publicGymsEnabled()) return;
  const cosmetic = buildPublicGymCosmetic(input);
  const ref = doc(getFirebaseFirestore(), "gyms", input.gym.id);
  const existing = await getDoc(ref);
  if (!existing.exists()) {
    await setDoc(ref, {
      ...cosmetic,
      fame: 0,
      likesTotal: 0,
    });
    return;
  }
  const prev = existing.data();
  if (prev.ownerUid !== input.uid) {
    throw new Error("Este gym público pertenece a otra cuenta");
  }
  await setDoc(
    ref,
    {
      name: cosmetic.name,
      mark: cosmetic.mark,
      palette: cosmetic.palette,
      logoUrl: cosmetic.logoUrl,
      featuredBoxers: cosmetic.featuredBoxers,
      weightClassesPresent: cosmetic.weightClassesPresent,
      updatedAt: cosmetic.updatedAt,
      nameNormalized: cosmetic.nameNormalized,
    },
    { merge: true },
  );
}

export async function fetchPublicGym(
  gymId: string,
): Promise<SocialGymProfile | null> {
  if (!publicGymsEnabled()) return null;
  const snap = await getDoc(doc(getFirebaseFirestore(), "gyms", gymId));
  if (!snap.exists()) return null;
  const data = snap.data();
  if (data.moderated === "hidden") return null;
  return publicGymDocToProfile(snap.id, data);
}

/** Hub listing: highest fame first (hidden moderated docs skipped client-side). */
export async function listPublicGyms(
  max = PUBLIC_GYM_HUB_LIMIT,
): Promise<SocialGymProfile[]> {
  if (!publicGymsEnabled()) return [];
  const q = query(
    collection(getFirebaseFirestore(), "gyms"),
    orderBy("fame", "desc"),
    limit(max),
  );
  const snap = await getDocs(q);
  const out: SocialGymProfile[] = [];
  for (const d of snap.docs) {
    const data = d.data();
    if (data.moderated === "hidden") continue;
    out.push(publicGymDocToProfile(d.id, data));
  }
  return out;
}

export async function findOwnedPublicGymId(
  uid: string,
): Promise<string | null> {
  if (!publicGymsEnabled()) return null;
  const q = query(
    collection(getFirebaseFirestore(), "gyms"),
    where("ownerUid", "==", uid),
    limit(1),
  );
  const snap = await getDocs(q);
  return snap.docs[0]?.id ?? null;
}

/* ---- debounced publish (mirrors cloud save) ---- */

const PUBLIC_GYM_DEBOUNCE_MS = 2500;

type PendingPublish = {
  uid: string;
  gym: ManagerGym;
  boxers: ManagerBoxer[];
};

let pendingPublish: PendingPublish | null = null;
let publishTimer: ReturnType<typeof setTimeout> | null = null;
let publishPromise: Promise<void> | null = null;

export function schedulePublicGymPublish(
  uid: string,
  gym: ManagerGym,
  boxers: readonly ManagerBoxer[],
  opts?: { debounceMs?: number },
): void {
  if (!publicGymsEnabled()) return;
  pendingPublish = {
    uid,
    gym,
    boxers: boxers.filter((b) => !b.isRival && !b.isOnboardingDemo),
  };
  if (publishTimer) clearTimeout(publishTimer);
  publishTimer = setTimeout(() => {
    void flushPublicGymPublish();
  }, opts?.debounceMs ?? PUBLIC_GYM_DEBOUNCE_MS);
}

export async function flushPublicGymPublish(): Promise<void> {
  if (publishTimer) {
    clearTimeout(publishTimer);
    publishTimer = null;
  }
  if (publishPromise) return publishPromise;
  const job = pendingPublish;
  pendingPublish = null;
  if (!job) return;
  publishPromise = (async () => {
    try {
      await publishPublicGym(job);
    } catch {
      pendingPublish = job;
    } finally {
      publishPromise = null;
    }
  })();
  return publishPromise;
}
