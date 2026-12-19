import { useCallback, useMemo } from "react";
import { FightBattleMusic } from "../match/FightBattleMusic";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { simulateBout } from "@boxing-manager/sim-core/bout";
import { MatchPlayer } from "../match/MatchPlayer";
import { useManagerStore } from "../../stores/managerStore";
import { replayStatus } from "../../data/fightHistory";
import { buildFightPlayback } from "../../utils/fightPlayback";

/** Watch a finished fight again from the bout input saved with its result. */
export function EventReplayPage() {
  const { id } = useParams<{ id: string }>();
  const event = useManagerStore((s) => (id ? s.getEvent(id) : undefined));
  const navigate = useNavigate();

  const status = event?.status === "done" ? replayStatus(event) : null;
  const replay = status?.ok ? status.replay : null;
  const fight = useMemo(
    () =>
      replay ? buildFightPlayback(simulateBout(replay.input), { names: replay.names }) : null,
    [replay],
  );

  const backTo = event ? `/boxeadores/${event.boxerId}/perfil#historial` : "/boxeadores";
  const onComplete = useCallback(() => {
    navigate(backTo);
  }, [navigate, backTo]);

  if (!event || !replay || !fight) return <Navigate to={backTo} replace />;

  return (
    <div className="flex flex-col gap-2" data-testid="fight-replay-page">
      <FightBattleMusic />
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="rounded bg-white/10 px-2 py-1 font-semibold uppercase tracking-wide">
          Repetición · {event.date}
        </span>
        <Link to={backTo} className="touch-target inline-flex items-center text-brand-light underline">
          Volver al perfil
        </Link>
      </div>
      <MatchPlayer
        eventLog={fight.events}
        totalRounds={replay.input.rounds}
        fighterAName={replay.names.a}
        fighterBName={replay.names.b}
        onComplete={onComplete}
      />
    </div>
  );
}
