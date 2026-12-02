import { useCallback, useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { simulateBout } from "@boxing-manager/sim-core/bout";
import { weightClassLabel } from "@boxing-manager/sim-core/body";
import { MatchPlayer } from "../match/MatchPlayer";
import { FightIntro } from "../match/FightIntro";
import { useManagerStore } from "../../stores/managerStore";
import { boutInputFor, fightEventResult } from "../../data/fightSetup";
import { isFightReady } from "../../data/fightClock";
import { buildFightPlayback } from "../../utils/fightPlayback";

export function EventFightPage() {
  const { id } = useParams<{ id: string }>();
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const finishEvent = useManagerStore((s) => s.finishEvent);
  const gameDate = useManagerStore((s) => s.gameDate);
  const gameTime = useManagerStore((s) => s.gameTime);
  const navigate = useNavigate();
  const [introDone, setIntroDone] = useState(false);

  const event = id ? getEvent(id) : undefined;
  const player = event ? getBoxer(event.boxerId) : undefined;
  const rival = event ? getBoxer(event.rivalId) : undefined;

  const fight = useMemo(() => {
    if (!event || !player || !rival) return null;
    const names = { a: player.name, b: rival.name };
    const input = boutInputFor(event, player, rival);
    const result = simulateBout(input);
    return { names, input, ...buildFightPlayback(result, { names }) };
    // Re-simulate only when the bout's inputs change, not on unrelated commits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    event?.id,
    event?.date,
    event?.rounds,
    event?.preparation,
    event?.weighIn,
    player,
    rival,
  ]);

  const onComplete = useCallback(() => {
    if (!event || !fight) return;
    finishEvent(event.id, {
      ...fightEventResult(fight.summary, fight.names, {
        input: fight.input,
        engineVersion: fight.engineVersion,
      }),
      finishedAt: new Date().toISOString(),
    });
    navigate(`/evento/${event.id}/resultado`);
  }, [event, fight, finishEvent, navigate]);

  const onIntroDone = useCallback(() => setIntroDone(true), []);

  if (!event || !player || !rival || !fight) {
    return <Navigate to="/evento/nuevo" replace />;
  }

  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }
  // Future-dated fights must stay on prep until the game clock reaches them.
  if (!isFightReady(event, gameDate, gameTime)) {
    return <Navigate to={`/evento/${event.id}/prep`} replace />;
  }
  if (event.weightLimit && (!event.weighIn || event.status === "withdrawn")) {
    return <Navigate to={`/evento/${event.id}/pesaje`} replace />;
  }

  if (!introDone) {
    const rankingLabel =
      event.eventType === "ranking"
        ? `ranking ${weightClassLabel(player.weightClass)}`
        : null;
    return (
      <FightIntro
        player={{
          name: player.name,
          nickname: player.nickname,
          ranking: rankingLabel,
          corner: "azul",
        }}
        rival={{
          name: rival.name,
          nickname: rival.nickname,
          ranking: rival.isRival ? "circuito" : null,
          corner: "roja",
        }}
        eventLabel={
          event.eventType === "ranking" ? "una pelea de ranking" : "una pelea amistosa"
        }
        onDone={onIntroDone}
      />
    );
  }

  return (
    <MatchPlayer
      eventLog={fight.events}
      totalRounds={event.rounds}
      fighterAName={fight.names.a}
      fighterBName={fight.names.b}
      onComplete={onComplete}
    />
  );
}
