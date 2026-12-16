/**
 * enrollDailyEvent — join Valor band for today's velada until 20:00 Chile;
 * after that, enroll into tomorrow's dayKey.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import {
  DAILY_EVENT_REGISTRATION_CLOSE_TIME,
  serverClockHm,
} from "@boxing-manager/sim-core/serverTime";
import { getDb } from "../lib/admin.js";
import {
  bandKeyFor,
  bandPath,
  bandValorBounds,
  dailyEventConfigOrThrow,
  enrollmentDayKeyForDaily,
  entrantPath,
  PLAYABLE_WEIGHT_CLASS,
  validateEnrollRequest,
  type DailyEntrantDoc,
  type DailyFighterSnapshot,
} from "../lib/dailyEventLogic.js";
import { closeBandInFirestore } from "../lib/dailyEventOps.js";
import { ensureMetaServer } from "../lib/engineMeta.js";

export type EnrollDailyEventRequest = {
  gymId: string;
  boxerId: string;
  fighter: DailyFighterSnapshot;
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

export const enrollDailyEvent = onCall(
  { region: "us-central1" },
  async (request): Promise<EnrollDailyEventResponse> => {
    if (!request.auth?.uid) {
      throw new HttpsError(
        "unauthenticated",
        "Debes iniciar sesión para inscribirte.",
      );
    }
    const uid = request.auth.uid;
    const data = (request.data ?? {}) as Partial<EnrollDailyEventRequest>;
    const gymId = typeof data.gymId === "string" ? data.gymId.trim() : "";
    const boxerId =
      typeof data.boxerId === "string" ? data.boxerId.trim() : "";
    const fighter = data.fighter as DailyFighterSnapshot | undefined;

    const now = new Date();
    const nowHm = serverClockHm(now);
    const config = dailyEventConfigOrThrow();
    const invalid = validateEnrollRequest({
      gymId,
      boxerId,
      fighter,
      nowHm,
      config,
    });
    if (invalid) {
      throw new HttpsError("failed-precondition", invalid);
    }

    const db = getDb();
    await ensureMetaServer(db);

    const gymSnap = await db.doc(`gyms/${gymId}`).get();
    if (gymSnap.exists && gymSnap.data()?.ownerUid !== uid) {
      throw new HttpsError("permission-denied", "Ese gym no te pertenece.");
    }

    const closeHm =
      config.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME;
    const dayKey = enrollmentDayKeyForDaily(now, closeHm);
    const valor = fighter!.valor;
    const { bandMin, bandMax } = bandValorBounds(
      valor,
      config.valorBandWidth ?? 10,
    );
    const bandKey = bandKeyFor(PLAYABLE_WEIGHT_CLASS, bandMin);
    const bandRef = db.doc(bandPath(dayKey, bandKey));
    const entrantRef = db.doc(entrantPath(dayKey, bandKey, gymId));

    const entrantDoc: DailyEntrantDoc = {
      uid,
      gymId,
      boxerId,
      valorSnapshot: valor,
      enrolledAt: now.toISOString(),
      fighter: fighter!,
    };

    let entrantCount = 0;
    let status = "open";

    await db.runTransaction(async (tx) => {
      const bandSnap = await tx.get(bandRef);
      const entrantSnap = await tx.get(entrantRef);

      if (entrantSnap.exists) {
        throw new HttpsError(
          "already-exists",
          "Tu gym ya está inscrito en esta banda hoy",
        );
      }

      if (bandSnap.exists) {
        const st = bandSnap.data()?.status;
        if (st && st !== "open") {
          throw new HttpsError(
            "failed-precondition",
            "La inscripción de esta banda ya cerró",
          );
        }
        entrantCount =
          typeof bandSnap.data()?.entrantCount === "number"
            ? bandSnap.data()!.entrantCount
            : 0;
      }

      if (entrantCount >= config.maxEntrants) {
        throw new HttpsError("resource-exhausted", "El cupo está completo");
      }

      const nextCount = entrantCount + 1;
      tx.set(
        bandRef,
        {
          status: "open",
          weightClass: PLAYABLE_WEIGHT_CLASS,
          valorBandMin: bandMin,
          valorBandMax: bandMax,
          configId: config.id,
          dayKey,
          entrantCount: nextCount,
          maxEntrants: config.maxEntrants,
          updatedAt: now.toISOString(),
          ...(bandSnap.exists
            ? {}
            : {
                createdAt: now.toISOString(),
                registrationCloseTime:
                  config.registrationCloseTime ?? "20:00",
                eventStartTime: config.eventStartTime ?? "22:00",
              }),
        },
        { merge: true },
      );
      tx.set(entrantRef, entrantDoc);
      entrantCount = nextCount;
      status = "open";
    });

    let closedEarly = false;
    if (entrantCount >= config.maxEntrants) {
      const closed = await closeBandInFirestore(db, dayKey, bandKey);
      closedEarly = closed.closed;
      if (closedEarly) status = "closed";
    }

    return {
      dayKey,
      bandKey,
      valorBandMin: bandMin,
      valorBandMax: bandMax,
      entrantCount,
      maxEntrants: config.maxEntrants,
      status,
      closedEarly,
    };
  },
);
