/**
 * claimDailyReward — idempotent claim of velada prize mail (cash + fame).
 * Returns amounts for the client to apply to the local/cloud save blob.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getDb } from "../lib/admin.js";
import {
  rewardPath,
  type DailyRewardDoc,
} from "../lib/dailyEventLogic.js";

export type ClaimDailyRewardRequest = {
  rewardId: string;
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

export const claimDailyReward = onCall(
  { region: "us-central1" },
  async (request): Promise<ClaimDailyRewardResponse> => {
    if (!request.auth?.uid) {
      throw new HttpsError(
        "unauthenticated",
        "Debes iniciar sesión para reclamar el premio.",
      );
    }
    const uid = request.auth.uid;
    const rewardId =
      typeof request.data?.rewardId === "string"
        ? request.data.rewardId.trim()
        : "";
    if (!rewardId || rewardId.length > 160) {
      throw new HttpsError("invalid-argument", "Premio inválido");
    }

    const db = getDb();
    const ref = db.doc(rewardPath(uid, rewardId));

    return db.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists) {
        throw new HttpsError("not-found", "Premio no encontrado");
      }
      const data = snap.data() as DailyRewardDoc;
      if (data.status === "claimed") {
        return {
          rewardId,
          cash: data.cash,
          fame: data.fame,
          alreadyClaimed: true,
          dayKey: data.dayKey,
          bandKey: data.bandKey,
          boxerId: data.boxerId,
        };
      }
      const claimedAt = new Date().toISOString();
      tx.update(ref, { status: "claimed", claimedAt });
      return {
        rewardId,
        cash: data.cash,
        fame: data.fame,
        alreadyClaimed: false,
        dayKey: data.dayKey,
        bandKey: data.bandKey,
        boxerId: data.boxerId,
      };
    });
  },
);
