/**
 * reportGym — queue a report for manual review (Admin Console).
 * Rate limit: 1 report per (reporter, target) per Santiago day;
 * max moderationConfig.reports.maxPerDay per reporter/day.
 */
import { FieldValue } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getDb } from "../lib/admin.js";
import {
  dayKeyForReports,
  maxReportsPerDay,
  reportDocId,
  reportRateLimitPath,
  validateReportGymRequest,
  type ReportGymRequest,
} from "../lib/reportGymLogic.js";

export type ReportGymResponse = {
  reportId: string;
  dayKey: string;
  alreadyReported: boolean;
};

export const reportGym = onCall(
  { region: "us-central1" },
  async (request): Promise<ReportGymResponse> => {
    if (!request.auth?.uid) {
      throw new HttpsError(
        "unauthenticated",
        "Debes iniciar sesión para reportar.",
      );
    }
    const uid = request.auth.uid;
    const data = (request.data ?? {}) as Partial<ReportGymRequest>;
    const targetGymId =
      typeof data.targetGymId === "string" ? data.targetGymId.trim() : "";
    const reason = typeof data.reason === "string" ? data.reason.trim() : "";
    const note =
      typeof data.note === "string" ? data.note.trim().slice(0, 280) : "";

    const invalid = validateReportGymRequest(
      { targetGymId, reason, note },
      uid,
    );
    if (invalid) {
      throw new HttpsError("invalid-argument", invalid);
    }

    const db = getDb();
    const now = new Date();
    const dayKey = dayKeyForReports(now);
    const reportId = reportDocId({ dayKey, reporterUid: uid, targetGymId });
    const reportRef = db.doc(`reports/${reportId}`);
    const limitRef = db.doc(reportRateLimitPath(uid, dayKey));

    // Confirm target gym exists and is not self.
    const gymSnap = await db.doc(`gyms/${targetGymId}`).get();
    if (!gymSnap.exists) {
      throw new HttpsError("not-found", "Gym no encontrado");
    }
    if (gymSnap.data()?.ownerUid === uid) {
      throw new HttpsError(
        "failed-precondition",
        "No puedes reportar tu propio gym",
      );
    }

    return db.runTransaction(async (tx) => {
      const existing = await tx.get(reportRef);
      if (existing.exists) {
        return { reportId, dayKey, alreadyReported: true };
      }

      const limitSnap = await tx.get(limitRef);
      const used =
        typeof limitSnap.data()?.count === "number"
          ? (limitSnap.data()!.count as number)
          : 0;
      const max = maxReportsPerDay();
      if (used >= max) {
        throw new HttpsError(
          "resource-exhausted",
          `Límite de ${max} reportes por día alcanzado`,
        );
      }

      tx.set(reportRef, {
        reporterUid: uid,
        targetGymId,
        reason,
        note: note || null,
        dayKey,
        status: "open",
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.set(
        limitRef,
        {
          count: used + 1,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );

      return { reportId, dayKey, alreadyReported: false };
    });
  },
);
