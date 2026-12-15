import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import { getFirebaseAuth, googleProvider, isFirebaseConfigured } from "../lib/firebase";
import { authErrorMessage } from "../lib/authErrors";
import { useManagerStore } from "../stores/managerStore";
import { SaveConflictModal } from "../components/auth/SaveConflictModal";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  configured: boolean;
  error: string | null;
  clearError: () => void;
  loginEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (
    email: string,
    password: string,
    displayName: string,
  ) => Promise<void>;
  loginGoogle: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

/** Local-only stub user when VITE_DEMO_AUTH=1 (screenshots / offline UI). */
function demoUser(): User {
  return {
    uid: "demo-uid",
    email: "demo@juegoboxeo.local",
    displayName: "Manager Demo",
    emailVerified: true,
    isAnonymous: false,
    metadata: {},
    providerData: [],
    refreshToken: "",
    tenantId: null,
    delete: async () => undefined,
    getIdToken: async () => "demo",
    getIdTokenResult: async () => ({}) as never,
    reload: async () => undefined,
    toJSON: () => ({}),
    phoneNumber: null,
    photoURL: null,
    providerId: "demo",
  } as User;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const demoAuth = import.meta.env.VITE_DEMO_AUTH === "1";
  const [user, setUser] = useState<User | null>(demoAuth ? demoUser() : null);
  const [loading, setLoading] = useState(!demoAuth);
  const [error, setError] = useState<string | null>(null);
  const configured = demoAuth || isFirebaseConfigured();
  const loadForUid = useManagerStore((s) => s.loadForUid);
  const hydrateForUid = useManagerStore((s) => s.hydrateForUid);
  const flushCloudSave = useManagerStore((s) => s.flushCloudSave);
  const clearManager = useManagerStore((s) => s.clear);

  useEffect(() => {
    if (demoAuth) {
      loadForUid("demo-uid");
      const store = useManagerStore.getState();
      if (!store.gym) {
        void store.setGym({
          name: "Gimnasio Centro",
          city: "Santiago",
          country: "Chile",
          logoUrl: "/sprites/icon-192.png",
        });
      }
      if (store.roster().length === 0) {
        store.addBoxer({
          name: "Sofía Vega",
          nickname: "La Relámpago",
          weightClass: "welter",
          fuerza: 45,
          agilidad: 50,
          vitalidad: 40,
          style: "estilista",
          learnedGuards: ["alta", "baja"],
          skills: { jab: 30, cross: 30 },
        });
      }
      setLoading(false);
      return;
    }
    if (!configured) {
      setLoading(false);
      return;
    }
    const auth = getFirebaseAuth();
    const unsub = onAuthStateChanged(auth, (next) => {
      setUser(next);
      if (next) {
        void hydrateForUid(next.uid).finally(() => setLoading(false));
      } else {
        clearManager();
        setLoading(false);
      }
    });
    return () => unsub();
  }, [configured, demoAuth, loadForUid, hydrateForUid, clearManager]);

  const clearError = useCallback(() => setError(null), []);

  const loginEmail = useCallback(async (email: string, password: string) => {
    if (demoAuth) {
      setUser(demoUser());
      return;
    }
    setError(null);
    try {
      await signInWithEmailAndPassword(getFirebaseAuth(), email, password);
    } catch (e) {
      setError(authErrorMessage(e));
      throw e;
    }
  }, [demoAuth]);

  const registerEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      if (demoAuth) {
        setUser(demoUser());
        return;
      }
      setError(null);
      try {
        const cred = await createUserWithEmailAndPassword(
          getFirebaseAuth(),
          email,
          password,
        );
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
      } catch (e) {
        setError(authErrorMessage(e));
        throw e;
      }
    },
    [demoAuth],
  );

  const loginGoogle = useCallback(async () => {
    if (demoAuth) {
      setUser(demoUser());
      return;
    }
    setError(null);
    try {
      await signInWithPopup(getFirebaseAuth(), googleProvider);
    } catch (e) {
      setError(authErrorMessage(e));
      throw e;
    }
  }, [demoAuth]);

  const logout = useCallback(async () => {
    setError(null);
    if (demoAuth) {
      setUser(null);
      clearManager();
      return;
    }
    try {
      await flushCloudSave();
    } catch {
      /* best-effort cloud flush before sign-out */
    }
    await signOut(getFirebaseAuth());
  }, [demoAuth, clearManager, flushCloudSave]);

  const value = useMemo(
    () => ({
      user,
      loading,
      configured,
      error,
      clearError,
      loginEmail,
      registerEmail,
      loginGoogle,
      logout,
    }),
    [
      user,
      loading,
      configured,
      error,
      clearError,
      loginEmail,
      registerEmail,
      loginGoogle,
      logout,
    ],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      <SaveConflictModal />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth debe usarse dentro de AuthProvider");
  }
  return ctx;
}
