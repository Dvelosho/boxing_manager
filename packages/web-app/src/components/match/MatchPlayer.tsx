import { Suspense, useEffect, useMemo, useState, type ReactNode } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { HUD } from "./HUD";
import { Button } from "../common/Button";
import { ErrorBoundary } from "../common/ErrorBoundary";
import { RouteFallback } from "../common/RouteFallback";
import { useMatch } from "../../hooks/useMatch";
import { useMatchStore, type PlaybackSpeed, type MatchHudSnapshot } from "../../stores/matchStore";
import { RoundRestOverlay } from "./RoundRestOverlay";
import { haptic, isReduceVibration, setReduceVibration } from "../../utils/haptic";
import {
  isFightFxEnabled,
  isFightShakeEnabled,
  setFightFxEnabled,
  setFightShakeEnabled,
} from "../../utils/fightFxPrefs";
import {
  isPixelDemoGraphicsEnabled,
  setPixelDemoGraphicsEnabled,
} from "../../utils/fightGraphicsPrefs";
import { GETUP_SLOWMO_FACTOR, PLAYBACK_SPEEDS } from "../../config/fightTiming";
import { roundAt } from "../../utils/playbackTiming";
import { ritmoAt } from "../../utils/ritmo";
import { detectHitStreak } from "../../utils/hitStreak";
import { StreakZoom } from "./StreakZoom";
import { CountZoom } from "./CountZoom";
import { FightCameraCut } from "./FightCameraCut";
import { GetupFlash } from "./GetupFlash";
import { RefereeCount } from "./RefereeCount";
import { Narrator, type NarratorCue } from "./Narrator";
import { countCue, lineSeed } from "../../data/refereeLines";
import { isStandEvent } from "../../utils/downCount";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";
import { hudAt } from "../../utils/fightPlayback";
import { DEFAULT_FIGHTER_IDS } from "../../utils/corners";
import { lazyWithRetry } from "../../lib/lazyWithRetry";

/** Pixi is heavy; keep it out of the first-load graph until a fight mounts. */
const PixiRenderer = lazyWithRetry(() =>
  import("../../render/PixiRenderer").then((m) => ({ default: m.PixiRenderer })),
);

type Props = {
  eventLog: GameEvent[];
  onComplete?: () => void;
  fighterAName?: string;
  fighterBName?: string;
  /** Rounds of the event (friendly 3, ranking 5); shown during breaks. */
  totalRounds?: number;
  /**
   * When true, playback starts (or resumes) automatically. Used after the
   * fight intro so the ring is already warm and the fight advances without a
   * manual Play tap.
   */
  autoPlay?: boolean;
  /** Face shown in the HUD next to each fighter's name. */
  fighterAPortrait?: ReactNode;
  fighterBPortrait?: ReactNode;
  /** Quick battles hide skip controls so both corners watch the same playback. */
  allowSkip?: boolean;
};

const SPEEDS: readonly PlaybackSpeed[] = PLAYBACK_SPEEDS;

/** HUD for logs without `data.hud` frames: full bars, no punches yet. */
function emptyHud(names: { a: string; b: string }, round: number): MatchHudSnapshot {
  const side = (id: string, name: string) => ({
    id,
    name,
    hp: 1,
    hpMax: 1,
    energy: 1,
    energyMax: 1,
    equilibrium: 1,
    equilibriumMax: 1,
    punchesLanded: 0,
  });
  return {
    round,
    ticksRemaining: 0,
    tickDurationMs: 100,
    distance: "mid",
    fighterA: side(DEFAULT_FIGHTER_IDS.a, names.a),
    fighterB: side(DEFAULT_FIGHTER_IDS.b, names.b),
  };
}

