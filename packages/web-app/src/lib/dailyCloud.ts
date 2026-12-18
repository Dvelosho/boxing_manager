/**
 * Cloud daily velada: enroll / claim / read bands when Firebase is on.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  where,
  type DocumentData,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import type {
  TournamentInstance,
  TournamentMatch,
} from "@boxing-manager/sim-core/events";
import { getDailyEventConfig } from "@boxing-manager/sim-core/events";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import { cloudSavesEnabled } from "./cloudSave";
import { getFirebaseApp, getFirebaseFirestore } from "./firebase";
import type { ManagerBoxer } from "../data/types";
import { defaultPlans } from "../data/fightSetup";

export type DailyFighterSnapshot = {
  boxerId: string;
  name: string;
  nickname: string;
  weightClass: string;
  valor: number;
  isNpc: boolean;
  primaries: { fuerza: number; agilidad: number; vitalidad: number };
  style: string;
  skills: Record<string, number>;
  combosSkill: number;
  learnedCombos: string[];
  learnedGuards: string[];
  reachCm?: number;
  plans: ReturnType<typeof defaultPlans>;
};

export type EnrollDailyEventResponse = {
  dayKey: string;
  bandKey: string;
  valorBandMin: number;
  valorBandMax: number;
  entrantCount: number;
  maxEntrants: number;
  status: string;
  closedEarly: boolean;
};

export type ClaimDailyRewardResponse = {
  rewardId: string;
  cash: number;
  fame: number;
  alreadyClaimed: boolean;
  dayKey: string;
  bandKey: string;
  boxerId: string;
};

export type DailyRewardItem = {
  id: string;
  dayKey: string;
  bandKey: string;
  boxerId: string;
  gymId: string;
  cash: number;
  fame: number;
  furthestRound: number;
  status: "pending" | "claimed";
};

export type CloudDailyBand = {
  dayKey: string;
  bandKey: string;
  status: string;
  valorBandMin: number;
  valorBandMax: number;
  entrantCount: number;
  maxEntrants: number;
  matches: TournamentMatch[];
  npcFill: DailyFighterSnapshot[];
  tournament: TournamentInstance | null;
};

export function dailyCloudEnabled(): boolean {
  return cloudSavesEnabled();
}

export function boxerToDailySnapshot(
  boxer: ManagerBoxer,
  valor: number,
): DailyFighterSnapshot {
  const config = getDailyEventConfig();
  const rounds = config?.rounds ?? 3;
  return {
    boxerId: boxer.id,
    name: boxer.name,
    nickname: boxer.nickname ?? "",
    weightClass: boxer.weightClass,
    valor,
    isNpc: false,
    primaries: {
      fuerza: boxer.fuerza,
      agilidad: boxer.agilidad,
      vitalidad: boxer.vitalidad,
    },
    style: boxer.style ?? "",
    skills: { ...boxer.skills },
    combosSkill: boxer.combosSkill ?? 0,
    learnedCombos: [...(boxer.learnedCombos ?? [])],
    learnedGuards: [...(boxer.learnedGuards ?? [])],
    ...(boxer.reachCm !== undefined ? { reachCm: boxer.reachCm } : {}),
    plans: defaultPlans(boxer, rounds),
  };
}

export async function enrollDailyEventCallable(input: {
  gymId: string;
  boxerId: string;
  fighter: DailyFighterSnapshot;
}): Promise<EnrollDailyEventResponse> {
  const functions = getFunctions(getFirebaseApp(), "us-central1");
  const callable = httpsCallable<
    typeof input,
    EnrollDailyEventResponse
  >(functions, "enrollDailyEvent");
  const res = await callable(input);
  return res.data;
}

export async function claimDailyRewardCallable(
  rewardId: string,
): Promise<ClaimDailyRewardResponse> {
  const functions = getFunctions(getFirebaseApp(), "us-central1");
  const callable = httpsCallable<{ rewardId: string }, ClaimDailyRewardResponse>(
    functions,
    "claimDailyReward",
  );
  const res = await callable({ rewardId });
  return res.data;
}

export function dailyCloudErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const message = String((err as { message?: string }).message ?? "");
    if (message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return "No se pudo completar la operación de la velada";
}

function bandToTournament(
  dayKey: string,
  bandKey: string,
  data: DocumentData,
): TournamentInstance {
  const config = getDailyEventConfig();
  return {
    id: `daily-${dayKey}-${bandKey}`,
    configId: config?.id ?? "evento_diario",
    status:
      data.status === "settled"
        ? "done"
        : data.status === "closed"
          ? "in_progress"
          : "open",
    openedOn: dayKey,
    registrationDeadline: dayKey,
    entrants: Array.isArray(data.entrantsSummary) ? data.entrantsSummary : [],
    matches: Array.isArray(data.matches) ? data.matches : [],
    dayKey,
    valorBandMin: data.valorBandMin,
    valorBandMax: data.valorBandMax,
  };
}

export async function fetchDailyBand(
  dayKey: string,
  bandKey: string,
): Promise<CloudDailyBand | null> {
  if (!dailyCloudEnabled()) return null;
  const snap = await getDoc(
    doc(getFirebaseFirestore(), "dailyEvents", dayKey, "bands", bandKey),
  );
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    dayKey,
    bandKey,
    status: String(data.status ?? "open"),
    valorBandMin: Number(data.valorBandMin ?? 0),
    valorBandMax: Number(data.valorBandMax ?? 0),
    entrantCount: Number(data.entrantCount ?? 0),
    maxEntrants: Number(data.maxEntrants ?? 8),
    matches: Array.isArray(data.matches) ? data.matches : [],
    npcFill: Array.isArray(data.npcFill) ? data.npcFill : [],
    tournament: bandToTournament(dayKey, bandKey, data),
  };
}

export async function fetchDailyEntrants(
  dayKey: string,
  bandKey: string,
): Promise<DailyFighterSnapshot[]> {
  if (!dailyCloudEnabled()) return [];
  const snap = await getDocs(
    collection(
      getFirebaseFirestore(),
      "dailyEvents",
      dayKey,
      "bands",
      bandKey,
      "entrants",
    ),
  );
  return snap.docs
    .map((d) => d.data().fighter as DailyFighterSnapshot | undefined)
    .filter((f): f is DailyFighterSnapshot => Boolean(f?.boxerId));
}

export async function fetchDailyFight(input: {
  dayKey: string;
  bandKey: string;
  fightId: string;
}): Promise<DocumentData | null> {
  if (!dailyCloudEnabled()) return null;
  const snap = await getDoc(
    doc(
      getFirebaseFirestore(),
      "dailyEvents",
      input.dayKey,
      "bands",
      input.bandKey,
      "fights",
      input.fightId,
    ),
  );
  return snap.exists() ? snap.data() : null;
}

export async function listPendingDailyRewards(
  uid: string,
): Promise<DailyRewardItem[]> {
  if (!dailyCloudEnabled()) return [];
  const q = query(
    collection(getFirebaseFirestore(), "rewards", uid, "items"),
    where("status", "==", "pending"),
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      dayKey: String(data.dayKey ?? ""),
      bandKey: String(data.bandKey ?? ""),
      boxerId: String(data.boxerId ?? ""),
      gymId: String(data.gymId ?? ""),
      cash: Number(data.cash ?? 0),
      fame: Number(data.fame ?? 0),
      furthestRound: Number(data.furthestRound ?? 0),
      status: "pending" as const,
    };
  });
}

export function playableDailyWeightClass(): string {
  return (
    getDailyEventConfig()?.weightClass ?? PLAYABLE_WEIGHT_CLASS
  );
}
