import { useState } from "react";
import { isNpcSocialGymId } from "@boxing-manager/sim-core/social";
import {
  moderationCloudEnabled,
  REPORT_REASONS,
  reportGymCallable,
  reportGymErrorMessage,
} from "../../lib/moderationCloud";
import { Button } from "../common/Button";

type Props = {
  targetGymId: string;
  isSelf: boolean;
};

/** Minimal report form for real public gyms (cloud only). */
export function ReportGymPanel({ targetGymId, isSelf }: Props) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(REPORT_REASONS[0]?.id ?? "otro");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);

  if (!moderationCloudEnabled()) return null;
  if (isSelf || isNpcSocialGymId(targetGymId)) return null;

  async function submit() {
    setBusy(true);
    setStatus(null);
    try {
      const res = await reportGymCallable({
        targetGymId,
        reason,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      setStatus(
        res.alreadyReported
          ? "Ya reportaste este gym hoy."
          : "Reporte enviado. Gracias.",
      );
      setOpen(false);
    } catch (e) {
      setStatus(reportGymErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4" data-testid="report-gym-panel">
      {!open ? (
        <Button
          variant="secondary"
          className="text-xs"
          onClick={() => setOpen(true)}
          data-testid="report-gym-open"
        >
          Reportar gym
        </Button>
      ) : (
        <div className="rounded-md border border-white/10 bg-black/20 p-3">
          <p className="text-sm font-semibold">Reportar este gym</p>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            La cola se revisa a mano. Máximo unos reportes por día.
          </p>
          <label className="mt-3 block text-xs text-[var(--color-muted)]">
            Motivo
            <select
              className="mt-1 min-h-touch w-full rounded-md border border-white/15 bg-black/30 px-2 text-sm"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              data-testid="report-gym-reason"
            >
              {REPORT_REASONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="mt-2 block text-xs text-[var(--color-muted)]">
            Nota (opcional)
            <textarea
              className="mt-1 w-full rounded-md border border-white/15 bg-black/30 px-2 py-1 text-sm"
              rows={2}
              maxLength={280}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              data-testid="report-gym-note"
            />
          </label>
          <div className="mt-3 flex gap-2">
            <Button
              className="text-xs"
              disabled={busy}
              onClick={() => void submit()}
              data-testid="report-gym-submit"
            >
              {busy ? "…" : "Enviar reporte"}
            </Button>
            <Button
              variant="secondary"
              className="text-xs"
              disabled={busy}
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
          </div>
        </div>
      )}
      {status && (
        <p
          className="mt-2 text-sm text-amber-200"
          role="status"
          data-testid="report-gym-status"
        >
          {status}
        </p>
      )}
    </div>
  );
}