/** Match playback with Pixi canvas + controls (ÉPICA 8 B.3). */
export function MatchPlayer({
  eventLog,
  onComplete,
  fighterAName = "Tú",
  fighterBName = "Rival",
  totalRounds,
  autoPlay = false,
  fighterAPortrait,
  fighterBPortrait,
  allowSkip = true,
}: Props) {
  const { playing, speed, seekIndex, currentEvent, progress, rest, skipRest, skipToNextRound, skipToFightEnd, down, slowMo } =
    useMatch(eventLog, onComplete);
  const prefersReduced = usePrefersReducedMotion();
  const [vibration, setVibration] = useState(() => !isReduceVibration());
  const [fightShake, setFightShake] = useState(() => isFightShakeEnabled());
  const [fightFx, setFightFx] = useState(() => isFightFxEnabled());
  const [pixelDemo, setPixelDemo] = useState(() => isPixelDemoGraphicsEnabled());
  const canVibrate = typeof navigator !== "undefined" && "vibrate" in navigator;
  /** OS reduced-motion or in-app “efectos de pelea: no”. */
  const reduced = prefersReduced || !fightFx;
  const shakeOn = !prefersReduced && fightShake && fightFx;

  const togglePlaying = useMatchStore((s) => s.togglePlaying);
  const setSpeed = useMatchStore((s) => s.setSpeed);
  const setSeekIndex = useMatchStore((s) => s.setSeekIndex);
  const setPlaying = useMatchStore((s) => s.setPlaying);

  useEffect(() => {
    if (autoPlay) setPlaying(true);
  }, [autoPlay, setPlaying]);

  const names = useMemo(
    () => ({ a: fighterAName, b: fighterBName }),
    [fighterAName, fighterBName],
  );
  const hud = useMemo<MatchHudSnapshot>(() => {
    const baseHud =
      hudAt(eventLog, seekIndex, names) ??
      emptyHud(names, roundAt(eventLog, seekIndex));
    const ritmo = ritmoAt(eventLog, seekIndex);
    return {
      ...baseHud,
      fighterA: { ...baseHud.fighterA, ritmo: ritmo.a, ritmoMax: ritmo.max },
      fighterB: { ...baseHud.fighterB, ritmo: ritmo.b, ritmoMax: ritmo.max },
    };
  }, [eventLog, seekIndex, names]);

  const streak = useMemo(
    () => detectHitStreak(eventLog, seekIndex),
    [eventLog, seekIndex],
  );

  const standing = down?.settled === true && down.seq.kind === "stands";
  const counting = down !== null && !standing && down.count > 0;
  const countSide = counting ? (down?.seq.side ?? null) : null;
  const countName = countSide ? names[countSide] : "";
  const flashKey = isStandEvent(eventLog, seekIndex) ? seekIndex : null;
  const cue = useMemo<NarratorCue | null>(() => {
    if (!down || down.settled || down.count >= down.seq.endCount) return null;
    const kd = eventLog[down.seq.start];
    const line = kd ? countCue(down.count, lineSeed(kd.tick, kd.target)) : null;
    return line ? { key: `${down.seq.start}:${down.count}`, line, side: null } : null;
  }, [down, eventLog]);

  const major = useMemo(
    () =>
      currentEvent &&
      (currentEvent.highlight === "major" ||
        currentEvent.highlight === "critical" ||
        currentEvent.highlight === "epic" ||
        currentEvent.highlight === "knockdown"),
    [currentEvent],
  );

  const comboActive = currentEvent?.type === "combo";

  return (
    <section className="flex w-full flex-col gap-3" data-testid="match-player">
      <div className={`relative ${major ? "ring-2 ring-amber-400" : ""}`}>
        <FightCameraCut
          event={currentEvent}
          eventKey={seekIndex}
          speed={speed}
          enabled={!reduced}
        >
          <StreakZoom streak={streak} eventKey={seekIndex} speed={speed} enabled={!reduced}>
            <CountZoom
              side={countSide}
              count={counting ? (down?.count ?? 0) : 0}
              speed={speed}
              enabled={!reduced}
            >
              <ErrorBoundary scope="route">
                <Suspense fallback={<RouteFallback label="Cargando ring…" />}>
                  <PixiRenderer
                    event={currentEvent}
                    eventKey={seekIndex}
                    fighterAName={fighterAName}
                    fighterBName={fighterBName}
                    speed={speed * (slowMo && !rest ? GETUP_SLOWMO_FACTOR : 1)}
                    shake={shakeOn}
                    reducedMotion={reduced}
                    audible={playing && !rest}
                    pixelDemo={pixelDemo}
                  />
                </Suspense>
              </ErrorBoundary>
            </CountZoom>
          </StreakZoom>
        </FightCameraCut>
        {comboActive ? (
          <div
            className="pointer-events-none absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-sm border border-white/25 bg-black/75 px-3 py-1 font-display text-sm font-semibold uppercase tracking-[0.2em] text-[#f5f5f7]"
            data-testid="combo-label"
          >
            COMBO
          </div>
        ) : null}
        {counting && down ? (
          <RefereeCount
            count={down.count}
            side={countSide}
            name={countName}
            out={down.seq.kind === "out" && down.settled}
          />
        ) : null}
        <GetupFlash flashKey={flashKey} speed={speed} />
        {slowMo && !rest ? (
          <div
            className="pointer-events-none absolute right-2 top-2 z-20 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-amber-300"
            data-testid="slowmo-badge"
            data-reduced-motion={reduced ? "true" : undefined}
          >
            Cámara lenta
          </div>
        ) : null}
        {rest ? (
          <RoundRestOverlay
            rest={rest}
            speed={speed}
            totalRounds={totalRounds}
            onSkip={skipRest}
          />
        ) : null}
      </div>

      <Narrator
        event={currentEvent}
        cue={cue}
        fighterAName={fighterAName}
        fighterBName={fighterBName}
      />

      <HUD hud={hud} portraitA={fighterAPortrait} portraitB={fighterBPortrait} />

      <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
        <Button
          aria-label={playing ? "Pausa" : "Reproducir"}
          className="!h-16 !w-16 !min-h-[64px] !min-w-[64px] rounded-full text-xl"
          onClick={() => {
            haptic("tap");
            togglePlaying();
          }}
        >
          {playing ? "Pausa" : "Play"}
        </Button>
        <div className="flex gap-1" role="group" aria-label="Velocidad">
          {SPEEDS.map((s) => (
            <Button
              key={s}
              variant={speed === s ? "primary" : "secondary"}
              className="!min-h-touch !min-w-touch px-3"
              aria-pressed={speed === s}
              onClick={() => setSpeed(s)}
            >
              ×{s}
            </Button>
          ))}
        </div>
        {allowSkip ? (
          <>
            <Button
              variant="secondary"
              className="!min-h-touch px-3 text-sm"
              data-testid="skip-round"
              onClick={() => {
                haptic("tap");
                skipToNextRound();
              }}
            >
              Adelantar round
            </Button>
            <Button
              variant="secondary"
              className="!min-h-touch px-3 text-sm"
              data-testid="skip-fight"
              onClick={() => {
                haptic("tap");
                skipToFightEnd();
              }}
            >
              Adelantar pelea
            </Button>
          </>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          variant="secondary"
          className="!min-h-touch px-4 text-sm"
          data-testid="toggle-fight-fx"
          aria-pressed={fightFx}
          onClick={() => {
            const next = !fightFx;
            setFightFxEnabled(next);
            setFightFx(next);
          }}
        >
          Efectos de pelea: {fightFx ? "sí" : "no"}
        </Button>
        <Button
          variant="secondary"
          className="!min-h-touch px-4 text-sm"
          data-testid="toggle-fight-shake"
          aria-pressed={fightShake}
          disabled={!fightFx || prefersReduced}
          onClick={() => {
            const next = !fightShake;
            setFightShakeEnabled(next);
            setFightShake(next);
          }}
        >
          Temblor de pantalla: {fightShake && fightFx ? "sí" : "no"}
        </Button>
        <Button
          variant="secondary"
          className="!min-h-touch px-4 text-sm"
          data-testid="toggle-fight-graphics"
          aria-pressed={pixelDemo}
          onClick={() => {
            const next = !pixelDemo;
            setPixelDemoGraphicsEnabled(next);
            setPixelDemo(next);
          }}
        >
          Gráficos pixel: {pixelDemo ? "sí" : "no"}
        </Button>
        {canVibrate ? (
          <Button
            variant="secondary"
            className="!min-h-touch px-4 text-sm"
            aria-pressed={vibration}
            onClick={() => {
              const next = !vibration;
              setReduceVibration(!next);
              setVibration(next);
            }}
          >
            Vibración: {vibration ? "sí" : "no"}
          </Button>
        ) : null}
      </div>

      <label className="flex flex-col gap-1 text-xs text-[var(--color-muted)]">
        Posición
        <input
          type="range"
          min={0}
          max={Math.max(0, eventLog.length - 1)}
          value={seekIndex}
          aria-valuetext={`${Math.round(progress * 100)}%`}
          className="h-touch w-full accent-brand"
          onChange={(e) => setSeekIndex(Number(e.target.value))}
        />
      </label>
    </section>
  );
}
