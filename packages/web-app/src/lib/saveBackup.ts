/**
 * Export / import of the manager snapshot as JSON backup.
 */
import type { ManagerSnapshot } from "../data/types";

export type ImportBackupResult =
  | { ok: true; snapshot: ManagerSnapshot }
  | { ok: false; reason: string };

/** Validate a parsed JSON value as a ManagerSnapshot for the current uid. */
export function parseManagerBackup(
  raw: unknown,
  expectedUid: string,
): ImportBackupResult {
  if (raw == null || typeof raw !== "object") {
    return { ok: false, reason: "El archivo no es un JSON de partida válido." };
  }
  const data = raw as Record<string, unknown>;
  if (data.version !== 1) {
    return {
      ok: false,
      reason: "Esta copia de seguridad no es compatible (versión distinta).",
    };
  }
  if (typeof data.uid !== "string" || !data.uid) {
    return { ok: false, reason: "Falta el identificador de usuario en la copia." };
  }
  if (data.uid !== expectedUid) {
    return {
      ok: false,
      reason:
        "Esta copia pertenece a otra cuenta. Inicia sesión con esa cuenta para importarla.",
    };
  }
  if (typeof data.updatedAt !== "string") {
    return { ok: false, reason: "La copia no tiene fecha de actualización." };
  }
  return { ok: true, snapshot: data as unknown as ManagerSnapshot };
}

/** Filename for a downloaded backup. */
export function backupFilename(uid: string, now = new Date()): string {
  const day = now.toISOString().slice(0, 10);
  const short = uid.slice(0, 8);
  return `mochero-partida-${short}-${day}.json`;
}

/** Trigger a browser download of the snapshot JSON. */
export function downloadManagerBackup(snapshot: ManagerSnapshot): void {
  const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = backupFilename(snapshot.uid);
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
