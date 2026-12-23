import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import type { QuickBattleDoc } from "@boxing-manager/sim-core/quickBattle";
import { METHOD_LABEL } from "../../data/fightHistory";
import {
  quickBattleResultView,
  sideDisplayName,
  type QuickBattleRoundCorner,
} from "../../data/quickBattleResult";
import {
  clearQuickBattle,
  listenQuickBattle,
  quickBattleEnabled,
} from "../../lib/quickBattleCloud";
import { markQuickBattleWatched } from "../../lib/quickBattleWatch";
import { useManagerStore } from "../../stores/managerStore";
import { BoxerFacePortrait } from "../boxers/BoxerFacePortrait";
import { Button } from "../common/Button";
import { GymLogoMark } from "../gym/GymLogoMark";

function RoundCornerBlock({
  name,
  corner,
}: {
  name: string;
  corner: QuickBattleRoundCorner;
}) {
  return (
    <div className="rounded-md bg-white/5 p-3 text-sm">
      <p className="font-semibold">{name}</p>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        Táctica {corner.tacticLabel} · {corner.guardLabel}
      </p>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        {corner.moves.length > 0 ? corner.moves.join(", ") : "Sin movimientos"}
      </p>
      <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
        <dt className="text-[var(--color-muted)]">Daño recibido</dt>
        <dd className="text-right tabular-nums">{corner.damageTaken}</dd>
        <dt className="text-[var(--color-muted)]">Golpes</dt>
        <dd className="text-right tabular-nums">
          {corner.punchesLanded}/{corner.punchesThrown}
        </dd>
        <dt className="text-[var(--color-muted)]">Caídas</dt>
        <dd className="text-right tabular-nums">{corner.knockdowns}</dd>
      </dl>
    </div>
  );
}

