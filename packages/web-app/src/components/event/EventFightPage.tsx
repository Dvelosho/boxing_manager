import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { simulateBout, type BoutInput } from "@boxing-manager/sim-core/bout";
import { weightClassLabel } from "@boxing-manager/sim-core/body";
import { fightIndexOfEvent, isTutorialEvent } from "@boxing-manager/sim-core/tutorial";
import { isOnboardingEvent } from "../../data/onboarding";
import { canFight } from "@boxing-manager/sim-core/fightCooldown";
import { MatchPlayer } from "../match/MatchPlayer";
import { FightIntro } from "../match/FightIntro";
import { BoxerFacePortrait } from "../boxers/BoxerFacePortrait";
import { useManagerStore } from "../../stores/managerStore";
import { useMatchStore } from "../../stores/matchStore";
import { boutInputFor, fightEventResult } from "../../data/fightSetup";
import {
  clearFightProgress,
  readFightProgress,
  writeFightProgress,
} from "../../data/fightProgress";
import {
  dailyLobbyPathFromTournamentId,
  eventDetailPath,
  eventLobbyPath,
  eventNeedsWeighIn,
} from "../../data/eventFlow";
import { buildFightPlayback } from "../../utils/fightPlayback";
import { EVENTS_PATH } from "../../data/navigation";
import { FightBattleMusic } from "../match/FightBattleMusic";

/**
 * Opening demo: even boxers, either side can win. Prefer a stoppage in round 2
 * so the showing ends before a full decision when the sim allows it.
 */
function simulateOnboardingBout(base: BoutInput) {
  const rounds = 2;
  let fallbackInput = { ...base, rounds };
  let fallback = simulateBout(fallbackInput);
  for (let i = 0; i < 80; i++) {
    const input = { ...base, rounds, seed: (base.seed ?? 1) + i };
    const result = simulateBout(input);
    const endedRound = result.roundStats.length;
    if (endedRound === 2 && result.method !== "decision") {
      return { input, result };
    }
    if (i === 0) {
      fallbackInput = input;
      fallback = result;
    }
  }
  return { input: fallbackInput, result: fallback };
}

/** Retry seeds until fighter1 (player) wins (tutorial forced win). */
function simulateForcedPlayerWin(base: BoutInput) {
  let input = base;
  let result = simulateBout(input);
  for (let i = 0; i < 64 && result.winner !== "fighter1"; i++) {
    input = { ...input, seed: (input.seed ?? 1) + 1 + i };
    result = simulateBout(input);
  }
  if (result.winner !== "fighter1") {
    // Last resort: rewrite winner metadata while keeping punch tallies.
    result = {
      ...result,
      winner: "fighter1",
      method: result.method === "decision" ? "decision" : result.method,
    };
  }
  return { input, result };
}

