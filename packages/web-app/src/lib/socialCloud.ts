/**
 * Cloud social: likeGym callable when Firebase is configured.
 * Demo / local builds keep using sim-core likes against NPC fill.
 */
import { getFunctions, httpsCallable } from "firebase/functions";
import { getFirebaseApp } from "./firebase";
import { cloudSavesEnabled } from "./cloudSave";

export type LikeGymCloudRequest = {
  toGymId: string;
  fromGymId: string;
};

export type LikeGymCloudResult = {
  dayKey: string;
  fameGranted: number;
  likesTotal: number;
  targetFame: number;
};

export function socialCloudEnabled(): boolean {
  return cloudSavesEnabled();
}

export async function likeGymCallable(
  input: LikeGymCloudRequest,
): Promise<LikeGymCloudResult> {
  const functions = getFunctions(getFirebaseApp(), "us-central1");
  const callable = httpsCallable<LikeGymCloudRequest, LikeGymCloudResult>(
    functions,
    "likeGym",
  );
  const res = await callable(input);
  return res.data;
}

export function likeGymCloudErrorMessage(err: unknown): string {
  if (err && typeof err === "object" && "code" in err) {
    const code = String((err as { code?: string }).code ?? "");
    const message = String((err as { message?: string }).message ?? "");
    if (code.includes("already-exists") || message.includes("Ya diste like")) {
      return "Ya diste like a este gym hoy";
    }
    if (code.includes("unauthenticated")) {
      return "Debes iniciar sesión para dar likes";
    }
    if (code.includes("not-found")) {
      return "Gym destino no encontrado";
    }
    if (code.includes("failed-precondition")) {
      return "Publica tu gym antes de dar likes";
    }
    if (message) return message;
  }
  if (err instanceof Error && err.message) return err.message;
  return "No se pudo enviar el like";
}