/** Event-style result plus both plans and the round breakdown. No prizes. */
export function QuickBattleResultPage() {
  const { id = "" } = useParams();
  const uid = useManagerStore((s) => s.uid);
  const gym = useManagerStore((s) => s.gym);
  const getBoxer = useManagerStore((s) => s.getBoxer);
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

  const view = useMemo(
    () => (battle?.result ? quickBattleResultView(battle) : null),
    [battle],
  );

  if (!cloud) return <Navigate to="/batalla-rapida" replace />;
  if (!battle) {
    return <p className="p-4 text-sm text-[var(--color-muted)]">Cargando resultado…</p>;
  }
  if (battle.status === "cancelled" || !battle.result || !view) {
    return <Navigate to="/batalla-rapida" replace />;
  }

  const mine = battle.a.uid === uid ? "a" : battle.b.uid === uid ? "b" : null;
  const winner = battle.result.winner;
  const outcome =
    winner === "draw" ? "Empate" : mine && winner === mine ? "Victoria" : "Derrota";
  const nameA = sideDisplayName(battle.a);
  const nameB = sideDisplayName(battle.b);
  const boxerA = getBoxer(battle.a.boxerId);
  const boxerB = getBoxer(battle.b.boxerId);
  const method = METHOD_LABEL[battle.result.method] ?? battle.result.method;
  const lastRound = view.summary.round;

  return (
    <section className="relative flex flex-col gap-6" data-testid="quick-battle-result">
      <div>
        <h1 className="font-display text-2xl">Resultado</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Batalla rápida · {view.rounds.length} rounds
        </p>
      </div>

      <div className="relative overflow-hidden rounded-md border border-white/10 bg-gradient-to-br from-brand/30 to-transparent p-5 text-center">
        <p className="font-display text-3xl" data-testid="quick-battle-outcome">
          {outcome}
        </p>
        <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-end gap-2 sm:gap-4">
          <div className="flex flex-col items-center gap-2">
            <GymLogoMark
              logo={mine === "a" ? gym?.logo : undefined}
              logoUrl={mine === "a" ? gym?.logoUrl : undefined}
              fallbackId={battle.a.gymId || battle.a.boxerId}
              size="sm"
              testId="quick-result-gym-a"
              label={`Escudo de ${battle.a.gymName}`}
            />
            <BoxerFacePortrait
              face={boxerA?.face}
              faceId={boxerA?.faceId}
              boxerId={battle.a.boxerId}
              size="md"
              damage={view.faces.a}
              testId="quick-result-face-a"
              className="mx-0"
            />
            <p className="max-w-[9rem] truncate text-xs font-semibold sm:text-sm">{nameA}</p>
          </div>
          <p className="pb-16 font-display text-lg text-[var(--color-muted)] sm:pb-20">VS</p>
          <div className="flex flex-col items-center gap-2">
            <GymLogoMark
              logo={mine === "b" ? gym?.logo : undefined}
              logoUrl={mine === "b" ? gym?.logoUrl : undefined}
              fallbackId={battle.b.gymId || battle.b.boxerId}
              size="sm"
              testId="quick-result-gym-b"
              label={`Escudo de ${battle.b.gymName}`}
            />
            <BoxerFacePortrait
              face={boxerB?.face}
              faceId={boxerB?.faceId}
              boxerId={battle.b.boxerId}
              size="md"
              damage={view.faces.b}
              testId="quick-result-face-b"
              className="mx-0"
            />
            <p className="max-w-[9rem] truncate text-xs font-semibold sm:text-sm">{nameB}</p>
          </div>
        </div>
        <p className="mt-4 text-sm text-[var(--color-muted)]">
          {nameA} vs {nameB}
          {battle.result.method === "decision"
            ? ` · ${method}`
            : ` · ${method} en el asalto ${lastRound}`}
        </p>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Batalla rápida. Esta pelea no da premios.
        </p>
      </div>

      <dl
        className="grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1 rounded-md border border-white/10 p-4 text-sm"
        data-testid="quick-battle-stats"
      >
        <dt className="text-[var(--color-muted)]">Método</dt>
        <dd className="col-span-2 text-right font-semibold">
          {method}
          {battle.result.method !== "decision" ? ` · asalto ${lastRound}` : ""}
        </dd>
        <dt className="text-[var(--color-muted)]" />
        <dd className="text-right text-xs text-[var(--color-muted)]">{nameA}</dd>
        <dd className="text-right text-xs text-[var(--color-muted)]">{nameB}</dd>
        <dt className="text-[var(--color-muted)]">Golpes conectados</dt>
        <dd className="text-right tabular-nums">
          {view.summary.punches.a.landed}/{view.summary.punches.a.thrown}
        </dd>
        <dd className="text-right tabular-nums">
          {view.summary.punches.b.landed}/{view.summary.punches.b.thrown}
        </dd>
        <dt className="text-[var(--color-muted)]">Caídas provocadas</dt>
        <dd className="text-right tabular-nums">{view.summary.knockdowns.a}</dd>
        <dd className="text-right tabular-nums">{view.summary.knockdowns.b}</dd>
        {battle.result.method === "decision" && (
          <>
            <dt className="text-[var(--color-muted)]">Tarjetas</dt>
            <dd className="text-right tabular-nums">{view.summary.score.a}</dd>
            <dd className="text-right tabular-nums">{view.summary.score.b}</dd>
          </>
        )}
      </dl>

      <section
        className="grid gap-3 sm:grid-cols-2"
        data-testid="quick-battle-plans"
      >
        {([view.plans.a, view.plans.b] as const).map((plan) => (
          <div key={plan.side} className="rounded-md border border-white/10 p-3 text-sm">
            <p className="font-semibold">{plan.name}</p>
            <p className="mt-2 text-xs text-[var(--color-muted)]">Movimientos</p>
            <p>{plan.moves.length > 0 ? plan.moves.join(", ") : "Sin movimientos"}</p>
            <p className="mt-2 text-xs text-[var(--color-muted)]">Tácticas</p>
            <p>{plan.tactics.join(", ")}</p>
            <p className="mt-2 text-xs text-[var(--color-muted)]">Guardias</p>
            <p>{plan.guards.join(", ")}</p>
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-3" data-testid="quick-battle-rounds">
        <h2 className="font-display text-lg">Rounds</h2>
        {view.rounds.map((round) => (
          <article
            key={round.round}
            className="rounded-md border border-white/10 p-3"
            data-testid={`quick-battle-round-${round.round}`}
          >
            <p className="text-sm font-semibold">{round.tacticLine}</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <RoundCornerBlock name={nameA} corner={round.a} />
              <RoundCornerBlock name={nameB} corner={round.b} />
            </div>
          </article>
        ))}
      </section>

      <Link to="/batalla-rapida">
        <Button className="w-full" data-testid="quick-battle-back-lobby">
          Volver al lobby
        </Button>
      </Link>
    </section>
  );
}
