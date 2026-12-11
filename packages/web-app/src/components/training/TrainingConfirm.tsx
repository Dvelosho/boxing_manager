import {
  trainingConfig,
  type PlanCostBreakdown,
} from "@boxing-manager/sim-core/training";
import { formatMoney, percentText } from "../../data/economyLabels";
import { Button } from "../common/Button";
import { Modal } from "../common/Modal";

type Props = {
  open: boolean;
  boxerName: string;
  /** Day being trained or scheduled ("Hoy · jue 10 dic"). */
  when?: string;
  days: number;
  sessions: number;
  breakdown: PlanCostBreakdown;
  cash: number;
  /** Open sponsor offers / renewals that expire before the plan ends. */
  expiring: { offers: number; renewals: number };
  /** Fatigue / overtraining warning for the day, if any. */
  fatigueWarning?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
};

function Row({
  label,
  amount,
  testId,
  className = "",
}: {
  label: string;
  amount: string;
  testId?: string;
  className?: string;
}) {
  return (
    <li
      className={`flex items-baseline justify-between gap-3 ${className}`}
      data-testid={testId}
    >
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{amount}</span>
    </li>
  );
}

function expiringText({ offers, renewals }: Props["expiring"]): string | null {
  const parts: string[] = [];
  if (offers > 0) {
    parts.push(
      `${offers} ${offers === 1 ? "oferta de patrocinio vence" : "ofertas de patrocinio vencen"}`,
    );
  }
  if (renewals > 0) {
    parts.push(
      `${renewals} ${renewals === 1 ? "renovación vence" : "renovaciones vencen"}`,
    );
  }
  if (parts.length === 0) return null;
  return `Durante estos días ${parts.join(" y ")} sin responder. Revisa el correo antes de avanzar.`;
}

/** Last check before running the plan: what it costs and who pays. */
export function TrainingConfirm({
  open,
  boxerName,
  when,
  days,
  sessions,
  breakdown,
  cash,
  expiring,
  fatigueWarning = null,
  onConfirm,
  onCancel,
}: Props) {
  const { lines, gross, discount, net } = breakdown;
  const warning = expiringText(expiring);
  return (
    <Modal open={open} title="Guardar entrenamiento" onClose={onCancel}>
      <div className="flex flex-col gap-3" data-testid="training-confirm">
        <p className="text-sm">
          {boxerName} · {when ?? `${days} ${days === 1 ? "día" : "días"}`} · {sessions}{" "}
          {sessions === 1 ? "sesión" : "sesiones"}
        </p>
        <ul className="flex flex-col gap-1 rounded-md border border-white/10 bg-white/5 p-3 text-sm">
          {lines.map((l) => (
            <Row
              key={l.type}
              label={`${trainingConfig.sessions[l.type]?.label ?? l.type} × ${l.count}`}
              amount={formatMoney(l.subtotal)}
              testId={`confirm-line-${l.type}`}
            />
          ))}
          {lines.length > 1 && (
            <Row
              label="Subtotal"
              amount={formatMoney(gross)}
              className="border-t border-white/10 pt-1 text-[var(--color-muted)]"
            />
          )}
          {discount && (
            <Row
              label={`${discount.label} paga el ${percentText(discount.pct)}`}
              amount={`−${formatMoney(discount.amount)}`}
              className="text-green-300"
              testId="confirm-discount"
            />
          )}
          <Row
            label="Total"
            amount={net > 0 ? formatMoney(net) : "Gratis"}
            className={`font-display text-base ${lines.length > 0 ? "border-t border-white/10 pt-1" : ""}`}
            testId="confirm-total"
          />
        </ul>
        {lines.length === 0 && (
          <p className="text-xs text-[var(--color-muted)]">
            Solo sesiones gratis: no se descuenta nada de la caja.
          </p>
        )}
        {net > 0 && (
          <p
            className="text-xs text-[var(--color-muted)]"
            data-testid="confirm-cash-after"
          >
            En caja quedan {formatMoney(cash - net)}.
          </p>
        )}
        {fatigueWarning && (
          <p
            className="rounded-md border border-orange-400/50 bg-orange-500/10 p-2 text-xs"
            data-testid="confirm-fatigue"
          >
            {fatigueWarning}
          </p>
        )}
        {warning && (
          <p
            className="rounded-md border border-amber-400/50 bg-amber-400/10 p-2 text-xs"
            data-testid="confirm-expiring"
          >
            {warning}
          </p>
        )}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            onClick={onCancel}
            data-testid="confirm-training-cancel"
          >
            Cancelar
          </Button>
          <Button onClick={onConfirm} data-testid="confirm-training-accept">
            Confirmar
          </Button>
        </div>
      </div>
    </Modal>
  );
}
