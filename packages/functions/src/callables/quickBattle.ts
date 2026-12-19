/**
 * Quick battle callables: lobby queue, match, prep plans, heartbeat.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import type { QuickFighterSnapshot } from "@boxing-manager/sim-core/quickBattle";
import { getDb } from "../lib/admin.js";
import {
  cancelQuickBattle,
  challengeQuickBattle,
  finishQuickBattleView,
  heartbeatQuickBattle,
  joinQuickQueue,
  leaveQuickQueue,
  saveQuickPlan,
  tickQuickBattle,
  type QuickQueueDoc,
} from "../lib/quickBattleOps.js";

function requireUid(uid: string | undefined): string {
  if (!uid) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
  }
  return uid;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function parseFighter(raw: unknown): QuickFighterSnapshot | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const primaries = data.primaries as Record<string, unknown> | undefined;
  if (
    typeof data.boxerId !== "string" ||
    typeof data.name !== "string" ||
    typeof data.weightClass !== "string" ||
    !primaries ||
    typeof primaries.fuerza !== "number" ||
    typeof primaries.agilidad !== "number" ||
    typeof primaries.vitalidad !== "number"
  ) {
    return null;
  }
  return {
    boxerId: data.boxerId.slice(0, 64),
    name: data.name.slice(0, 48),
    nickname: typeof data.nickname === "string" ? data.nickname.slice(0, 32) : "",
    weightClass: data.weightClass.slice(0, 24),
    primaries: {
      fuerza: primaries.fuerza,
      agilidad: primaries.agilidad,
      vitalidad: primaries.vitalidad,
    },
    style: typeof data.style === "string" ? data.style.slice(0, 32) : "",
    skills:
      data.skills && typeof data.skills === "object"
        ? (data.skills as Record<string, number>)
        : {},
    combosSkill: typeof data.combosSkill === "number" ? data.combosSkill : 0,
    learnedCombos: Array.isArray(data.learnedCombos)
      ? data.learnedCombos.filter((id): id is string => typeof id === "string").slice(0, 24)
      : [],
    learnedGuards: Array.isArray(data.learnedGuards)
      ? data.learnedGuards.filter((id): id is string => typeof id === "string").slice(0, 8)
      : ["alta"],
    ...(typeof data.reachCm === "number" ? { reachCm: data.reachCm } : {}),
  };
}

function parseEntry(uid: string, data: Record<string, unknown>, now: number): QuickQueueDoc {
  const fighter = parseFighter(data.fighter);
  const gymId = text(data.gymId, 80);
  const boxerId = text(data.boxerId, 64);
  const weightClass = text(data.weightClass, 24);
  if (!fighter || !gymId || !boxerId || !weightClass) {
    throw new HttpsError("invalid-argument", "Faltan datos del boxeador.");
  }
  if (fighter.boxerId !== boxerId || fighter.weightClass !== weightClass) {
    throw new HttpsError("invalid-argument", "El boxeador no coincide.");
  }
  return {
    uid,
    gymId,
    gymName: text(data.gymName, 48) || "Gimnasio",
    boxerId,
    name: text(data.name, 48) || fighter.name,
    nickname: text(data.nickname, 32),
    weightClass,
    fighter,
    heartbeatAt: now,
    createdAt: now,
  };
}

async function assertGymOwner(uid: string, gymId: string): Promise<void> {
  const snap = await getDb().doc(`gyms/${gymId}`).get();
  if (snap.exists && snap.data()?.ownerUid !== uid) {
    throw new HttpsError("permission-denied", "Ese gym no te pertenece.");
  }
}

function fail(err: unknown): never {
  const message = err instanceof Error ? err.message : "No se pudo completar.";
  throw new HttpsError("failed-precondition", message);
}

export const quickBattleJoin = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const now = Date.now();
  const entry = parseEntry(uid, (request.data ?? {}) as Record<string, unknown>, now);
  await assertGymOwner(uid, entry.gymId);
  const battle = await joinQuickQueue(getDb(), entry, now);
  return { battle };
});

export const quickBattleLeave = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await leaveQuickQueue(getDb(), uid);
  return { ok: true };
});

export const quickBattleChallenge = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const now = Date.now();
  const data = (request.data ?? {}) as Record<string, unknown>;
  const targetUid = text(data.targetUid, 128);
  if (!targetUid) {
    throw new HttpsError("invalid-argument", "Falta el rival.");
  }
  const entry = parseEntry(uid, data, now);
  await assertGymOwner(uid, entry.gymId);
  try {
    const battle = await challengeQuickBattle(getDb(), {
      challenger: entry,
      targetUid,
      now,
    });
    return { battle };
  } catch (err) {
    fail(err);
  }
});

export const quickBattleHeartbeat = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const battle = await heartbeatQuickBattle(getDb(), uid, Date.now());
  return { battle };
});

export const quickBattleTick = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const battle = await tickQuickBattle(getDb(), uid, Date.now());
  return { battle };
});

export const quickBattleDraft = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const data = (request.data ?? {}) as Record<string, unknown>;
  try {
    const battle = await saveQuickPlan(getDb(), uid, data.plans, false, Date.now());
    return { battle };
  } catch (err) {
    fail(err);
  }
});

export const quickBattleReady = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  const data = (request.data ?? {}) as Record<string, unknown>;
  try {
    const battle = await saveQuickPlan(getDb(), uid, data.plans, true, Date.now());
    return { battle };
  } catch (err) {
    fail(err);
  }
});

export const quickBattleCancel = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  try {
    const battle = await cancelQuickBattle(getDb(), uid, Date.now());
    return { battle };
  } catch (err) {
    fail(err);
  }
});

export const quickBattleClear = onCall({ region: "us-central1" }, async (request) => {
  const uid = requireUid(request.auth?.uid);
  await finishQuickBattleView(getDb(), uid, Date.now());
  return { ok: true };
});
