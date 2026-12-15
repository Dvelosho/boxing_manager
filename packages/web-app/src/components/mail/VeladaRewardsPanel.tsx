import { useEffect, useState } from "react";
import { dailyCloudEnabled } from "../../lib/dailyCloud";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { formatMoney } from "../../data/economyLabels";

/** Pending claimable velada prizes (server-authored rewards). */
export function VeladaRewardsPanel() {
  const pending = useManagerStore((s) => s.pendingDailyRewards);
  const syncDailyRewards = useManagerStore((s) => s.syncDailyRewards);
  const claimDailyReward = useManagerStore((s) => s.claimDailyReward);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!dailyCloudEnabled()) return;
    void syncDailyRewards();
  }, [syncDailyRewards]);

  if (!dailyCloudEnabled()) return null;

  return (
    <section
      className="rounded-md border border-brand/30 bg-brand/10 p-3"
      data-testid="velada-rewards-panel"
    >
      <h2 className="font-display text-lg">Premios de la velada</h2>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        Tras las 22:00 (hora de Chile) el servidor reparte fama y dinero.
        Reclama cada premio una sola vez.
      </p>
      {notice && (
        <p className="mt-2 text-sm text-amber-200" role="status">
          {notice}
        </p>
      )}
      {pending.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--color-muted)]">
          No hay premios pendientes.
        </p>
      ) : (
        <ul className="mt-3 flex flex-col gap-2">
          {pending.map((r) => (
            <li
              key={r.id}
              className="flex items-center justify-between gap-2 rounded-md border border-white/10 bg-black/20 px-3 py-2 text-sm"
              data-testid={`velada-reward-${r.id}`}
            >
              <div className="min-w-0">
                <p className="font-semibold">Velada {r.dayKey}</p>
                <p className="text-xs text-[var(--color-muted)]">
                  {formatMoney(r.cash)} · fama +{r.fame} · ronda {r.furthestRound}
                </p>
              </div>
              <Button
                className="shrink-0 text-xs"
                disabled={busyId === r.id}
                onClick={() => {
                  setBusyId(r.id);
                  void claimDailyReward(r.id).then((res) => {
                    setBusyId(null);
                    setNotice(
                      res.ok
                        ? res.alreadyClaimed
                          ? "Este premio ya estaba reclamado."
                          : `Reclamado: ${formatMoney(res.cash)} y +${res.fame} fama.`
                        : res.reason,
                    );
                  });
                }}
                data-testid={`velada-claim-${r.id}`}
              >
                {busyId === r.id ? "…" : "Reclamar"}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
