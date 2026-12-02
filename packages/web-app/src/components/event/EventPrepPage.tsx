import { useEffect, useRef } from "react";
import { weighStatus, weighStatusText } from "../../data/nutritionLabels";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { daysBetween } from "@boxing-manager/sim-core/training";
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
    learnedStances:
      b.learnedStances?.length > 0 ? b.learnedStances : ["orthodox", "southpaw"],
    learnedGuards,
    skills,
  };
}

export function EventPrepPage() {
  const { id } = useParams<{ id: string }>();
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const updateEvent = useManagerStore((s) => s.updateEvent);
  const gameDate = useManagerStore((s) => s.gameDate);
  const navigate = useNavigate();
  const configureMatch = usePreparationStore((s) => s.configureMatch);
  const configuredFor = useRef<string | null>(null);

  const event = id ? getEvent(id) : undefined;
  const player = event ? getBoxer(event.boxerId) : undefined;
  const rival = event ? getBoxer(event.rivalId) : undefined;

  const setAvailablePresets = usePreparationStore((s) => s.setAvailablePresets);

  useEffect(() => {
    if (!event || !player || !rival) return;
    if (configuredFor.current === event.id) return;
    configuredFor.current = event.id;
    const presets = player.movePresets ?? [];
    const primary =
      presets.find((p) => p.id === player.primaryMovePresetId) ?? null;
    configureMatch({
      matchId: event.id,
      eventType: event.eventType,
      rounds: event.rounds,
      player: toPrepCard(player),
      rival: toPrepCard(rival),
      primaryPreset: primary,
    });
    setAvailablePresets(presets);
    if (event.status === "scheduled") {
      updateEvent(event.id, { status: "prep" });
    }
  }, [event, player, rival, configureMatch, updateEvent, setAvailablePresets]);

  if (!event || !player || !rival) {
    return <Navigate to="/evento/nuevo" replace />;
  }

  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }
  if (event.status === "withdrawn") {
    return <Navigate to={`/evento/${event.id}/pesaje`} replace />;
  }

  const daysLeft = daysBetween(gameDate, event.date);
  const weigh = !event.weighIn ? weighStatus(player, event, gameDate) : null;

  return (
    <>
      {daysLeft > 0 && (
        <aside
          className="mb-4 flex items-center justify-between gap-3 rounded-md border border-white/10 bg-white/5 p-3"
          data-testid="prep-training-cta"
        >
          <div className="min-w-0 text-sm">
            <p className="font-semibold">
              Faltan {daysLeft} {daysLeft === 1 ? "día" : "días"} para la pelea
            </p>
            <p className="text-xs text-[var(--color-muted)]">
              Planifica el entrenamiento hasta el {event.date}.
            </p>
          </div>
          <Link
            to={`/entrenamiento?boxeador=${player.id}&evento=${event.id}`}
            className="touch-target inline-flex shrink-0 items-center justify-center rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white"
          >
            Entrenar
          </Link>
        </aside>
      )}
      {weigh && weigh.limitKg !== null && (
        <aside
          className={`mb-4 flex items-center justify-between gap-3 rounded-md border p-3 ${
            weigh.makesWeight
              ? "border-green-400/40 bg-green-500/10"
              : "border-red-400/50 bg-red-500/10"
          }`}
          data-testid="prep-weigh-status"
        >
          <p className="min-w-0 text-sm">{weighStatusText(weigh)}</p>
          <Link
            to={`/nutricion?boxeador=${player.id}`}
            className="touch-target inline-flex shrink-0 items-center justify-center rounded-md bg-white/10 px-3 py-2 text-sm font-semibold"
          >
            Nutrición
          </Link>
        </aside>
      )}
      <RoundPreparation
        onConfirm={(confirmed) => {
          updateEvent(event.id, {
            status: "fight",
            preparation: {
              playerStyle: confirmed.playerStyle,
              plansByRound: confirmed.plansByRound,
            },
          });
          navigate(
            `/evento/${event.id}/${event.weightLimit && !event.weighIn ? "pesaje" : "pelea"}`,
          );
        }}
      />
    </>
  );
}

export { toPrepCard };
