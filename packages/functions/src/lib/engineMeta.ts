import {
  FieldValue,
  type Firestore,
  type Timestamp,
} from "firebase-admin/firestore";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";

export const META_SERVER_PATH = "meta/server";

export type MetaServerDoc = {
  engineVersionMin: number;
  maintenance?: boolean;
  updatedAt?: FieldValue | Timestamp;
};

/**
 * Ensure `meta/server` exists with the current sim-core ENGINE_VERSION as minimum.
 * Idempotent: does not lower an existing engineVersionMin.
 */
export async function ensureMetaServer(db: Firestore): Promise<{
  engineVersionMin: number;
  maintenance: boolean;
}> {
  const ref = db.doc(META_SERVER_PATH);
  const snap = await ref.get();

  if (!snap.exists) {
    await ref.set({
      engineVersionMin: ENGINE_VERSION,
      maintenance: false,
      updatedAt: FieldValue.serverTimestamp(),
    });
    return { engineVersionMin: ENGINE_VERSION, maintenance: false };
  }

  const data = snap.data() as MetaServerDoc | undefined;
  const currentMin =
    typeof data?.engineVersionMin === "number" &&
    Number.isInteger(data.engineVersionMin)
      ? data.engineVersionMin
      : 1;

  if (currentMin < ENGINE_VERSION) {
    await ref.set(
      {
        engineVersionMin: ENGINE_VERSION,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
    return {
      engineVersionMin: ENGINE_VERSION,
      maintenance: data?.maintenance === true,
    };
  }

  return {
    engineVersionMin: currentMin,
    maintenance: data?.maintenance === true,
  };
}

export function cloudEngineVersion(): number {
  return ENGINE_VERSION;
}
