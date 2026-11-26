import { useMemo } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { MatchPlayer } from "../match/MatchPlayer";
import { useManagerStore } from "../../stores/managerStore";
import { usePreparationStore } from "../../stores/preparationStore";
import { buildDemoEvents } from "../../data/demoFight";

export function EventFightPage() {
  const { id } = useParams<{ id: string }>();
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const finishEvent = useManagerStore((s) => s.finishEvent);
  const navigate = useNavigate();
  const playerCard = usePreparationStore((s) => s.player);
  const rivalCard = usePreparationStore((s) => s.rival);

  const event = id ? getEvent(id) : undefined;
  const player = event ? getBoxer(event.boxerId) : undefined;
  const rival = event ? getBoxer(event.rivalId) : undefined;

  const names = useMemo(
    () => ({
      a: playerCard.name || player?.name || "Tú",
      b: rivalCard.name || rival?.name || "Rival",
    }),
    [player, playerCard.name, rival, rivalCard.name],
  );

  const demoEvents = useMemo(
    () => buildDemoEvents(event?.rounds ?? 1),
    [event?.rounds],
  );

  if (!event || !player || !rival) {
    return <Navigate to="/evento/nuevo" replace />;
  }

  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }

  return (
    <MatchPlayer
      eventLog={demoEvents}
      totalRounds={event.rounds}
      fighterAName={names.a}
      fighterBName={names.b}
      onComplete={() => {
        // Demo playback awards a win so the result screen has real feedback.
        finishEvent(event.id, {
          outcome: "win",
          summary: `${names.a} derrota a ${names.b} por decisión (demo).`,
          finishedAt: new Date().toISOString(),
        });
        navigate(`/evento/${event.id}/resultado`);
      }}
    />
  );
}
