import { useEffect, useState } from "react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useManagerStore } from "../../stores/managerStore";
import { hasSeenIntro, INTRO_STATE_EVENT } from "../../utils/introPrefs";

type Props = {
  /** When true, require a gym; otherwise redirect to gym onboarding. */
  requireGym?: boolean;
};

export function ProtectedRoute({ requireGym = true }: Props) {
  const { user, loading, configured } = useAuth();
  const gym = useManagerStore((s) => s.gym);
  const hydrated = useManagerStore((s) => s.hydrated);
  const saveConflict = useManagerStore((s) => s.saveConflict);
  const freeBoxerUsed = useManagerStore((s) => s.freeBoxerUsed());
  const onboarding = useManagerStore((s) => s.onboarding);
  const location = useLocation();
  const [, setIntroTick] = useState(0);

  useEffect(() => {
    const onIntro = () => setIntroTick((n) => n + 1);
    window.addEventListener(INTRO_STATE_EVENT, onIntro);
    return () => window.removeEventListener(INTRO_STATE_EVENT, onIntro);
  }, []);

  if (!configured) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4">
        <h1 className="font-display text-2xl text-brand">Mochero Boxing Manager</h1>
        <p className="mt-3 text-sm text-[var(--color-muted)]">
          Falta configurar Firebase. Copia{" "}
          <code className="text-white">packages/web-app/.env.example</code> a{" "}
          <code className="text-white">.env</code> con las claves{" "}
          <code className="text-white">VITE_FIREBASE_*</code>.
        </p>
      </div>
    );
  }

  if (loading || (user && !hydrated)) {
    return (
      <div
        className="mx-auto flex min-h-dvh max-w-lg flex-col items-center justify-center gap-3 px-4"
        role="status"
        aria-live="polite"
        data-testid="auth-loading"
      >
        <p className="font-display text-lg tracking-wide text-brand">
          Mochero Boxing Manager
        </p>
        {!saveConflict && (
          <div
            className="h-8 w-8 animate-spin rounded-full border-2 border-white/20 border-t-brand"
            aria-hidden
          />
        )}
        <p className="text-sm font-semibold text-white">
          {saveConflict
            ? "Hay dos partidas distintas…"
            : "Cargando sesión…"}
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (requireGym && !gym) {
    return <Navigate to="/gimnasio/nuevo" replace />;
  }

  function nextOnboardingPath(): string {
    if (freeBoxerUsed) return "/";
    if (!onboarding.demoFightDone) return "/onboarding/pelea";
    if (!hasSeenIntro(user?.uid)) return "/";
    if (!onboarding.logoDone) return "/gimnasio/logo";
    return "/boxeadores/nuevo?primer=1";
  }

  // After creating the gym, leave the name form and continue the first-run steps.
  if (!requireGym && gym && location.pathname.startsWith("/gimnasio/nuevo")) {
    return <Navigate to={nextOnboardingPath()} replace />;
  }

  if (requireGym && gym && !freeBoxerUsed) {
    const next = nextOnboardingPath();
    const path = location.pathname;
    const onStep =
      path.startsWith("/onboarding") ||
      path.startsWith("/gimnasio/logo") ||
      path.startsWith("/boxeadores/nuevo");
    if (!onStep && next !== path) {
      return <Navigate to={next} replace />;
    }
    if (
      path.startsWith("/boxeadores/nuevo") &&
      (!onboarding.demoFightDone || !onboarding.logoDone)
    ) {
      return <Navigate to={next} replace />;
    }
  }

  return <Outlet />;
}
