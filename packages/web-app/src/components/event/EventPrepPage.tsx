import { useEffect, useRef } from "react";
import { weighStatus, weighStatusText } from "../../data/nutritionLabels";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { daysBetween } from "@boxing-manager/sim-core/training";
import { fightIndexOfEvent, isTutorialEvent } from "@boxing-manager/sim-core/tutorial";
import { fightRestBlock } from "@boxing-manager/sim-core/fightCooldown";
import { fatigueSummary } from "../../data/boxerFatigue";
import { RoundPreparation } from "../preparation/RoundPreparation";
import {
  availableStylesFor,
  NOVICE_MOVE_SKILL,
  skillsFromMoves,
} from "../../data/boxerCreate";
import {
  tutorialConfig,
  tutorialFight1PrepCopy,
  tutorialFight1RivalPlans,
  tutorialFight1StartingTactic,
  tutorialFight2PrepCopy,
  tutorialFight2RivalPlans,
  tutorialFight2StartingGuard,
  tutorialFight3PrepCopy,
} from "../../data/tutorialFlow";
import { useManagerStore } from "../../stores/managerStore";
import {
  usePreparationStore,
  type PrepFighterCard,
  type PrepTutorialOpts,
} from "../../stores/preparationStore";
import type { ManagerBoxer } from "../../data/types";
import { eventTime } from "../../data/fightClock";
import {
  dailyLobbyPathFromTournamentId,
  eventDetailPath,
  eventLobbyPath,
  eventNeedsWeighIn,
  fightEntryPath,
  fightInProgress,
} from "../../data/eventFlow";
import { Button } from "../common/Button";
import { EVENTS_PATH } from "../../data/navigation";

export function toPrepCard(
  b: ManagerBoxer,
  availableStyles?: string[],
): PrepFighterCard {
  const style = b.style ?? "";
  const learnedGuards =
    b.learnedGuards?.length > 0 ? b.learnedGuards : ["alta", "baja"];
  const skills =
    b.skills && Object.keys(b.skills).length > 0
      ? b.skills
      : skillsFromMoves(["jab", "cross"], NOVICE_MOVE_SKILL);

  const withLogo = b as ManagerBoxer & { gymLogo?: PrepFighterCard["gymLogo"] };
  return {
    id: b.id,
    name: b.nickname ? `${b.name} «${b.nickname}»` : b.name,
    imageUrl: null,
    face: b.face ?? null,
    faceId: b.faceId ?? null,
    // Rivals PR may attach gymLogo; tolerate absence until then.
    gymLogo: withLogo.gymLogo ?? null,
    fuerza: b.fuerza,
    agilidad: b.agilidad,
    vitalidad: b.vitalidad,
    style,
    // Empty style → no available styles until assigned later.
    availableStyles: availableStyles ?? availableStylesFor(style),
    learnedStances: ["orthodox"],
    learnedGuards,
    skills,
    combosSkill: b.combosSkill ?? 0,
    learnedCombos: [...(b.learnedCombos ?? [])],
  };
}