export function EventFightPage({ eventId }: { eventId?: string } = {}) {
  const params = useParams<{ id: string }>();
  const id = eventId ?? params.id;
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const finishEvent = useManagerStore((s) => s.finishEvent);
  const finishOnboardingFight = useManagerStore((s) => s.finishOnboardingFight);
  const tutorial = useManagerStore((s) => s.tutorial);
  const gameDate = useManagerStore((s) => s.gameDate);
  const isEventReady = useManagerStore((s) => s.isEventReady);
  const navigate = useNavigate();
  const [introDone, setIntroDone] = useState(
    () => (id ? readFightProgress(id)?.introDone : false) ?? false,
  );
  const progressReady = useRef(false);

  const event = id ? getEvent(id) : undefined;
  const player = event ? getBoxer(event.boxerId) : undefined;
  const rival = event ? getBoxer(event.rivalId) : undefined;
  const tutorialFight =
    event && tutorial.status === "active"
      ? fightIndexOfEvent(tutorial, event.id)
      : null;

  const fight = useMemo(() => {
    if (!event || !player || !rival) return null;
    const names = { a: player.name, b: rival.name };
    const base = boutInputFor(event, player, rival);
    if (isOnboardingEvent(event.id)) {
      const demo = simulateOnboardingBout(base);
      return {
        names,
        input: demo.input,
        ...buildFightPlayback(demo.result, { names }),
      };
    }
    if (tutorialFight === 1 || tutorialFight === 2) {
      const forced = simulateForcedPlayerWin(base);
      return {
        names,
        input: forced.input,
        ...buildFightPlayback(forced.result, { names }),
      };
    }
    const result = simulateBout(base);
    return { names, input: base, ...buildFightPlayback(result, { names }) };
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
    tutorialFight,
  ]);

  const onComplete = useCallback(() => {
    if (!event || !fight) return;
    const result = {
      ...fightEventResult(fight.summary, fight.names, {
        input: fight.input,
        engineVersion: fight.engineVersion,
      }),
      finishedAt: new Date().toISOString(),
    };
    if (isOnboardingEvent(event.id)) {
      finishOnboardingFight(result);
      clearFightProgress(event.id);
      navigate("/", { replace: true });
      return;
    }
    finishEvent(event.id, result);
    clearFightProgress(event.id);
    navigate(`/evento/${event.id}/resultado`);
  }, [event, fight, finishEvent, finishOnboardingFight, navigate]);

  const onIntroDone = useCallback(() => setIntroDone(true), []);

  // Keep the warmed-up MatchPlayer paused under the intro (no seek drift).
  useEffect(() => {
    if (!introDone) useMatchStore.getState().setPlaying(false);
  }, [introDone]);

  useEffect(() => {
    if (!event || !fight || event.status === "done") return;
    progressReady.current = false;
    const saved = readFightProgress(event.id);
    const frame = window.requestAnimationFrame(() => {
      if (saved) {
        const max = Math.max(0, fight.events.length - 1);
        useMatchStore
          .getState()
          .setSeekIndex(Math.min(saved.seekIndex, max));
      }
      progressReady.current = true;
      writeFightProgress({
        eventId: event.id,
        seekIndex: useMatchStore.getState().seekIndex,
        introDone,
      });
    });
    const unsub = useMatchStore.subscribe((state) => {
      if (!progressReady.current) return;
      writeFightProgress({
        eventId: event.id,
        seekIndex: state.seekIndex,
        introDone,
      });
    });
    return () => {
      window.cancelAnimationFrame(frame);
      unsub();
      if (progressReady.current) {
        writeFightProgress({
          eventId: event.id,
          seekIndex: useMatchStore.getState().seekIndex,
          introDone,
        });
      }
    };
  }, [event, fight, introDone]);

  if (!event || !player || !rival || !fight) {
    return (
      <Navigate
        to={isOnboardingEvent(id) ? "/onboarding/pelea" : EVENTS_PATH}
        replace
      />
    );
  }
  if (isOnboardingEvent(event.id) && !event.preparation) {
    return <Navigate to="/onboarding/pelea" replace />;
  }

  if (event.status === "done") {
    return (
      <Navigate
        to={
          isOnboardingEvent(event.id)
            ? "/"
            : `/evento/${event.id}/resultado`
        }
        replace
      />
    );
  }
  if (
    !isOnboardingEvent(event.id) &&
    (!isEventReady(event.id) ||
      (!isTutorialEvent(tutorial, event.id) &&
        !canFight(player, event.date > gameDate ? event.date : gameDate)))
  ) {
    if (isTutorialEvent(tutorial, event.id)) {
      return <Navigate to={`/evento/${event.id}/prep`} replace />;
    }
    return (
      <Navigate
        to={
          event.preparation
            ? (dailyLobbyPathFromTournamentId(event.tournamentId) ??
              eventLobbyPath(event.id))
            : eventDetailPath(event.id)
        }
        replace
      />
    );
  }
  if (
    eventNeedsWeighIn(event) ||
    (event.status === "withdrawn" && event.weightLimit)
  ) {
    return <Navigate to={`/evento/${event.id}/pesaje`} replace />;
  }

  const rankingLabel =
    event.eventType === "ranking"
      ? `ranking ${weightClassLabel(player.weightClass)}`
      : null;

  /**
   * Mount MatchPlayer under the intro (invisible) so Pixi can size the canvas
   * and load art before the live fight is shown — avoids the desktop black
   * screen after intro→fight. Playback stays paused until introDone.
   */
  return (
    <div className={`relative ${introDone ? "" : "min-h-[70vh]"}`} data-testid="event-fight-page">
      <FightBattleMusic />
      <div
        className={introDone ? undefined : "invisible pointer-events-none"}
        aria-hidden={introDone ? undefined : true}
        data-testid="fight-stage"
        data-ready={introDone ? "true" : "false"}
      >
        <MatchPlayer
          eventLog={fight.events}
          totalRounds={event.rounds}
          fighterAName={fight.names.a}
          fighterBName={fight.names.b}
          onComplete={onComplete}
          autoPlay={introDone}
          fighterAPortrait={
            <BoxerFacePortrait
              face={player.face}
              faceId={player.faceId}
              boxerId={player.id}
              size="sm"
              className="mx-0"
              testId="fight-hud-player-face"
            />
          }
        />
      </div>
      {!introDone ? (
        <div className="absolute inset-0 z-10">
          <FightIntro
            player={{
              name: player.name,
              nickname: player.nickname,
              ranking: rankingLabel,
              corner: "azul",
              portrait: (
                <BoxerFacePortrait
                  face={player.face}
                  faceId={player.faceId}
                  boxerId={player.id}
                  testId="fight-intro-player-face"
                />
              ),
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
        </div>
      ) : null}
    </div>
  );
}
