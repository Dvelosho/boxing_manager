/**
 * Quick battle client: callables write, Firestore listeners read.
 */
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  QUICK_BATTLE_STALE_MS,
  type QuickBattleDoc,
  type QuickFighterSnapshot,
} from "@boxing-manager/sim-core/quickBattle";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import type { ManagerBoxer } from "../data/types";
import { cloudSavesEnabled } from "./cloudSave";
import { getFirebaseApp, getFirebaseFirestore } from "./firebase";

export type QuickQueueCard = {
  uid: string;
  gymId: string;
  gymName: string;
  boxerId: string;
  name: string;
  nickname: string;
  weightClass: string;
  heartbeatAt: number;
};

export type QuickBattleEntry = {
  gymId: string;
  gymName: string;
  boxerId: string;
  name: string;
  nickname: string;
  weightClass: string;
  fighter: QuickFighterSnapshot;
};

export function quickBattleEnabled(): boolean {
  return cloudSavesEnabled();
}

export function boxerToQuickFighter(boxer: ManagerBoxer): QuickFighterSnapshot {
  return {
    boxerId: boxer.id,
    name: boxer.name,
    nickname: boxer.nickname ?? "",
    weightClass: boxer.weightClass,
    primaries: {
      fuerza: boxer.fuerza,
      agilidad: boxer.agilidad,
      vitalidad: boxer.vitalidad,
    },
    style: boxer.style ?? "",
    skills: { ...(boxer.skills ?? {}) },
    combosSkill: boxer.combosSkill ?? 0,
    learnedCombos: [...(boxer.learnedCombos ?? [])],
    learnedGuards: [...(boxer.learnedGuards ?? ["alta"])],
    ...(boxer.reachCm !== undefined ? { reachCm: boxer.reachCm } : {}),
  };
}

function callable<Req, Res>(name: string) {
  const functions = getFunctions(getFirebaseApp(), "us-central1");
  return httpsCallable<Req, Res>(functions, name);
}

export async function joinQuickBattle(entry: QuickBattleEntry) {
  const res = await callable<QuickBattleEntry, { battle: QuickBattleDoc | null }>(
    "quickBattleJoin",
  )(entry);
  return res.data.battle;
}

export async function leaveQuickBattleQueue() {
  await callable<Record<string, never>, { ok: boolean }>("quickBattleLeave")({});
}

export async function challengeQuickBattle(
  entry: QuickBattleEntry & { targetUid: string },
) {
  const res = await callable<
    QuickBattleEntry & { targetUid: string },
    { battle: QuickBattleDoc }
  >("quickBattleChallenge")(entry);
  return res.data.battle;
}

export async function heartbeatQuickBattle() {
  const res = await callable<Record<string, never>, { battle: QuickBattleDoc | null }>(
    "quickBattleHeartbeat",
  )({});
  return res.data.battle;
}

export async function draftQuickBattle(plans: RoundPlan[]) {
  const res = await callable<{ plans: RoundPlan[] }, { battle: QuickBattleDoc }>(
    "quickBattleDraft",
  )({ plans });
  return res.data.battle;
}

export async function readyQuickBattle(plans: RoundPlan[]) {
  const res = await callable<{ plans: RoundPlan[] }, { battle: QuickBattleDoc }>(
    "quickBattleReady",
  )({ plans });
  return res.data.battle;
}

export async function cancelQuickBattle() {
  const res = await callable<Record<string, never>, { battle: QuickBattleDoc | null }>(
    "quickBattleCancel",
  )({});
  return res.data.battle;
}

export async function clearQuickBattle() {
  await callable<Record<string, never>, { ok: boolean }>("quickBattleClear")({});
}

export function listenQuickQueue(
  weightClass: string,
  onChange: (cards: QuickQueueCard[]) => void,
): () => void {
  const db = getFirebaseFirestore();
  const q = query(
    collection(db, "quickBattleQueue"),
    where("weightClass", "==", weightClass),
  );
  return onSnapshot(q, (snap) => {
    const now = Date.now();
    const cards: QuickQueueCard[] = [];
    for (const item of snap.docs) {
      const data = item.data();
      const heartbeatAt = Number(data.heartbeatAt ?? 0);
      if (now - heartbeatAt > QUICK_BATTLE_STALE_MS) continue;
      cards.push({
        uid: String(data.uid ?? item.id),
        gymId: String(data.gymId ?? ""),
        gymName: String(data.gymName ?? "Gimnasio"),
        boxerId: String(data.boxerId ?? ""),
        name: String(data.name ?? "Boxeador"),
        nickname: String(data.nickname ?? ""),
        weightClass: String(data.weightClass ?? weightClass),
        heartbeatAt,
      });
    }
    onChange(cards);
  });
}

export function listenQuickPlayer(
  uid: string,
  onChange: (battleId: string | null) => void,
): () => void {
  const db = getFirebaseFirestore();
  return onSnapshot(doc(db, "quickBattlePlayers", uid), (snap) => {
    const id = snap.data()?.battleId;
    onChange(typeof id === "string" && id ? id : null);
  });
}

export function listenQuickBattle(
  battleId: string,
  onChange: (battle: QuickBattleDoc | null) => void,
): () => void {
  const db = getFirebaseFirestore();
  return onSnapshot(doc(db, "quickBattles", battleId), (snap) => {
    onChange(snap.exists() ? (snap.data() as QuickBattleDoc) : null);
  });
}

export function plansFromConfirmed(
  plansByRound: Record<string, RoundPlan>,
  rounds: number,
): RoundPlan[] {
  const plans: RoundPlan[] = [];
  for (let i = 1; i <= rounds; i++) {
    const plan = plansByRound[String(i)];
    if (plan) plans.push(plan);
  }
  return plans;
}
