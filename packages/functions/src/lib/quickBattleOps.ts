/**
 * Firestore writes for quick battle. Clients only read; Functions own the docs.
 */
import type { Firestore } from "firebase-admin/firestore";
import {
  QUICK_BATTLE_STALE_MS,
  advanceQuickBattle,
  createQuickBattle,
  parseQuickPlans,
  defaultQuickPlans,
  type QuickBattleDoc,
  type QuickBattleSide,
  type QuickFighterSnapshot,
} from "@boxing-manager/sim-core/quickBattle";
import type { RoundPlan } from "@boxing-manager/sim-core/types";

export const QUICK_QUEUE = "quickBattleQueue";
export const QUICK_BATTLES = "quickBattles";
export const QUICK_PLAYERS = "quickBattlePlayers";

export type QuickQueueDoc = {
  uid: string;
  gymId: string;
  gymName: string;
  boxerId: string;
  name: string;
  nickname: string;
  weightClass: string;
  fighter: QuickFighterSnapshot;
  heartbeatAt: number;
  createdAt: number;
};

export type QuickPlayerDoc = {
  battleId: string | null;
  updatedAt: number;
};

function queueRef(db: Firestore, uid: string) {
  return db.doc(`${QUICK_QUEUE}/${uid}`);
}

function battleRef(db: Firestore, id: string) {
  return db.doc(`${QUICK_BATTLES}/${id}`);
}

function playerRef(db: Firestore, uid: string) {
  return db.doc(`${QUICK_PLAYERS}/${uid}`);
}

function asBattle(data: FirebaseFirestore.DocumentData | undefined): QuickBattleDoc | null {
  if (!data || typeof data.id !== "string") return null;
  return data as QuickBattleDoc;
}

async function writeBattle(db: Firestore, battle: QuickBattleDoc): Promise<void> {
  await battleRef(db, battle.id).set(battle);
}

async function clearPlayerIfBattle(
  db: Firestore,
  uid: string,
  battleId: string,
  now: number,
): Promise<void> {
  const ref = playerRef(db, uid);
  const snap = await ref.get();
  if (snap.data()?.battleId === battleId) {
    await ref.set({ battleId: null, updatedAt: now } satisfies QuickPlayerDoc);
  }
}

export async function readActiveBattle(
  db: Firestore,
  uid: string,
  now: number,
): Promise<QuickBattleDoc | null> {
  const player = await playerRef(db, uid).get();
  const battleId = player.data()?.battleId;
  if (typeof battleId !== "string" || !battleId) return null;
  const snap = await battleRef(db, battleId).get();
  const battle = asBattle(snap.data());
  if (!battle) return null;
  const advanced = advanceQuickBattle(battle, now);
  if (advanced !== battle) await writeBattle(db, advanced);
  if (advanced.status === "cancelled") {
    await clearPlayerIfBattle(db, advanced.a.uid, advanced.id, now);
    await clearPlayerIfBattle(db, advanced.b.uid, advanced.id, now);
    return advanced;
  }
  return advanced;
}

export async function joinQuickQueue(
  db: Firestore,
  entry: QuickQueueDoc,
  now: number,
): Promise<QuickBattleDoc | null> {
  const active = await readActiveBattle(db, entry.uid, now);
  if (active && active.status !== "cancelled" && active.status !== "fight") {
    return active;
  }
  await queueRef(db, entry.uid).set({ ...entry, heartbeatAt: now });
  await playerRef(db, entry.uid).set({
    battleId: null,
    updatedAt: now,
  } satisfies QuickPlayerDoc);
  return null;
}

export async function leaveQuickQueue(
  db: Firestore,
  uid: string,
): Promise<void> {
  await queueRef(db, uid).delete();
}

export async function heartbeatQuickBattle(
  db: Firestore,
  uid: string,
  now: number,
): Promise<QuickBattleDoc | null> {
  const queue = await queueRef(db, uid).get();
  if (queue.exists) {
    await queueRef(db, uid).update({ heartbeatAt: now });
  }
  const battle = await readActiveBattle(db, uid, now);
  if (!battle || battle.status === "cancelled" || battle.status === "fight") {
    return battle;
  }
  const side = battle.a.uid === uid ? "a" : battle.b.uid === uid ? "b" : null;
  if (!side) return battle;
  const next: QuickBattleDoc = {
    ...battle,
    [side]: { ...battle[side], heartbeatAt: now },
  };
  const advanced = advanceQuickBattle(next, now);
  await writeBattle(db, advanced);
  if (advanced.status === "cancelled") {
    await clearPlayerIfBattle(db, advanced.a.uid, advanced.id, now);
    await clearPlayerIfBattle(db, advanced.b.uid, advanced.id, now);
  }
  return advanced;
}

function sideFromQueue(doc: QuickQueueDoc): Omit<
  QuickBattleSide,
  "plan" | "draft" | "ready" | "heartbeatAt"
> {
  return {
    uid: doc.uid,
    gymId: doc.gymId,
    gymName: doc.gymName,
    boxerId: doc.boxerId,
    name: doc.name,
    nickname: doc.nickname,
    weightClass: doc.weightClass,
    fighter: doc.fighter,
  };
}

