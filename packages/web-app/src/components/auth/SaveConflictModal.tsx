import { useState } from "react";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

function formatWhen(iso: string): string {
  try {
    return new Date(iso).toLocaleString("es", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

/**
 * Shown when local and cloud saves both have a gym and diverge by ≥ 5 minutes.
 * Must pick one option — no dismiss without a choice.
 */
export function SaveConflictModal() {
  const conflict = useManagerStore((s) => s.saveConflict);
  const resolveSaveConflict = useManagerStore((s) => s.resolveSaveConflict);
  const [busy, setBusy] = useState<"local" | "cloud" | null>(null);

  if (!conflict) return null;

  const pick = async (choice: "local" | "cloud") => {
    if (busy) return;
    setBusy(choice);
    try {
      await resolveSaveConflict(choice);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="save-conflict-title"
      data-testid="save-conflict-modal"
    >
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col gap-4 rounded-t-2xl bg-[var(--color-surface)] p-4 sm:rounded-2xl">
        <h2 id="save-conflict-title" className="font-display text-lg text-white">
          ¿Qué partida usar?
        </h2>
        <p className="text-sm text-[var(--color-muted)]">
          Encontramos una partida en este dispositivo y otra en la nube con
          fechas distintas. Elige cuál conservar; la otra se sobrescribirá.
        </p>

        <div className="flex flex-col gap-2">
          <Button
            variant="primary"
            className="w-full !min-h-touch"
            disabled={busy !== null}
            onClick={() => void pick("cloud")}
            data-testid="save-conflict-cloud"
          >
            {busy === "cloud" ? "Cargando…" : "Usar la de la nube"}
          </Button>
          <p className="text-xs text-[var(--color-muted)]">
            Actualizada: {formatWhen(conflict.cloud.updatedAt)}
            {conflict.cloud.gym?.name ? ` · ${conflict.cloud.gym.name}` : ""}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <Button
            variant="secondary"
            className="w-full !min-h-touch"
            disabled={busy !== null}
            onClick={() => void pick("local")}
            data-testid="save-conflict-local"
          >
            {busy === "local" ? "Cargando…" : "Usar este dispositivo"}
          </Button>
          <p className="text-xs text-[var(--color-muted)]">
            Actualizada: {formatWhen(conflict.local.updatedAt)}
            {conflict.local.gym?.name ? ` · ${conflict.local.gym.name}` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
