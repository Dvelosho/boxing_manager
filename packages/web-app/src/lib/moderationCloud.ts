/**
 * Cloud moderation: reportGym + optional server name validation.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import {
  moderationConfig,
  reportReasonLabel,
  validateGymName,
  type GymNameValidation,
} from "@boxing-manager/sim-core/moderation";
import { cloudSavesEnabled } from "./cloudSave";
import { getFirebaseApp } from "./firebase";

export function moderationCloudEnabled(): boolean {
  return cloudSavesEnabled();
}

export type ReportGymResponse = {
  reportId: string;
  dayKey: string;
  alreadyReported: boolean;
};

export async function reportGymCallable(input: {
  targetGymId: string;
  reason: string;
  note?: string;
}): Promise<ReportGymResponse> {
  const functions = getFunctions(getFirebaseApp(), "us-central1");
  const callable = httpsCallable<typeof input, ReportGymResponse>(
    functions,
    "reportGym",
  );
  const res = await callable(input);
  return res.data;
}

export async function validateGymNameRemote(
  name: string,
): Promise<GymNameValidation> {
  if (!moderationCloudEnabled()) {
    return validateGymName(name);
  }
  try {
    const functions = getFunctions(getFirebaseApp(), "us-central1");
    const callable = httpsCallable<
      { name: string },
      { ok: boolean; name?: string; nameNormalized?: string; reason?: string }
    >(functions, "validateGymNameCallable");
    const res = await callable({ name });
    if (!res.data.ok) {
      return {
        ok: false,
        reason: res.data.reason ?? "Nombre no permitido",
      };
    }
    return {
      ok: true,
      name: res.data.name ?? name.trim(),
      nameNormalized: res.data.nameNormalized ?? name.trim().toLowerCase(),
    };
  } catch {
    // Fall back to local denylist if Functions are unreachable.
    return validateGymName(name);
  }
}

export function reportGymErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "message" in err) {
    const message = String((err as { message?: string }).message ?? "");
    if (message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return "No se pudo enviar el reporte";
}

export const REPORT_REASONS = moderationConfig.reports.reasons.map((id) => ({
  id,
  label: reportReasonLabel(id),
}));
