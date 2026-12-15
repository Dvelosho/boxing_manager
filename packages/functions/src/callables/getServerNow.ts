import { onCall, HttpsError } from "firebase-functions/v2/https";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import {
  SERVER_TIMEZONE,
  serverClockHm,
  serverDateIso,
} from "@boxing-manager/sim-core/serverTime";
import { getDb } from "../lib/admin.js";
import { ensureMetaServer } from "../lib/engineMeta.js";

export type ServerNowResponse = {
  nowIso: string;
  tz: typeof SERVER_TIMEZONE;
  dateIso: string;
  hm: string;
  engineVersion: number;
  engineVersionMin: number;
  maintenance: boolean;
};

/**
 * Authoritative server clock (America/Santiago) + engineVersion metadata.
 * Foundation stub used by later PRs for UI offset and velada gates.
 */
export const getServerNow = onCall(
  { region: "us-central1" },
  async (request): Promise<ServerNowResponse> => {
    if (!request.auth) {
      throw new HttpsError(
        "unauthenticated",
        "Debes iniciar sesión para consultar la hora del servidor.",
      );
    }

    const now = new Date();
    const meta = await ensureMetaServer(getDb());

    return {
      nowIso: now.toISOString(),
      tz: SERVER_TIMEZONE,
      dateIso: serverDateIso(now),
      hm: serverClockHm(now),
      engineVersion: ENGINE_VERSION,
      engineVersionMin: meta.engineVersionMin,
      maintenance: meta.maintenance === true,
    };
  },
);
