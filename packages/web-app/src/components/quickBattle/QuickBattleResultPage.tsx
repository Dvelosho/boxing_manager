import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import type { QuickBattleDoc } from "@boxing-manager/sim-core/quickBattle";
import { useManagerStore } from "../../stores/managerStore";
import {
  clearQuickBattle,
  listenQuickBattle,
  quickBattleEnabled,
} from "../../lib/quickBattleCloud";
import { markQuickBattleWatched } from "../../lib/quickBattleWatch";
import { Button } from "../common/Button";

const METHOD: Record<string, string> = {
  ko: "por KO",
  tko: "por KO técnico",
  decision: "por decisión",
};

/** Result only. Quick battle pays no cash and no fame. */
export function QuickBattleResultPage() {
  const { id = "" } = useParams();
  const uid = useManagerStore((s) => s.uid);
  const [battle, setBattle] = useState<QuickBattleDoc | null>(null);
  const cloud = quickBattleEnabled();

  useEffect(() => {
    if (!cloud || !id) return;
    return listenQuickBattle(id, setBattle);
  }, [cloud, id]);

  useEffect(() => {
    if (!id) return;
    markQuickBattleWatched(id);
  }, [id]);

  useEffect(() => {
    if (!cloud) return;
    void clearQuickBattle().catch(() => undefined);
  }, [cloud, id]);

  if (!cloud) return <Navigate to="/batalla-rapida" replace />;
  if (!battle) {
    return <p className="p-4 text-sm text-[var(--color-muted)]">Cargando resultado…</p>;
  }
  if (battle.status === "cancelled" || !battle.result) {
    return <Navigate to="/batalla-rapida" replace />;
  }

  const mine = battle.a.uid === uid ? "a" : battle.b.uid === uid ? "b" : null;
  const winner = battle.result.winner;
  const outcome =
    winner === "draw" ? "Empate" : mine && winner === mine ? "Victoria" : "Derrota";
  const method = METHOD[battle.result.method] ?? "";

  return (
    <section className="flex flex-col gap-4 p-1" data-testid="quick-battle-result">
      <h1 className="font-display text-2xl">{outcome}</h1>
      <p className="text-sm text-white/80">
        {battle.a.name} vs {battle.b.name}
        {method ? ` · ${method}` : ""}
      </p>
      <p className="text-sm text-[var(--color-muted)]">
        Batalla rápida. Esta pelea no da premios.
      </p>
      <Link to="/batalla-rapida">
        <Button className="w-full" data-testid="quick-battle-back-lobby">
          Volver al lobby
        </Button>
      </Link>
    </section>
  );
}
