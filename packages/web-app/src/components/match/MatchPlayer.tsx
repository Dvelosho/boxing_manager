import { useMemo, useCallback } from "react";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { PixiRenderer } from "../../render/PixiRenderer";
import { HUD } from "./HUD";
import { Narrator } from "./Narrator";
import { Button } from "../common/Button";
import { useMatch } from "../../hooks/useMatch";
import { useMatchStore, type PlaybackSpeed, type MatchHudSnapshot } from "../../stores/matchStore";
import { haptic } from "../../utils/haptic";

type MatchResult = {
  events: number;
  lastType?: string;
};

type Props = {
  eventLog: GameEvent[];
  onComplete?: (result: MatchResult) => void;
  fighterAName?: string;
  fighterBName?: string;
  hud?: MatchHudSnapshot;
};

const SPEEDS: PlaybackSpeed[] = [1, 2, 4];

const DEMO_HUD: MatchHudSnapshot = {
  round: 1,
  ticksRemaining: 300,
  tickDurationMs: 100,
  fighterA: {
    id: "a",
    name: "Tú",
    hp: 100,
    hpMax: 100,
    energy: 80,
    energyMax: 100,
    equilibrium: 90,
    equilibriumMax: 100,
    punchesLanded: 12,
  },
  fighterB: {
    id: "b",
    name: "Rival",
    hp: 88,
    hpMax: 100,
    energy: 70,
    energyMax: 100,
    equilibrium: 75,
    equilibriumMax: 100,
    punchesLanded: 9,
  },
};

/** Match playback with Pixi canvas + controls (ÉPICA 8 B.3). */
export function MatchPlayer({
  eventLog,
  onComplete,
  fighterAName = "Tú",
  fighterBName = "Rival",
  hud: hudProp,
}: Props) {
  const handleComplete = useCallback(() => {
    onComplete?.({
      events: eventLog.length,
      lastType: eventLog[eventLog.length - 1]?.type,
    });
  }, [eventLog, onComplete]);

  const { playing, speed, seekIndex, currentEvent, progress } = useMatch(
    eventLog,
    handleComplete,
  );

  const togglePlaying = useMatchStore((s) => s.togglePlaying);
  const setSpeed = useMatchStore((s) => s.setSpeed);
  const setSeekIndex = useMatchStore((s) => s.setSeekIndex);
  const storeHud = useMatchStore((s) => s.hud);

  const hud = hudProp ?? storeHud ?? {
    ...DEMO_HUD,
    fighterA: { ...DEMO_HUD.fighterA, name: fighterAName },
    fighterB: { ...DEMO_HUD.fighterB, name: fighterBName },
  };

  const major = useMemo(
    () =>
      currentEvent &&
      (currentEvent.highlight === "major" ||
        currentEvent.highlight === "critical" ||
        currentEvent.highlight === "epic" ||
        currentEvent.highlight === "knockdown"),
    [currentEvent],
  );

  return (
    <section className="flex w-full flex-col gap-3" data-testid="match-player">
      <div className={`relative ${major ? "ring-2 ring-amber-400" : ""}`}>
        <PixiRenderer
          event={currentEvent}
          fighterAName={fighterAName}
          fighterBName={fighterBName}
        />
        <Narrator event={currentEvent} />
      </div>

      <HUD hud={hud} />

      <div className="flex items-center justify-center gap-3">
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
