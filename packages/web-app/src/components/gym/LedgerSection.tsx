import {
  dailyLedgerSheet,
  type LedgerLine,
} from "@boxing-manager/sim-core/gym";
import { formatMoney } from "../../data/economyLabels";
import { formatGameDate } from "../../data/trainingLabels";

function MoneyCell({
  n,
  signed = false,
  testId,
}: {
  n: number;
  signed?: boolean;
  testId?: string;
}) {
  const cls =
    n < 0 ? "text-red-300" : n > 0 && signed ? "text-green-400" : "";
  return (
    <span
      className={`tabular-nums ${cls}`}
      data-testid={testId}
    >
      {signed && n > 0 ? "+" : ""}
      {formatMoney(n)}
    </span>
  );
}

const COLS =
  "grid grid-cols-[minmax(4.5rem,1.2fr)_repeat(4,minmax(0,1fr))] gap-x-1 items-baseline";

function SheetHeader() {
  return (
    <div
      className={`${COLS} border-b border-white/10 pb-1 text-[10px] uppercase tracking-wide text-[var(--color-muted)] xs:text-xs`}
      role="row"
    >
      <span>Fecha</span>
      <span className="text-right">Gastos</span>
      <span className="text-right">Ganancias</span>
      <span className="text-right">Caja</span>
      <span className="text-right">Total</span>
    </div>
  );
}

function DayRow({
  date,
  gastos,
  ganancias,
  caja,
  total,
  testId,
  muted,
}: {
  date: string;
  gastos: number;
  ganancias: number;
  caja: number;
  total: number;
  testId: string;
  muted?: boolean;
}) {
  return (
    <div
      className={`${COLS} py-1.5 text-xs ${muted ? "opacity-80" : ""}`}
      role="row"
      data-testid={testId}
      data-date={date}
    >
      <span className="truncate" data-testid={`${testId}-fecha`}>
        {formatGameDate(date)}
      </span>
      <span className="text-right">
        <MoneyCell n={gastos === 0 ? 0 : -gastos} testId={`${testId}-gastos`} />
      </span>
      <span className="text-right">
        <MoneyCell n={ganancias} signed testId={`${testId}-ganancias`} />
      </span>
      <span className="text-right">
        <MoneyCell n={caja} signed testId={`${testId}-caja`} />
      </span>
      <span className="text-right font-semibold">
        <MoneyCell n={total} testId={`${testId}-total`} />
      </span>
    </div>
  );
}

/** Excel-like daily finance sheet: today + scrollable past days. */
export function LedgerSection({
  ledger,
  historyLines,
  today,
  balanceStart,
}: {
  /** Current open week. */
  ledger: readonly LedgerLine[];
  /** Closed-week lines (newest weeks first), for history. */
  historyLines: readonly LedgerLine[];
  /** Current game date (ISO). */
  today: string;
  /** Cash before the earliest retained ledger day. */
  balanceStart: number;
}) {
  const sheet = dailyLedgerSheet([...ledger, ...historyLines], {
    balanceStart,
    today,
  });

  return (
    <div className="flex flex-col gap-3" data-testid="ledger-section">
      <section
        className="rounded-md border border-white/10 bg-white/5 p-3"
        data-testid="ledger-sheet"
      >
        <h2 className="font-display text-lg">Planilla diaria</h2>
        <p className="mt-1 text-xs text-[var(--color-muted)]">
          Gastos, ganancias y caja del día · total al cierre.
        </p>

        <div className="mt-3" data-testid="ledger-today">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-brand-light">
            Hoy
          </p>
          <SheetHeader />
          <DayRow
            {...sheet.today}
            testId="ledger-day-today"
          />
          {sheet.today.gastos === 0 && sheet.today.ganancias === 0 && (
            <p
              className="mt-1 text-xs text-[var(--color-muted)]"
              data-testid="ledger-today-empty"
            >
              Sin movimientos hoy.
            </p>
          )}
        </div>

        <div className="mt-4" data-testid="ledger-history">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted)]">
            Historial
          </p>
          {sheet.history.length === 0 ? (
            <p
              className="text-sm text-[var(--color-muted)]"
              data-testid="ledger-history-empty"
            >
              Aún no hay días anteriores.
            </p>
          ) : (
            <>
              <SheetHeader />
              <div className="max-h-80 overflow-y-auto" data-testid="ledger-history-scroll">
                {sheet.history.map((row) => (
                  <DayRow
                    key={row.date}
                    {...row}
                    testId={`ledger-day-${row.date}`}
                    muted
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    </div>
  );
}
