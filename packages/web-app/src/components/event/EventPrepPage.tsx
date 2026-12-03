import { useEffect, useRef } from "react";
import { weighStatus, weighStatusText } from "../../data/nutritionLabels";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { daysBetween } from "@boxing-manager/sim-core/training";
import { fightIndexOfEvent } from "@boxing-manager/sim-core/tutorial";
import { RoundPreparation } from "../preparation/RoundPreparation";
import {
  DEFAULT_BOXER_STYLE,
  NOVICE_MOVE_SKILL,
  skillsFromMoves,
} from "../../data/boxerCreate";
import {
  rivalStyleWeakTo,
  tutorialConfig,
  tutorialSelectableStyles,
} from "../../data/tutorialFlow";
import { useManagerStore } from "../../stores/managerStore";
import {
  usePreparationStore,
  type PrepFighterCard,
  type PrepTutorialOpts,
} from "../../stores/preparationStore";
import type { ManagerBoxer } from "../../data/types";
import { eventTime, isFightReady } from "../../data/fightClock";
import { Button } from "../common/Button";

export function toPrepCard(
  b: ManagerBoxer,
  availableStyles?: string[],
): PrepFighterCard {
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
    availableStyles: availableStyles ?? [style],
    learnedStances:
      b.learnedStances?.length > 0 ? b.learnedStances : ["orthodox", "southpaw"],
    learnedGuards,
    skills,
    combosSkill: b.combosSkill ?? 0,
    learnedCombos: [...(b.learnedCombos ?? [])],
  };
}

function tutorialOptsFor(
  index: 1 | 2 | 3,
  chosenMoves: readonly string[],
): PrepTutorialOpts {
  const defaults = {
    guardStanceHint: tutorialConfig.copy.guardStanceExplain,
    defaultStance: tutorialConfig.defaultStance,
    defaultGuard: tutorialConfig.defaultGuard,
  };
  if (index === 1) {
    return {
      fightIndex: 1,
      activeOffenseSlots: 4,
      activeDefenseSlots: 0,
      comboSlotEnabled: false,
      visibleMoveIds:
        chosenMoves.length > 0
          ? [...chosenMoves]
          : [...tutorialConfig.basicMoves].slice(0, 2),
      introHint: tutorialConfig.intro,
      comboHint: tutorialConfig.copy.comboSlotHint,
      lockStanceGuard: true,
      ...defaults,
    };
  }
  return {
    fightIndex: 2,
    activeOffenseSlots: tutorialConfig.fight2ActiveSlots,
    activeDefenseSlots: 2,
    comboSlotEnabled: true,
    visibleMoveIds: [...tutorialConfig.basicMoves],
    introHint: `${tutorialConfig.copy.fight2SlotsHint} ${tutorialConfig.copy.stylePickHint}`,
    comboHint: tutorialConfig.copy.comboUnlockedHint,
    lockStanceGuard: false,
    ...defaults,
  };
}

