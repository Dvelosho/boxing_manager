import { Link } from "react-router-dom";
import { formatMoney, formatPopularity } from "../../data/economyLabels";

type Props = {
  /** Manager's cash (negative = debt). */
  cash: number;
  /** Popularity of the selected boxer (or of the gym, see `popularityLabel`). */
  popularity: number;
  popularityLabel?: string;
  testId?: string;
  className?: string;
};

/** Manager's cash and a boxer's popularity, compact enough for a phone header. */
export function EconomyStrip({
  cash,
  popularity,
  popularityLabel = "Popularidad",
  testId,
  className,
}: Props) {
  return (
    <div
      className={`grid grid-cols-2 gap-2 ${className ?? ""}`}
      data-testid={testId}
    >
      <Link
        to="/finanzas"
        className="rounded-md border border-white/10 bg-white/5 px-3 py-2"
      >
        <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
          Caja del manager
        </p>
        <p
          className={`font-display text-xl leading-tight ${cash < 0 ? "text-red-300" : ""}`}
          data-testid="cash"
        >
          {formatMoney(cash)}
        </p>
      </Link>
      <div className="rounded-md border border-white/10 bg-white/5 px-3 py-2">
        <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">
          {popularityLabel}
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
