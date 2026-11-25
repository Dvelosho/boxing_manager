import { useEffect, useRef } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { RoundPreparation } from "../preparation/RoundPreparation";
import {
  DEFAULT_BOXER_STYLE,
  NOVICE_MOVE_SKILL,
  skillsFromMoves,
} from "../../data/boxerCreate";
import { useManagerStore } from "../../stores/managerStore";
import {
  usePreparationStore,
  type PrepFighterCard,
} from "../../stores/preparationStore";
import type { ManagerBoxer } from "../../data/types";

function toPrepCard(b: ManagerBoxer): PrepFighterCard {
  const style = b.style || DEFAULT_BOXER_STYLE;
  const learnedGuards =
    b.learnedGuards?.length > 0 ? b.learnedGuards : ["alta", "baja"];
  const skills =
    b.skills && Object.keys(b.skills).length > 0
      ? b.skills
      : skillsFromMoves(["jab", "cross"], NOVICE_MOVE_SKILL);

  return {
    id: b.id,
    name: b.nickname ? `${b.name} «${b.nickname}»` : b.name,
    imageUrl: null,
    fuerza: b.fuerza,
    agilidad: b.agilidad,
    vitalidad: b.vitalidad,
    style,
    // Novice: single style only (no create-time style picker).
    availableStyles: [style],
    learnedStances: ["orthodox", "southpaw"],
    learnedGuards,
    skills,
  };
}

export function EventPrepPage() {
  const { id } = useParams<{ id: string }>();
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const updateEvent = useManagerStore((s) => s.updateEvent);
  const navigate = useNavigate();
  const configureMatch = usePreparationStore((s) => s.configureMatch);
  const configuredFor = useRef<string | null>(null);

  const event = id ? getEvent(id) : undefined;
  const player = event ? getBoxer(event.boxerId) : undefined;
  const rival = event ? getBoxer(event.rivalId) : undefined;

  useEffect(() => {
    if (!event || !player || !rival) return;
    if (configuredFor.current === event.id) return;
    configuredFor.current = event.id;
    configureMatch({
      matchId: event.id,
      eventType: event.eventType,
      rounds: event.rounds,
      player: toPrepCard(player),
      rival: toPrepCard(rival),
    });
    if (event.status === "scheduled") {
      updateEvent(event.id, { status: "prep" });
    }
  }, [event, player, rival, configureMatch, updateEvent]);

  if (!event || !player || !rival) {
    return <Navigate to="/evento/nuevo" replace />;
  }

  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }

  return (
    <RoundPreparation
      onConfirm={() => {
        updateEvent(event.id, { status: "fight" });
        navigate(`/evento/${event.id}/pelea`);
      }}
    />
  );
}

export { toPrepCard };
