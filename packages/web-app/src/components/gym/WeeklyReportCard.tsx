import type { WeeklyReport } from "@boxing-manager/sim-core/gym";
import { formatMoney } from "../../data/economyLabels";
import { LEDGER_LABELS } from "../../data/gymLabels";
import { formatGameDate } from "../../data/trainingLabels";

function Amount({ n }: { n: number }) {
  return (
    <span className={`tabular-nums ${n < 0 ? "text-red-300" : "text-green-400"}`}>
      {n > 0 ? "+" : ""}
      {formatMoney(n)}
    </span>
  );
}

/** Income, expenses and balance of one weekly close. */
export function WeeklyReportCard({
  report,
  detailed = true,
  showWarnings = true,
}: {
  report: WeeklyReport;
  detailed?: boolean;
  /** Off in the mailbox, where debt and departure warnings arrive as their own mails. */
  showWarnings?: boolean;
}) {
  return (
    <article
      className="rounded-md border border-white/10 bg-white/5 p-3"
      data-testid="weekly-report"
    >
      <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
        Semana {formatGameDate(report.weekStart)} → {formatGameDate(report.weekEnd)}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="text-[10px] uppercase text-[var(--color-muted)]">Ingresos</p>
          <p className="font-display text-base text-green-400" data-testid="report-income">
            {formatMoney(report.income)}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-[var(--color-muted)]">Gastos</p>
          <p className="font-display text-base text-red-300" data-testid="report-expenses">
            {formatMoney(report.expenses)}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-[var(--color-muted)]">Saldo</p>
          <p
            className={`font-display text-base ${report.balanceEnd < 0 ? "text-red-300" : ""}`}
            data-testid="report-balance"
          >
            {formatMoney(report.balanceEnd)}
          </p>
        </div>
      </div>
      {detailed && report.lines.length > 0 && (
        <ul className="mt-3 flex flex-col gap-1 border-t border-white/10 pt-2 text-xs">
          {report.lines.map((l, i) => (
            <li key={i} className="flex items-baseline justify-between gap-2">
              <span className="min-w-0 truncate">
                <span className="text-[var(--color-muted)]">{LEDGER_LABELS[l.kind]} · </span>
                {l.label}
              </span>
              <Amount n={l.amount} />
            </li>
          ))}
        </ul>
      )}
      {report.press && (report.press.gym > 0 || report.press.boxers.length > 0) && (
        <p className="mt-2 text-xs text-green-300" data-testid="report-press">
          Prensa: +{report.press.gym} popularidad del gym
          {report.press.boxers.length > 0
            ? `; ${report.press.boxers
                .map((b) => `${b.boxerName} +${b.amount}`)
                .join(", ")}`
            : ""}
          .
        </p>
      )}
      {showWarnings && (report.penaltiesActive || report.debtWeeks > 0) && (
        <p className="mt-2 text-xs text-red-300">
          {report.penaltiesActive
            ? `Penalización: popularidad del gym −${report.gymPopularityPenalty}.`
            : "Cerraste en negativo: semana de gracia."}
        </p>
      )}
      {showWarnings &&
        report.warnings.map((w) => (
          <p key={w.boxerId} className="mt-1 text-xs text-amber-300">
            Aviso: {w.boxerName} se irá en {w.weeksLeft}{" "}
            {w.weeksLeft === 1 ? "cierre" : "cierres"} si no cambia.
          </p>
        ))}
      {report.departures.map((d) => (
        <p key={d.boxerId} className="mt-1 text-xs font-semibold text-red-300">
          {d.boxerName} dejó el gym.
        </p>
      ))}
    </article>
  );
}
