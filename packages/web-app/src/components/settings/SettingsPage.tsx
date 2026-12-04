import { useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import {
  isMusicEnabled,
  isSoundsEnabled,
  setMusicEnabled,
  setSoundsEnabled,
} from "../../utils/audioPrefs";
import { Button } from "../common/Button";

type PrefToggleProps = {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  testId: string;
};

function PrefToggle({
  id,
  label,
  description,
  checked,
  onChange,
  testId,
}: PrefToggleProps) {
  return (
    <div
      className="flex items-center justify-between gap-4 rounded-md border border-white/10 bg-white/5 px-3 py-3"
      data-testid={testId}
    >
      <div className="min-w-0">
        <label htmlFor={id} className="font-display text-base text-white">
          {label}
        </label>
        <p className="mt-0.5 text-xs text-[var(--color-muted)]">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className={`relative h-8 w-14 shrink-0 rounded-full transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand ${
          checked ? "bg-brand" : "bg-white/20"
        }`}
        onClick={() => onChange(!checked)}
        data-testid={`${testId}-switch`}
      >
        <span
          className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition ${
            checked ? "left-7" : "left-1"
          }`}
          aria-hidden
        />
      </button>
    </div>
  );
}

/** Preferencias de audio (stubs) y cierre de sesión. */
export function SettingsPage() {
  const { logout } = useAuth();
  const [music, setMusic] = useState(isMusicEnabled);
  const [sounds, setSounds] = useState(isSoundsEnabled);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Game state is already persisted via managerStore.commit on each change;
      // logout clears the session and ProtectedRoute sends the user to /login.
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="settings-page">
      <header>
        <h1 className="font-display text-2xl">Configuración</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Preferencias de la app. El audio se conectará más adelante.
        </p>
      </header>

      <div className="flex flex-col gap-3">
        <PrefToggle
          id="pref-music"
          label="Música"
          description="Activar o desactivar la música de fondo"
          checked={music}
          testId="settings-music"
          onChange={(next) => {
            setMusicEnabled(next);
            setMusic(next);
          }}
        />
        <PrefToggle
          id="pref-sounds"
          label="Sonidos"
          description="Activar o desactivar los efectos de sonido"
          checked={sounds}
          testId="settings-sounds"
          onChange={(next) => {
            setSoundsEnabled(next);
            setSounds(next);
          }}
        />
      </div>

      <div className="mt-4 border-t border-white/10 pt-4">
        <Button
          variant="danger"
          className="w-full !min-h-touch"
          disabled={loggingOut}
          onClick={() => void handleLogout()}
          data-testid="settings-logout"
        >
          {loggingOut ? "Cerrando sesión…" : "Cerrar sesión"}
        </Button>
      </div>
    </section>
  );
}
