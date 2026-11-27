import type { FightEconomyReport } from "@boxing-manager/sim-core/career";
import type { GymFightReport } from "@boxing-manager/sim-core/gym";
import {
  formatDelta,
  formatMoney,
  formatPopularity,
} from "../../data/economyLabels";

function prizeDetail(report: FightEconomyReport): string {
  const p = report.prize;
  if (p.fixed) return "Premio fijo del evento";
  const parts = [
    `Rival ${p.levelLabel ?? ""}`.trim(),
    `popularidad ×${p.popularityMult}`,
  ];
  if (p.koBonus) parts.push("bono KO");
  if (report.outcome === "loss") parts.push("parte del perdedor");
  if (report.outcome === "draw") parts.push("parte por empate");
  return parts.join(" · ");
}

/** Prize, sponsor pay and popularity change after a fight. */
export function FightEconomySummary({
  report,
  gym,
}: {
  report: FightEconomyReport;
  /** Missing for fights saved before the manager's cash existed. */
  gym?: GymFightReport | undefined;
}) {
  const rising = report.popularityDelta >= 0;
  return (
    <div
      className="flex flex-col gap-3 rounded-md border border-white/10 bg-white/5 p-4"
      data-testid="fight-economy"
    >
      <h2 className="font-display text-lg">Premio y popularidad</h2>

      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Premio de la pelea</p>
          <p className="text-xs text-[var(--color-muted)]">
            {prizeDetail(report)}
          </p>
        </div>
        <p className="font-display text-xl" data-testid="fight-prize">
          {formatMoney(report.prize.amount)}
        </p>
      </div>

      {report.sponsorPayouts.length > 0 && (
        <ul className="flex flex-col gap-1.5" data-testid="sponsor-payouts">
          {report.sponsorPayouts.map((p) => (
            <li
              key={p.contractId}
              className="flex items-start justify-between gap-3 text-sm"
            >
              <span className="min-w-0">
                <span className="block truncate">{p.brandName}</span>
                {!p.paid && (
                  <span className="block text-xs text-brand-light">
                    No pagó: {p.unmet.join(", ")}
                  </span>
                )}
              </span>
              <span
                className={
                  p.paid ? "tabular-nums" : "tabular-nums text-[var(--color-muted)]"
                }
              >
                {formatMoney(p.amount)}
              </span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-center justify-between border-t border-white/10 pt-3 text-sm">
        <span className="font-semibold">Total para la caja</span>
        <span className="font-display text-lg" data-testid="fight-income">
          {formatMoney(report.totalIncome)}
        </span>
      </div>
      {gym && (
        <>
          <p className="-mt-2 text-xs text-[var(--color-muted)]" data-testid="fight-cash">
            Caja del manager {formatMoney(gym.cashBefore)} →{" "}
            <span className="text-white">{formatMoney(gym.cashAfter)}</span>
          </p>
          <div className="flex items-center justify-between text-sm">
            <span>
              Sueldo del boxeador
              <span className="block text-xs text-[var(--color-muted)]">
                Se cobra en el cierre semanal
              </span>
            </span>
            <span className="tabular-nums text-red-300" data-testid="fight-salary">
              −{formatMoney(gym.salary)}
            </span>
          </div>
        </>
      )}

      <div className="flex items-center justify-between border-t border-white/10 pt-3 text-sm">
        <span className="font-semibold">Popularidad</span>
        <span data-testid="fight-popularity">
          {formatPopularity(report.popularityBefore)} →{" "}
          <span className="text-white">
            {formatPopularity(report.popularityAfter)}
          </span>{" "}
          <span className={rising ? "text-green-400" : "text-brand-light"}>
            ({formatDelta(report.popularityDelta)})
          </span>
        </span>
      </div>
      {gym && (
        <div className="-mt-1 flex items-center justify-between text-sm">
          <span className="text-[var(--color-muted)]">Popularidad del gym</span>
          <span data-testid="fight-gym-popularity">
            {formatPopularity(gym.gymPopularityBefore)} →{" "}
            <span className="text-white">{formatPopularity(gym.gymPopularityAfter)}</span>
          </span>
        </div>
      )}
    </div>
  );
}
