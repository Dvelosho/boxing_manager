import { useMemo } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { MatchPlayer } from "../match/MatchPlayer";
import { useManagerStore } from "../../stores/managerStore";
import { usePreparationStore } from "../../stores/preparationStore";

/** Demo event log until live sim wiring lands (keeps MatchPlayer working). */
const DEMO_EVENTS: GameEvent[] = [
  {
    type: "round_start",
    tick: 0,
    target: "match",
    data: { round: 1 },
    highlight: "phase",
    category: "phase",
  },
  {
    type: "punch_landed",
    tick: 40,
    target: "fighter2",
    data: { action: "Jab", damage: 8 },
    highlight: "none",
    category: "combat",
  },
  {
    type: "punch_blocked",
    tick: 80,
    target: "fighter1",
    data: {},
    highlight: "none",
    category: "combat",
  },
  {
    type: "punch_landed",
    tick: 120,
    target: "fighter2",
    data: { action: "Cross", damage: 18 },
    highlight: "major",
    category: "combat",
  },
  {
    type: "COUNTER_HIT",
    tick: 160,
    target: "fighter1",
    data: {},
    highlight: "critical",
    category: "combat",
  },
  {
    type: "KNOCKDOWN",
    tick: 200,
    target: "fighter2",
    data: {},
    highlight: "knockdown",
    category: "knockdown",
  },
  {
    type: "getup",
    tick: 240,
    target: "fighter2",
    data: { success: true },
    highlight: "getup",
    category: "getup",
  },
  {
    type: "round_end",
    tick: 300,
    target: "match",
    data: { round: 1 },
    highlight: "phase",
    category: "phase",
  },
];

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

  if (!event || !player || !rival) {
    return <Navigate to="/evento/nuevo" replace />;
  }

  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }

  return (
    <MatchPlayer
      eventLog={DEMO_EVENTS}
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
