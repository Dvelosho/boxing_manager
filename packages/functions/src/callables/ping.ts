import { onCall, HttpsError } from "firebase-functions/v2/https";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";

export type PingResponse = {
  ok: true;
  engineVersion: number;
  uid: string;
};

/** Minimal authenticated smoke callable for deploy / emulator checks. */
export const ping = onCall(
  { region: "us-central1" },
  async (request): Promise<PingResponse> => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
    }
    return {
      ok: true,
      engineVersion: ENGINE_VERSION,
      uid: request.auth.uid,
    };
  },
);
