import { useEffect, useRef } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { RoundPreparation } from "../preparation/RoundPreparation";
import { useManagerStore } from "../../stores/managerStore";
import {
  usePreparationStore,
  type PrepFighterCard,
} from "../../stores/preparationStore";
import type { ManagerBoxer } from "../../data/types";

function toPrepCard(b: ManagerBoxer): PrepFighterCard {
  return {
    id: b.id,
    name: b.nickname ? `${b.name} «${b.nickname}»` : b.name,
    imageUrl: null,
    fuerza: b.fuerza,
    agilidad: b.agilidad,
    vitalidad: b.vitalidad,
    style: b.style,
    availableStyles: [b.style, "estilista", "fajador"].filter(
      (v, i, a) => a.indexOf(v) === i,
    ),
    learnedStances: ["orthodox", "southpaw", "peekaboo"],
    learnedGuards: ["alta", "media", "baja", "flexible"],
    skills: {
      jab: 40,
      cross: 35,
      hook: 30,
      uppercut: 28,
      directo: 32,
      gancho: 30,
      overhand: 20,
      esquiva: 25,
      guardia: 30,
      juegoPies: 22,
      clinch: 18,
      respiro: 15,
    },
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
