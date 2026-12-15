/**
 * likeGym — 1 like per (fromGym → toGym) per America/Santiago day.
 * Writes likes/** and bumps gyms/{to}.likesTotal / fame (server only).
 */
import { FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getDb } from "../lib/admin.js";
import {
  applyLikeToPublicGym,
  dayKeyForLike,
  likeTargetPath,
  validateLikeGymIds,
  type LikeGymRequest,
  type LikeGymSuccess,
} from "../lib/likeGymLogic.js";

export const likeGym = onCall(
  { region: "us-central1" },
  async (request): Promise<LikeGymSuccess> => {
    if (!request.auth?.uid) {
      throw new HttpsError(
        "unauthenticated",
        "Debes iniciar sesión para dar likes.",
      );
    }
    const uid = request.auth.uid;
    const data = (request.data ?? {}) as Partial<LikeGymRequest>;
    const fromGymId =
      typeof data.fromGymId === "string" ? data.fromGymId.trim() : "";
    const toGymId =
      typeof data.toGymId === "string" ? data.toGymId.trim() : "";

    const invalid = validateLikeGymIds({ fromGymId, toGymId });
    if (invalid) {
      throw new HttpsError("invalid-argument", invalid);
    }

    const db = getDb();
    const fromRef = db.doc(`gyms/${fromGymId}`);
    const toRef = db.doc(`gyms/${toGymId}`);
    const dayKey = dayKeyForLike(new Date());
    const likeRef = db.doc(likeTargetPath(dayKey, fromGymId, toGymId));

    try {
      return await db.runTransaction(async (tx) => {
        const fromSnap = await tx.get(fromRef);
        const toSnap = await tx.get(toRef);
        const likeSnap = await tx.get(likeRef);

        if (!fromSnap.exists) {
          throw new HttpsError(
            "failed-precondition",
            "Publica tu gym antes de dar likes.",
          );
        }
        const fromData = fromSnap.data()!;
        if (fromData.ownerUid !== uid) {
          throw new HttpsError(
            "permission-denied",
            "Ese gym no te pertenece.",
          );
        }

        if (!toSnap.exists) {
          throw new HttpsError("not-found", "Gym destino no encontrado");
        }
        const toData = toSnap.data()!;
        if (toData.moderated === "hidden") {
          throw new HttpsError("not-found", "Gym destino no encontrado");
        }

        if (likeSnap.exists) {
          throw new HttpsError(
            "already-exists",
            "Ya diste like a este gym hoy",
          );
        }

        const credited = applyLikeToPublicGym({
          dayKey,
          fame: typeof toData.fame === "number" ? toData.fame : 0,
          likesTotal:
            typeof toData.likesTotal === "number" ? toData.likesTotal : 0,
          likeFameDate:
            typeof toData.likeFameDate === "string"
              ? toData.likeFameDate
              : null,
          likeFameToday:
            typeof toData.likeFameToday === "number"
              ? toData.likeFameToday
              : 0,
        });

        tx.set(likeRef, {
          fromUid: uid,
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.update(toRef, {
          fame: credited.fame,
          likesTotal: credited.likesTotal,
          likeFameDate: credited.likeFameDate,
          likeFameToday: credited.likeFameToday,
          updatedAt: new Date().toISOString(),
        });

        return {
          dayKey,
          fameGranted: credited.fameGranted,
          likesTotal: credited.likesTotal,
          targetFame: credited.fame,
        };
      });
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      throw new HttpsError(
        "internal",
        e instanceof Error ? e.message : "No se pudo registrar el like",
      );
    }
  },
);
