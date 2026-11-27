import type { GymAlert } from "@boxing-manager/sim-core/gym";
import { gymAlertText, gymAlertTitle } from "../../data/gymLabels";

/** Debt, penalty and departure warnings; renders nothing when all is fine. */
export function GymAlerts({
  alerts,
  testId = "gym-alerts",
}: {
  alerts: readonly GymAlert[];
  testId?: string;
}) {
  if (alerts.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2" data-testid={testId} role="status">
      {alerts.map((a) => (
        <li
          key={a.kind === "salida" ? `salida-${a.boxerId}` : a.kind}
          className={`rounded-md border p-3 text-sm ${
            a.kind === "aviso-deuda" || (a.kind === "salida" && a.weeksLeft === null)
              ? "border-amber-400/50 bg-amber-400/10"
              : "border-red-400/60 bg-red-500/15"
          }`}
          data-testid={`alert-${a.kind}`}
        >
          <p className="font-semibold">{gymAlertTitle(a)}</p>
          <p className="mt-0.5 text-xs text-white/80">{gymAlertText(a)}</p>
        </li>
      ))}
    </ul>
  );
}
