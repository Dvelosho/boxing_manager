import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../auth/AuthContext";
import { useManagerStore } from "../../stores/managerStore";
import { downloadManagerBackup } from "../../lib/saveBackup";
import { cloudSavesEnabled } from "../../lib/cloudSave";
import {
  getMusicVolume,
  getSoundsVolume,
  isMusicEnabled,
  isSoundsEnabled,
  setMusicEnabled,
  setMusicVolume,
  setSoundsEnabled,
  setSoundsVolume,
} from "../../utils/audioPrefs";
import { Button } from "../common/Button";
import { requestIntroReplay } from "../../utils/introPrefs";
import {
  isPixelDemoGraphicsEnabled,
  setPixelDemoGraphicsEnabled,
} from "../../utils/fightGraphicsPrefs";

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

/** Preferencias de audio, copia de seguridad y cierre de sesión. */
export function SettingsPage() {
  const { logout } = useAuth();
  const exportSnapshot = useManagerStore((s) => s.exportSnapshot);
  const importSnapshot = useManagerStore((s) => s.importSnapshot);
  const fileRef = useRef<HTMLInputElement>(null);
  const [music, setMusic] = useState(isMusicEnabled);
  const [sounds, setSounds] = useState(isSoundsEnabled);
  const [pixelDemo, setPixelDemo] = useState(isPixelDemoGraphicsEnabled);
  const [musicVolume, setMusicVolumeState] = useState(() =>
    Math.round(getMusicVolume() * 100),
  );
  const [soundsVolume, setSoundsVolumeState] = useState(() =>
    Math.round(getSoundsVolume() * 100),
  );
  const [loggingOut, setLoggingOut] = useState(false);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const handleExport = () => {
    setBackupError(null);
    const snap = exportSnapshot();
    if (!snap) {
      setBackupError("No hay partida para exportar.");
      return;
    }
    downloadManagerBackup(snap);
    setBackupMsg("Copia descargada.");
  };

  const handleImportFile = async (file: File | null) => {
    setBackupMsg(null);
    setBackupError(null);
    if (!file) return;
    try {
      const text = await file.text();
      const raw: unknown = JSON.parse(text);
      const result = importSnapshot(raw);
      if (!result.ok) {
        setBackupError(result.reason);
        return;
      }
      setBackupMsg("Partida importada. Se sincronizará con la nube.");
    } catch {
      setBackupError("No se pudo leer el archivo JSON.");
    }
  };

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="settings-page">
      <header>
        <h1 className="font-display text-2xl">Configuración</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Preferencias de la app y copia de seguridad de tu partida.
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
        <PrefToggle
          id="pref-pixel-demo"
          label="Gráficos pixel"
          description="Usa el demo de boxeador pixel en la pelea. Los dos boxeadores se ven del mismo color. Gancho, uppercut y esquiva usan el golpe o la guardia más cercanos."
          checked={pixelDemo}
          testId="settings-pixel-demo"
          onChange={(next) => {
            setPixelDemoGraphicsEnabled(next);
            setPixelDemo(next);
          }}
        />
        <label
          className="flex flex-col gap-2 rounded-md border border-white/10 bg-white/5 px-3 py-3"
          data-testid="settings-music-volume"
        >
          <span className="font-display text-base text-white">
            Volumen de la música
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={musicVolume}
            aria-label="Volumen de la música"
            data-testid="settings-music-volume-slider"
            onChange={(e) => {
              const next = Number(e.target.value);
              setMusicVolumeState(next);
              setMusicVolume(next / 100);
            }}
          />
        </label>
        <label
          className="flex flex-col gap-2 rounded-md border border-white/10 bg-white/5 px-3 py-3"
          data-testid="settings-sounds-volume"
        >
          <span className="font-display text-base text-white">
            Volumen de los sonidos
          </span>
          <input
            type="range"
            min={0}
            max={100}
            value={soundsVolume}
            aria-label="Volumen de los sonidos"
            data-testid="settings-sounds-volume-slider"
            onChange={(e) => {
              const next = Number(e.target.value);
              setSoundsVolumeState(next);
              setSoundsVolume(next / 100);
            }}
          />
        </label>
      </div>

      <div
        className="mt-2 flex flex-col gap-3 border-t border-white/10 pt-4"
        data-testid="settings-backup"
      >
        <h2 className="font-display text-lg text-white">Copia de seguridad</h2>
        <p className="text-sm text-[var(--color-muted)]">
          {cloudSavesEnabled()
            ? "Tu partida se guarda en este dispositivo y en la nube. Exporta un JSON por si cambias de teléfono o quieres un respaldo."
            : "Exporta o importa un JSON de tu partida. Con Firebase configurado también se sincroniza en la nube."}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="secondary"
            className="w-full !min-h-touch sm:flex-1"
            onClick={handleExport}
            data-testid="settings-export"
          >
            Exportar partida
          </Button>
          <Button
            variant="secondary"
            className="w-full !min-h-touch sm:flex-1"
            onClick={() => fileRef.current?.click()}
            data-testid="settings-import"
          >
            Importar partida
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            data-testid="settings-import-input"
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              void handleImportFile(file);
              e.target.value = "";
            }}
          />
        </div>
        {backupMsg && (
          <p className="text-sm text-emerald-300" data-testid="settings-backup-msg">
            {backupMsg}
          </p>
        )}
        {backupError && (
          <p className="text-sm text-red-300" data-testid="settings-backup-error">
            {backupError}
          </p>
        )}
      </div>

      <div className="mt-4 border-t border-white/10 pt-4" data-testid="settings-intro">
        <h2 className="font-display text-lg text-white">Introducción</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          El video se muestra una vez, después de la pelea de preparación y antes de crear el primer boxeador.
        </p>
        <Button
          variant="secondary"
          className="mt-2 w-full !min-h-touch"
          onClick={() => requestIntroReplay()}
          data-testid="settings-replay-intro"
        >
          Ver intro de nuevo
        </Button>
      </div>

      <div
        className="mt-4 border-t border-white/10 pt-4"
        data-testid="settings-privacy"
      >
        <h2 className="font-display text-lg text-white">Privacidad</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Cómo tratamos tu cuenta, la partida en la nube y el multijugador en la
          beta.
        </p>
        <Link
          to="/aviso-privacidad"
          className="mt-2 inline-flex min-h-touch items-center text-sm text-brand-light underline"
          data-testid="settings-privacy-link"
        >
          Ver aviso de privacidad
        </Link>
      </div>

      <div
        className="mt-4 border-t border-white/10 pt-4"
        data-testid="settings-credits"
      >
        <h2 className="font-display text-lg text-white">Agradecimientos</h2>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Sonidos y recursos de terceros usados en el juego.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-white/90">
          <li>
            Campana de pelea:{" "}
            <a
              href="https://freesound.org/people/friendlyjoe/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-brand-light underline"
              data-testid="settings-credits-friendlyjoe"
            >
              friendlyjoe
            </a>{" "}
            (Freesound)
          </li>
        </ul>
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
