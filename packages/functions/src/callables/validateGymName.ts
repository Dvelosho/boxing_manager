/**
 * Optional server check for gym names (denylist + normalize).
 * Client already validates; this mirrors the rule for cloud rename paths.
 */
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { validateGymName as validateName } from "@boxing-manager/sim-core/moderation";

export type ValidateGymNameResponse = {
  ok: boolean;
  name?: string;
  nameNormalized?: string;
  reason?: string;
};

export const validateGymNameCallable = onCall(
  { region: "us-central1" },
  async (request): Promise<ValidateGymNameResponse> => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Debes iniciar sesión.");
    }
    const raw =
      typeof request.data?.name === "string" ? request.data.name : "";
    const result = validateName(raw);
    if (!result.ok) {
      return { ok: false, reason: result.reason };
    }
    return {
      ok: true,
      name: result.name,
      nameNormalized: result.nameNormalized,
    };
  },
);