export function EventPrepPage() {
  const { id } = useParams<{ id: string }>();
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const updateEvent = useManagerStore((s) => s.updateEvent);
  const tutorial = useManagerStore((s) => s.tutorial);
  const skipTutorial = useManagerStore((s) => s.skipTutorial);
  const syncTutorialRivalStyle = useManagerStore((s) => s.syncTutorialRivalStyle);
  const gameDate = useManagerStore((s) => s.gameDate);
  const gameTime = useManagerStore((s) => s.gameTime);
  const navigate = useNavigate();
  const configureMatch = usePreparationStore((s) => s.configureMatch);
  const configuredFor = useRef<string | null>(null);

  const event = id ? getEvent(id) : undefined;
  const player = event ? getBoxer(event.boxerId) : undefined;
  const rival = event ? getBoxer(event.rivalId) : undefined;
  const fightIndex = event ? fightIndexOfEvent(tutorial, event.id) : null;
  const ready = event ? isFightReady(event, gameDate, gameTime) : false;

  const setAvailablePresets = usePreparationStore((s) => s.setAvailablePresets);
  const playerStyle = usePreparationStore((s) => s.player.style);

  useEffect(() => {
    if (!event || !player || !rival) return;
    if (configuredFor.current === event.id) return;
    configuredFor.current = event.id;
    const presets = player.movePresets ?? [];
    const primary =
      presets.find((p) => p.id === player.primaryMovePresetId) ?? null;
    // Fight 2: style pick (sin contragolpeador) + 4 basics visibles.
    const styles =
      fightIndex === 2
        ? tutorialSelectableStyles()
        : undefined;
    const playerCard = toPrepCard(player, styles);
    if (fightIndex === 2 && styles && styles.length > 0) {
      playerCard.style = styles.includes(player.style)
        ? player.style
        : styles[0]!;
      playerCard.availableStyles = styles;
      const skills = { ...playerCard.skills };
      for (const move of tutorialConfig.basicMoves) {
        if (!(move in skills)) skills[move] = NOVICE_MOVE_SKILL;
      }
      playerCard.skills = skills;
    }
    configureMatch({
      matchId: event.id,
      eventType: event.eventType,
      rounds: event.rounds,
      player: playerCard,
      rival: toPrepCard(rival),
      primaryPreset: primary,
      tutorial: fightIndex
        ? tutorialOptsFor(fightIndex, tutorial.chosenMoves)
        : null,
    });
    setAvailablePresets(presets);
    if (event.status === "scheduled") {
      updateEvent(event.id, { status: "prep" });
    }
    if (fightIndex === 2) {
      syncTutorialRivalStyle(playerCard.style);
    }
  }, [
    event,
    player,
    rival,
    configureMatch,
    updateEvent,
    setAvailablePresets,
    fightIndex,
    syncTutorialRivalStyle,
  ]);

  useEffect(() => {
    if (fightIndex !== 2) return;
    syncTutorialRivalStyle(playerStyle);
    const rivalStore = usePreparationStore.getState().rival;
    usePreparationStore.setState({
      rival: { ...rivalStore, style: rivalStyleWeakTo(playerStyle) },
    });
  }, [fightIndex, playerStyle, syncTutorialRivalStyle]);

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
      {fightIndex && tutorial.status === "active" && (
        <div className="mb-3 flex justify-end">
          <Button
            variant="secondary"
            className="!min-h-touch text-xs"
            onClick={() => {
              skipTutorial();
              navigate("/");
            }}
            data-testid="tutorial-skip"
          >
            Saltar tutorial
          </Button>
        </div>
      )}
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
              Planifica el entrenamiento hasta el {event.date} · {eventTime(event)}.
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
      {!ready && daysLeft <= 0 && (
        <aside
          className="mb-4 rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm"
          data-testid="prep-waiting-time"
        >
          Pelea agendada a las {eventTime(event)}. Avanza el día (Dev) o espera
          a esa hora para pelear.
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
            to={`/entrenamiento?tab=nutricion&boxeador=${player.id}`}
            className="touch-target inline-flex shrink-0 items-center justify-center rounded-md bg-white/10 px-3 py-2 text-sm font-semibold"
          >
            Nutrición
          </Link>
        </aside>
      )}
      <RoundPreparation
        onConfirm={(confirmed) => {
          if (fightIndex === 3) {
            syncTutorialRivalStyle(confirmed.playerStyle);
          }
          const preparation = {
            playerStyle: confirmed.playerStyle,
            plansByRound: confirmed.plansByRound,
            comboSlot: confirmed.comboSlot ?? null,
          };
          if (!ready) {
            // Future date/time: keep the plan scheduled; do not enter the fight.
            updateEvent(event.id, {
              status: "prep",
              preparation,
            });
            navigate("/");
            return;
          }
          updateEvent(event.id, {
            status: "fight",
            preparation,
          });
          navigate(
            `/evento/${event.id}/${event.weightLimit && !event.weighIn ? "pesaje" : "pelea"}`,
          );
        }}
      />
    </>
  );
}
