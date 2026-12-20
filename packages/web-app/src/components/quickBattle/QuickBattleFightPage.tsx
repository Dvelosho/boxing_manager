import { useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { simulateBout, type BoutInput } from "@boxing-manager/sim-core/bout";
import type { QuickBattleDoc } from "@boxing-manager/sim-core/quickBattle";
import { MatchPlayer } from "../match/MatchPlayer";
import { FightIntro } from "../match/FightIntro";
import { FightBattleMusic } from "../match/FightBattleMusic";
import { buildFightPlayback } from "../../utils/fightPlayback";
import { listenQuickBattle, quickBattleEnabled } from "../../lib/quickBattleCloud";
import {
  markQuickBattleWatched,
  quickBattleWasWatched,
} from "../../lib/quickBattleWatch";

/** Plays the server bout so both corners see the same fight. */
export function QuickBattleFightPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [battle, setBattle] = useState<QuickBattleDoc | null>(null);
  const [frozenBout, setFrozenBout] = useState<{ key: string; input: BoutInput } | null>(
    null,
  );
  const [introDone, setIntroDone] = useState(false);
  const cloud = quickBattleEnabled();

  useEffect(() => {
    if (!cloud || !id) return;
    return listenQuickBattle(id, setBattle);
  }, [cloud, id]);

  useEffect(() => {
    if (!battle?.boutInput) return;
    const key = `${battle.id}:${battle.seed}`;
    const input = battle.boutInput as BoutInput;
    setFrozenBout((prev) => (prev?.key === key ? prev : { key, input }));
  }, [battle]);

  const input = frozenBout?.input ?? null;
  const names = useMemo(
    () => ({
      a: battle?.a.nickname
        ? `${battle.a.name} «${battle.a.nickname}»`
        : (battle?.a.name ?? "Esquina azul"),
      b: battle?.b.nickname
        ? `${battle.b.name} «${battle.b.nickname}»`
        : (battle?.b.name ?? "Esquina roja"),
    }),
    [battle?.a.name, battle?.a.nickname, battle?.b.name, battle?.b.nickname],
  );

  const fight = useMemo(() => {
    if (!input) return null;
    return buildFightPlayback(simulateBout(input), { names });
  }, [input, names]);

  const onComplete = useCallback(() => {
    markQuickBattleWatched(id);
    navigate(`/batalla-rapida/${id}/resultado`);
  }, [id, navigate]);

  useEffect(() => {
    if (!id || !quickBattleWasWatched(id)) return;
    navigate(`/batalla-rapida/${id}/resultado`, { replace: true });
  }, [id, navigate]);

  if (!cloud) return <Navigate to="/batalla-rapida" replace />;
  if (id && quickBattleWasWatched(id)) {
    return <Navigate to={`/batalla-rapida/${id}/resultado`} replace />;
  }
  if (battle?.status === "cancelled") {
    return <Navigate to="/batalla-rapida" replace />;
  }
  if (!fight || !input) {
    return (
      <p className="p-4 text-sm text-[var(--color-muted)]" data-testid="quick-battle-fight-wait">
        Esperando la pelea…
      </p>
    );
  }

  return (
    <div className={`relative ${introDone ? "" : "min-h-[70vh]"}`} data-testid="quick-battle-fight">
      <FightBattleMusic />
      <div
        className={introDone ? undefined : "invisible pointer-events-none"}
        aria-hidden={introDone ? undefined : true}
      >
        <MatchPlayer
          eventLog={fight.events}
          totalRounds={input.rounds}
          fighterAName={names.a}
          fighterBName={names.b}
          onComplete={onComplete}
          autoPlay={introDone}
          allowSkip={false}
        />
      </div>
      {!introDone ? (
        <div className="absolute inset-0 z-10">
          <FightIntro
            player={{
              name: battle!.a.name,
              nickname: battle!.a.nickname,
              ranking: null,
              corner: "azul",
            }}
            rival={{
              name: battle!.b.name,
              nickname: battle!.b.nickname,
              ranking: null,
              corner: "roja",
            }}
            eventLabel="una batalla rápida"
            onDone={() => setIntroDone(true)}
          />
        </div>
      ) : null}
    </div>
  );
}
