import {
  categoryTotals,
  LEDGER_KINDS,
  type LedgerLine,
} from "@boxing-manager/sim-core/gym";
import { formatMoney } from "../../data/economyLabels";
import { LEDGER_LABELS } from "../../data/gymLabels";
import { formatGameDate } from "../../data/trainingLabels";

function Amount({ n }: { n: number }) {
  return (
    <span className={`tabular-nums ${n < 0 ? "text-red-300" : n > 0 ? "text-green-400" : ""}`}>
      {n > 0 ? "+" : ""}
      {formatMoney(n)}
    </span>
  );
}

/** All ledger kinds, live movements and totals by category. */
export function LedgerSection({
  ledger,
  historyLines,
}: {
  /** Current open week. */
  ledger: readonly LedgerLine[];
  /** Closed-week lines (newest weeks first), for history. */
  historyLines: readonly LedgerLine[];
}) {
  const liveTotals = categoryTotals(ledger);
  const allLines = [...ledger, ...historyLines];
  const historyTotals = categoryTotals(allLines);
  const activeKinds = new Set(allLines.map((l) => l.kind));

  return (
    <div className="flex flex-col gap-3" data-testid="ledger-section">
      <section
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="ledger-kinds"
      >
        <h2 className="font-display text-lg">Tipos de movimiento</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Todos los ingresos y gastos que el juego puede generar.
        </p>
        <ul className="mt-2 grid grid-cols-2 gap-1.5 text-sm xs:grid-cols-3">
          {LEDGER_KINDS.map((kind) => (
            <li
              key={kind}
              data-testid={`ledger-kind-${kind}`}
              className={`rounded border px-2 py-1.5 ${
                activeKinds.has(kind)
                  ? "border-brand/40 bg-brand/10"
                  : "border-white/10 bg-black/20 text-[var(--color-muted)]"
              }`}
            >
              {LEDGER_LABELS[kind]}
            </li>
          ))}
        </ul>
      </section>

      <section
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="ledger-category-totals"
      >
        <h2 className="font-display text-lg">Totales por categoría</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Semana en curso
          {historyLines.length > 0 ? " · incluye historial cerrado abajo" : ""}.
        </p>
        <ul className="mt-2 flex flex-col gap-1 text-sm">
          {(historyLines.length > 0 ? historyTotals : liveTotals)
            .filter((t) => t.income > 0 || t.expenses > 0)
            .map((t) => (
              <li
                key={t.kind}
                data-testid={`ledger-total-${t.kind}`}
                className="flex items-baseline justify-between gap-2 border-b border-white/5 py-1"
              >
                <span>{LEDGER_LABELS[t.kind]}</span>
                <Amount n={t.net} />
              </li>
            ))}
          {(historyLines.length > 0 ? historyTotals : liveTotals).every(
            (t) => t.income === 0 && t.expenses === 0,
          ) && (
            <li className="text-xs text-[var(--color-muted)]">
              Aún no hay movimientos registrados.
            </li>
          )}
        </ul>
      </section>

      <section
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="ledger-movements"
      >
        <h2 className="font-display text-lg">Historial de movimientos</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Semana actual primero; luego semanas cerradas.
        </p>
        {ledger.length === 0 && historyLines.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--color-muted)]">
            Sin movimientos todavía.
          </p>
        ) : (
          <ul className="mt-2 flex max-h-80 flex-col gap-1 overflow-y-auto text-xs">
            {ledger.map((l, i) => (
              <li
                key={`live-${i}`}
                data-testid="ledger-line"
                className="flex items-baseline justify-between gap-2 py-1"
              >
                <span className="min-w-0 truncate">
                  <span className="text-[var(--color-muted)]">
                    {formatGameDate(l.date)} · {LEDGER_LABELS[l.kind]} ·{" "}
                  </span>
                  {l.label}
                </span>
                <Amount n={l.amount} />
              </li>
            ))}
            {historyLines.map((l, i) => (
              <li
                key={`hist-${i}`}
                data-testid="ledger-line-history"
                className="flex items-baseline justify-between gap-2 py-1 opacity-80"
              >
                <span className="min-w-0 truncate">
                  <span className="text-[var(--color-muted)]">
                    {formatGameDate(l.date)} · {LEDGER_LABELS[l.kind]} ·{" "}
                  </span>
                  {l.label}
                </span>
                <Amount n={l.amount} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
