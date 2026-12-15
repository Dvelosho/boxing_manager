import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useManagerStore } from "../../stores/managerStore";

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
  const location = useLocation();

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

  // After creating the gym, bounce off onboarding — straight to first boxer when
  // the free roster slot is still open (Tutorial v2), otherwise home.
  if (!requireGym && gym && location.pathname.startsWith("/gimnasio")) {
    return (
      <Navigate
        to={freeBoxerUsed ? "/" : "/boxeadores/nuevo?primer=1"}
        replace
      />
    );
  }

  return <Outlet />;
}
