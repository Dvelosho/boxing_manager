import { formatMoney, formatPopularity } from "../../data/economyLabels";

type Props = {
  money: number;
  popularity: number;
  testId?: string;
  className?: string;
};

/** Balance and popularity of a boxer, compact enough for a phone header. */
export function EconomyStrip({ money, popularity, testId, className }: Props) {
  return (
    <div
      className={`grid grid-cols-2 gap-2 ${className ?? ""}`}
      data-testid={testId}
    >
      <div className="rounded-md border border-white/10 bg-white/5 px-3 py-2">
        <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
          Saldo
        </p>
        <p className="font-display text-xl leading-tight" data-testid="money">
          {formatMoney(money)}
        </p>
      </div>
      <div className="rounded-md border border-white/10 bg-white/5 px-3 py-2">
        <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
          Popularidad
        </p>
        <p className="font-display text-xl leading-tight">
          <span data-testid="popularity">{formatPopularity(popularity)}</span>
          <span className="text-sm text-[var(--color-muted)]"> / 100</span>
        </p>
        <div
          className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"
          aria-hidden
        >
          <div
            className="h-full rounded-full bg-brand"
            style={{ width: `${Math.min(100, Math.max(0, popularity))}%` }}
          />
        </div>
      </div>
    </div>
  );
}
