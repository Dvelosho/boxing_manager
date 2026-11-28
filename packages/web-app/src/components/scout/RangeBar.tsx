import type { Range } from "@boxing-manager/sim-core/scouting";
import { formatRange } from "../../data/scoutLabels";

/** An approximate range on a 0–100 scale; `exact` marks the real value once known. */
export function RangeBar({
  label,
  range,
  exact,
  testId,
}: {
  label: string;
  range: Range;
  exact?: number;
  testId?: string;
}) {
  const [lo, hi] = range;
  return (
    <div data-testid={testId}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="tabular-nums font-semibold" data-testid={testId ? `${testId}-text` : undefined}>
          {exact !== undefined ? `${Math.round(exact)} ` : ""}
          <span className={exact !== undefined ? "text-xs font-normal text-[var(--color-muted)]" : ""}>
            {exact !== undefined ? `(dijo ${formatRange(range)})` : `${formatRange(range)}`}
          </span>
        </span>
      </div>
      <div
        className="relative mt-1 h-2 rounded-full bg-white/10"
        role="img"
        aria-label={`${label}: entre ${lo} y ${hi}`}
      >
        <span
          className="absolute top-0 h-2 rounded-full bg-brand/70"
          style={{ left: `${lo}%`, width: `${hi - lo}%` }}
        />
        {exact !== undefined && (
          <span
            className="absolute -top-0.5 h-3 w-1 rounded bg-white"
            style={{ left: `${Math.min(99, exact)}%` }}
          />
        )}
      </div>
    </div>
  );
}
