import { getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";

const DEFAULT_PROJECT_ID = "boxingmanager-9334e";

/** Idempotent Admin init for Cloud Functions and local tests. */
export function ensureAdminApp(): void {
  if (getApps().length > 0) return;

  const projectId =
    process.env.GCLOUD_PROJECT ||
    process.env.GCP_PROJECT ||
    process.env.FIREBASE_PROJECT_ID ||
    DEFAULT_PROJECT_ID;

  initializeApp({ projectId });
}

export function getDb(): Firestore {
  ensureAdminApp();
  return getFirestore();
}