export async function challengeQuickBattle(
  db: Firestore,
  input: {
    challenger: QuickQueueDoc;
    targetUid: string;
    now: number;
  },
): Promise<QuickBattleDoc> {
  const { challenger, targetUid, now } = input;
  if (challenger.uid === targetUid) {
    throw new Error("No puedes retarte a ti mismo.");
  }

  const battleId = `qb-${now.toString(36)}-${challenger.uid.slice(0, 6)}-${targetUid.slice(0, 6)}`;

  return db.runTransaction(async (tx) => {
    const targetSnap = await tx.get(queueRef(db, targetUid));
    const challengerQueue = await tx.get(queueRef(db, challenger.uid));
    const challengerPlayer = await tx.get(playerRef(db, challenger.uid));
    const targetPlayer = await tx.get(playerRef(db, targetUid));

    const busy = (snap: FirebaseFirestore.DocumentSnapshot) => {
      const id = snap.data()?.battleId;
      return typeof id === "string" && id.length > 0;
    };
    if (busy(challengerPlayer) || busy(targetPlayer)) {
      throw new Error("Uno de los dos ya está en una pelea.");
    }
    if (!targetSnap.exists) {
      throw new Error("Ese boxeador ya no está esperando.");
    }
    const target = targetSnap.data() as QuickQueueDoc;
    if (now - target.heartbeatAt > QUICK_BATTLE_STALE_MS) {
      throw new Error("Ese boxeador ya no está esperando.");
    }
    if (target.weightClass !== challenger.weightClass) {
      throw new Error("Solo se cruzan boxeadores de la misma categoría.");
    }

    const battle = createQuickBattle({
      id: battleId,
      now,
      weightClass: target.weightClass,
      waiter: sideFromQueue(target),
      challenger: sideFromQueue(challenger),
    });

    tx.delete(queueRef(db, targetUid));
    if (challengerQueue.exists) tx.delete(queueRef(db, challenger.uid));
    tx.set(battleRef(db, battle.id), battle);
    tx.set(playerRef(db, challenger.uid), {
      battleId: battle.id,
      updatedAt: now,
    } satisfies QuickPlayerDoc);
    tx.set(playerRef(db, targetUid), {
      battleId: battle.id,
      updatedAt: now,
    } satisfies QuickPlayerDoc);
    return battle;
  });
}

function withPlans(
  side: QuickBattleSide,
  raw: unknown,
  ready: boolean,
): QuickBattleSide {
  const fallback = defaultQuickPlans(
    side.fighter.style,
    side.fighter.learnedGuards[0] ?? "alta",
  );
  const plans = parseQuickPlans(raw, fallback) as RoundPlan[];
  return {
    ...side,
    draft: plans,
    plan: ready ? plans : side.plan,
    ready: ready ? true : side.ready,
  };
}

export async function saveQuickPlan(
  db: Firestore,
  uid: string,
  rawPlans: unknown,
  ready: boolean,
  now: number,
): Promise<QuickBattleDoc> {
  const battle = await readActiveBattle(db, uid, now);
  if (!battle || battle.status === "cancelled") {
    throw new Error("La pelea se canceló.");
  }
  if (battle.status !== "found" && battle.status !== "prep") {
    return battle;
  }
  const sideKey = battle.a.uid === uid ? "a" : battle.b.uid === uid ? "b" : null;
  if (!sideKey) throw new Error("No estás en esta pelea.");
  if (battle[sideKey].ready && ready) return battle;

  const next: QuickBattleDoc = {
    ...battle,
    [sideKey]: {
      ...withPlans(battle[sideKey], rawPlans, ready),
      heartbeatAt: now,
    },
  };
  const advanced = advanceQuickBattle(next, now);
  await writeBattle(db, advanced);
  return advanced;
}

export async function tickQuickBattle(
  db: Firestore,
  uid: string,
  now: number,
): Promise<QuickBattleDoc | null> {
  return heartbeatQuickBattle(db, uid, now);
}

export async function cancelQuickBattle(
  db: Firestore,
  uid: string,
  now: number,
): Promise<QuickBattleDoc | null> {
  const battle = await readActiveBattle(db, uid, now);
  if (!battle) return null;
  if (battle.status === "fight" || battle.status === "cancelled") return battle;
  if (battle.a.uid !== uid && battle.b.uid !== uid) {
    throw new Error("No estás en esta pelea.");
  }
  const cancelled: QuickBattleDoc = {
    ...battle,
    status: "cancelled",
    cancelReason: "left",
  };
  await writeBattle(db, cancelled);
  await clearPlayerIfBattle(db, battle.a.uid, battle.id, now);
  await clearPlayerIfBattle(db, battle.b.uid, battle.id, now);
  return cancelled;
}

export async function finishQuickBattleView(
  db: Firestore,
  uid: string,
  now: number,
): Promise<void> {
  const player = await playerRef(db, uid).get();
  const battleId = player.data()?.battleId;
  if (typeof battleId !== "string" || !battleId) return;
  const snap = await battleRef(db, battleId).get();
  const battle = asBattle(snap.data());
  if (!battle || battle.status === "fight" || battle.status === "cancelled") {
    await playerRef(db, uid).set({
      battleId: null,
      updatedAt: now,
    } satisfies QuickPlayerDoc);
  }
}
