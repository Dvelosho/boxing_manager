/**
 * Pure helpers to pick between local and cloud manager snapshots.
 */
import type { ManagerSnapshot } from "../data/types";

/** Ask the player when both sides look like real progress and clocks diverge. */
export const SAVE_CONFLICT_THRESHOLD_MS = 5 * 60 * 1000;

export type SaveConflict = {
  local: ManagerSnapshot;
  cloud: ManagerSnapshot;
};

export type SaveResolveResult =
  | {
      kind: "pick";
      snapshot: ManagerSnapshot;
      /** Write the chosen snapshot to Firestore. */
      upload: boolean;
      migratedFromLocal?: boolean;
    }
  | { kind: "conflict"; conflict: SaveConflict };

/** True when the player has not created a gym yet (rivals-only seed). */
export function isEmptyProgress(snapshot: ManagerSnapshot): boolean {
  return snapshot.gym == null;
}

function ts(iso: string | undefined): number {
  if (!iso) return 0;
  const n = Date.parse(iso);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Decide which snapshot wins after login.
 * - Solo local → pick local and upload (`migratedFromLocal` if there is a gym).
 * - Solo cloud → pick cloud.
 * - Ambos con progreso y |ΔupdatedAt| ≥ 5 min → conflicto (UI).
 * - Si no, gana el `updatedAt` más reciente.
 */
export function resolveSaveSources(
  local: ManagerSnapshot,
  cloud: ManagerSnapshot | null,
): SaveResolveResult {
  if (!cloud) {
    const hasGym = !isEmptyProgress(local);
    return {
      kind: "pick",
      snapshot: local,
      upload: true,
      ...(hasGym ? { migratedFromLocal: true } : {}),
    };
  }

  const localEmpty = isEmptyProgress(local);
  const cloudEmpty = isEmptyProgress(cloud);

  if (localEmpty && !cloudEmpty) {
    return { kind: "pick", snapshot: cloud, upload: false };
  }
  if (!localEmpty && cloudEmpty) {
    return {
      kind: "pick",
      snapshot: local,
      upload: true,
      migratedFromLocal: true,
    };
  }
  if (localEmpty && cloudEmpty) {
    return { kind: "pick", snapshot: local, upload: true };
  }

  const localMs = ts(local.updatedAt);
  const cloudMs = ts(cloud.updatedAt);
  const delta = Math.abs(localMs - cloudMs);

  if (delta >= SAVE_CONFLICT_THRESHOLD_MS) {
    return { kind: "conflict", conflict: { local, cloud } };
  }

  if (cloudMs > localMs) {
    return { kind: "pick", snapshot: cloud, upload: false };
  }
  return { kind: "pick", snapshot: local, upload: true };
}