function tutorialOptsFor(
  index: 1 | 2 | 3,
  _chosenMoves: readonly string[],
  player: ManagerBoxer,
  rival: ManagerBoxer,
  rounds: number,
): PrepTutorialOpts {
  const defaults = {
    guardStanceHint: tutorialConfig.copy.guardStanceExplain,
    defaultStance: tutorialConfig.defaultStance,
    defaultGuard: tutorialConfig.defaultGuard,
    fixedTactic: tutorialConfig.defaultTactic,
  };
  if (index === 1) {
    const copy = tutorialFight1PrepCopy({
      rivalStyle: rival.style ?? "",
      learnedGuards: player.learnedGuards ?? [],
      rounds,
    });
    return {
      fightIndex: 1,
      activeOffenseSlots: tutorialConfig.fight1ActiveOffenseSlots,
      activeDefenseSlots: tutorialConfig.fight1ActiveDefenseSlots,
      comboSlotEnabled: false,
      visibleMoveIds: [...tutorialConfig.basicMoves],
      introHint: copy.slotsHint,
      popupBody: copy.intro,
      guidedRoundEdit: false,
      comboHint: tutorialConfig.copy.comboSlotHint,
      tacticHint: tutorialConfig.copy.tacticRpsExplain,
      percentsHint: null,
      percentsEnabled: false,
      lockStanceGuard: true,
      lockTactic: false,
      lockMoves: true,
      collapseGuard: true,
      rivalPlanHint: copy.intro,
      gateByWinPercent: true,
      tacticsOnlyPreview: true,
      confirmLabel: "Listo",
      ...defaults,
    };
  }
  if (index === 3) {
    const copy = tutorialFight3PrepCopy({
      rivalStyle: rival.style ?? "",
      learnedGuards: player.learnedGuards ?? [],
      rounds,
    });
    return {
      fightIndex: 3,
      activeOffenseSlots: tutorialConfig.fight3ActiveSlots,
      activeDefenseSlots: tutorialConfig.fight3ActiveDefenseSlots,
      comboSlotEnabled: true,
      visibleMoveIds: null,
      introHint: copy.slotsHint,
      popupBody: copy.intro,
      comboHint: tutorialConfig.copy.comboUnlockedHint,
      tacticHint: tutorialConfig.copy.tacticRpsExplain,
      percentsHint: tutorialConfig.copy.slotPercentsExplain,
      percentsEnabled: true,
      lockStanceGuard: false,
      lockTactic: false,
      collapseGuard: false,
      rivalPlanHint: copy.rivalHint,
      ...defaults,
    };
  }
  const fight2Copy = tutorialFight2PrepCopy({
    rivalStyle: rival.style ?? "",
    learnedGuards: player.learnedGuards ?? [],
  });
  return {
    fightIndex: 2,
    activeOffenseSlots: tutorialConfig.fight2ActiveSlots,
    activeDefenseSlots: tutorialConfig.fight2ActiveDefenseSlots,
    comboSlotEnabled: true,
    visibleMoveIds: null,
    introHint: fight2Copy.intro,
    popupBody: fight2Copy.intro,
    comboHint: tutorialConfig.copy.comboUnlockedHint,
    tacticHint: tutorialConfig.copy.tacticRpsExplain,
    percentsHint: tutorialConfig.copy.slotPercentsExplain,
    percentsEnabled: true,
    lockStanceGuard: false,
    lockTactic: false,
    collapseGuard: false,
    rivalPlanHint: fight2Copy.rivalHint,
    gateByWinPercent: true,
    syncRoundChoices: true,
    confirmLabel: "Listo",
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
  const gameDate = useManagerStore((s) => s.gameDate);
  const isEventReady = useManagerStore((s) => s.isEventReady);
  const navigate = useNavigate();
  const configureMatch = usePreparationStore((s) => s.configureMatch);
  const configuredFor = useRef<string | null>(null);

  const event = id ? getEvent(id) : undefined;
  const player = event ? getBoxer(event.boxerId) : undefined;
  const rival = event ? getBoxer(event.rivalId) : undefined;
  const fightIndex = event ? fightIndexOfEvent(tutorial, event.id) : null;
  const ready = event ? isEventReady(event.id) : false;

  const setAvailablePresets = usePreparationStore((s) => s.setAvailablePresets);

  useEffect(() => {
    if (!event || !player || !rival) return;
    if (configuredFor.current === event.id) return;
    configuredFor.current = event.id;
    const presets = player.movePresets ?? [];
    const primary =
      presets.find((p) => p.id === player.primaryMovePresetId) ?? null;
    const playerCard = toPrepCard(player);
    if (fightIndex === 1 || fightIndex === 2 || fightIndex === 3) {
      const skills = { ...playerCard.skills };
      if (fightIndex === 2 || fightIndex === 3) {
        for (const move of tutorialConfig.basicMoves) {
          if (!(move in skills)) skills[move] = NOVICE_MOVE_SKILL;
        }
      }
      // Fight 1 already uses Esquivar; older saves created the boxer without it.
      if (!(skills.esquiva > 0)) skills.esquiva = NOVICE_MOVE_SKILL;
      // Fight 2+: Salir is available after the first tutorial training.
      if (
        (fightIndex === 2 || fightIndex === 3) &&
        !(skills.footwork_out > 0)
      ) {
        skills.footwork_out = NOVICE_MOVE_SKILL;
      }
      playerCard.skills = skills;
    }
    const tutorialOpts = fightIndex
      ? tutorialOptsFor(
          fightIndex,
          tutorial.chosenMoves,
          player,
          rival,
          event.rounds,
        )
      : null;
    const rivalPlans =
      fightIndex === 1
        ? tutorialFight1RivalPlans(event.rounds, rival)
        : fightIndex === 2
          ? tutorialFight2RivalPlans(event.rounds, rival)
          : (event.tutorialRivalPlans ?? null);
    configureMatch({
      matchId: event.id,
      eventType: event.eventType,
      rounds: event.rounds,
      player: playerCard,
      rival: toPrepCard(rival),
      primaryPreset: primary,
      tutorial: tutorialOpts
        ? {
            ...tutorialOpts,
            rivalPlans,
          }
        : null,
    });
    const prep = usePreparationStore.getState();
    if (fightIndex === 1) {
      for (let round = 1; round <= event.rounds; round++) {
        prep.setRound(round);
        prep.patchCurrentPlan({
          tactica: tutorialFight1StartingTactic(round),
        });
      }
      prep.setRound(1);
    }
    if (fightIndex === 2) {
      prep.setRound(1);
      prep.patchCurrentPlan({
        guardia: tutorialFight2StartingGuard(
          rival.style ?? "",
          player.learnedGuards ?? [],
        ),
      });
    }
    setAvailablePresets(presets);
    if (fightIndex === 1 || fightIndex === 2) {
      updateEvent(event.id, {
        tutorialRivalPlans: rivalPlans ?? undefined,
        ...(event.status === "scheduled" ? { status: "prep" as const } : {}),
      });
    } else if (event.status === "scheduled") {
      updateEvent(event.id, { status: "prep" });
    }
  }, [
    event,
    player,
    rival,
    configureMatch,
    updateEvent,
    setAvailablePresets,
    fightIndex,
    tutorial.chosenMoves,
  ]);

  if (!event || !player || !rival) {
    return <Navigate to={EVENTS_PATH} replace />;
  }

  if (event.status === "done") {
    return <Navigate to={`/evento/${event.id}/resultado`} replace />;
  }
  if (event.status === "withdrawn" && event.weightLimit) {
    return <Navigate to={`/evento/${event.id}/pesaje`} replace />;
  }
  if (fightInProgress(event)) {
    return <Navigate to={fightEntryPath(event)} replace />;
  }

  const daysLeft = daysBetween(gameDate, event.date);
  const weigh = eventNeedsWeighIn(event)
    ? weighStatus(player, event, gameDate)
    : null;
  const restBlock = fightIndex
    ? null
    : fightRestBlock(player, event.date > gameDate ? event.date : gameDate);
  const fatigue = fightIndex ? null : fatigueSummary(player.fatigue ?? 0);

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
      {restBlock && (
        <aside
          className="mb-4 rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm"
          data-testid="prep-fight-rest"
        >
          {restBlock}
        </aside>
      )}
      {fatigue && fatigue.startEnergy < 1 && (
        <aside
          className="mb-4 rounded-md border border-amber-400/40 bg-amber-500/10 p-3 text-sm"
          data-testid="prep-fatigue"
        >
          {player.name} llega con fatiga {Math.round(fatigue.value)} (
          {fatigue.band.label.toLowerCase()}): empezará la pelea con{" "}
          {Math.round(fatigue.startEnergy * 100)} % de su energía. Descansar antes
          de la pelea lo recupera.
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
          const preparation = {
            playerStyle: confirmed.playerStyle,
            plansByRound: confirmed.plansByRound,
            comboSlot: confirmed.comboSlot ?? null,
          };
          if (!ready || restBlock) {
            // Future date/time or boxer resting: keep the plan; do not enter the fight.
            updateEvent(event.id, {
              status: "prep",
              preparation,
            });
            navigate(
              isTutorialEvent(tutorial, event.id)
                ? "/"
                : (dailyLobbyPathFromTournamentId(event.tournamentId) ??
                  eventDetailPath(event.id)),
            );
            return;
          }
          updateEvent(event.id, {
            status: "fight",
            preparation,
          });
          if (isTutorialEvent(tutorial, event.id)) {
            navigate(fightEntryPath(event));
            return;
          }
          navigate(
            dailyLobbyPathFromTournamentId(event.tournamentId) ??
              eventLobbyPath(event.id),
          );
        }}
      />
    </>
  );
}
