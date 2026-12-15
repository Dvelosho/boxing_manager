/**
 * Firebase app + Auth (Email/Password + Google). Analytics intentionally omitted in v1.
 */
import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  type Auth,
} from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
};

/**
 * Normalize a Vite/Firebase env value.
 * GitHub Actions secrets are sometimes pasted as whole `.env` lines
 * (`VITE_FIREBASE_API_KEY=AIza…`); strip that accidental prefix.
 */
export function sanitizeFirebaseEnvValue(
  raw: string | undefined,
  envName: string,
): string | undefined {
  if (raw == null) return undefined;
  let value = raw.trim();
  if (!value) return undefined;

  const exactPrefix = `${envName}=`;
  if (value.startsWith(exactPrefix)) {
    value = value.slice(exactPrefix.length).trim();
  } else if (/^VITE_FIREBASE_[A-Z0-9_]+=/.test(value)) {
    value = value.slice(value.indexOf("=") + 1).trim();
  }

  return value || undefined;
}

function looksLikeApiKey(value: string): boolean {
  return /^AIza[0-9A-Za-z_-]{20,}$/.test(value);
}

function looksLikeAuthDomain(value: string): boolean {
  return (
    !value.includes("://") &&
    !value.includes("=") &&
    !value.includes("/") &&
    value.includes(".")
  );
}

function readConfig(): FirebaseWebConfig | null {
  const apiKey = sanitizeFirebaseEnvValue(
    import.meta.env.VITE_FIREBASE_API_KEY,
    "VITE_FIREBASE_API_KEY",
  );
  const authDomain = sanitizeFirebaseEnvValue(
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    "VITE_FIREBASE_AUTH_DOMAIN",
  );
  const projectId = sanitizeFirebaseEnvValue(
    import.meta.env.VITE_FIREBASE_PROJECT_ID,
    "VITE_FIREBASE_PROJECT_ID",
  );
  const storageBucket = sanitizeFirebaseEnvValue(
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
    "VITE_FIREBASE_STORAGE_BUCKET",
  );
  const messagingSenderId = sanitizeFirebaseEnvValue(
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    "VITE_FIREBASE_MESSAGING_SENDER_ID",
  );
  const appId = sanitizeFirebaseEnvValue(
    import.meta.env.VITE_FIREBASE_APP_ID,
    "VITE_FIREBASE_APP_ID",
  );

  if (
    !apiKey ||
    !authDomain ||
    !projectId ||
    !storageBucket ||
    !messagingSenderId ||
    !appId
  ) {
    return null;
  }

  // Reject clearly broken values so the UI shows "Firebase no configurado"
  // instead of a cryptic auth/api-key-not-valid from Identity Toolkit.
  if (!looksLikeApiKey(apiKey) || !looksLikeAuthDomain(authDomain)) {
    return null;
  }

  return {
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  };
}

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

export function isFirebaseConfigured(): boolean {
  return readConfig() !== null;
}

export function getFirebaseApp(): FirebaseApp {
  if (app) return app;
  const config = readConfig();
  if (!config) {
    throw new Error(
      "Firebase no configurado. Copia packages/web-app/.env.example a .env y completa VITE_FIREBASE_*.",
    );
  }
  app = getApps().length ? getApps()[0]! : initializeApp(config);
  return app;
}

export function getFirebaseAuth(): Auth {
  if (auth) return auth;
  auth = getAuth(getFirebaseApp());
  return auth;
}

/** Firestore client (same app as Auth). Used for private `saves/{uid}`. */
export function getFirebaseFirestore(): Firestore {
  if (db) return db;
  db = getFirestore(getFirebaseApp());
  return db;
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
googleProvider.addScope("profile");
googleProvider.addScope("email");
