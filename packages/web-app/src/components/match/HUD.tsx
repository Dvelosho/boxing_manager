import { useEffect, useRef, useState, type ReactNode } from "react";
import { ProgressBar } from "../common/ProgressBar";
import { formatRoundClock } from "../../utils/formatTime";
import type { MatchHudSnapshot } from "../../stores/matchStore";
import { FIGHTER_CORNER, type Corner } from "../../config/corners";
import { paletteFor } from "../../utils/corners";
import { distanceLabel } from "../../data/distanceLabels";

const TRAIL_HOLD_MS = 160;
const TRAIL_DRAIN_MS = 520;

/** Keep lost HP visible in lead, then drain the trail down to the remaining bar. */
function useHpTrail(hp: number): number {
  const [trail, setTrail] = useState(hp);
  const trailRef = useRef(hp);
  const hpRef = useRef(hp);

  useEffect(() => {
    if (hp >= hpRef.current) {
      hpRef.current = hp;
      trailRef.current = hp;
      setTrail(hp);
      return;
    }
    const from = Math.max(trailRef.current, hpRef.current);
    hpRef.current = hp;
    const started = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const elapsed = now - started;
      if (elapsed < TRAIL_HOLD_MS) {
        trailRef.current = from;
        setTrail(from);
        raf = requestAnimationFrame(tick);
        return;
      }
      const p = Math.min(1, (elapsed - TRAIL_HOLD_MS) / TRAIL_DRAIN_MS);
      const next = from + (hp - from) * p;
      trailRef.current = next;
      setTrail(next);
      if (p < 1) raf = requestAnimationFrame(tick);
      else {
        trailRef.current = hp;
        setTrail(hp);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [hp]);

  return trail;
}

type Props = {
  hud: MatchHudSnapshot;
  /** Small face shown next to fighter A's name (the player's boxer). */
  portraitA?: ReactNode;
  portraitB?: ReactNode;
};

function Side({
  name,
  hp,
  hpMax,
  energy,
  energyMax,
  punches,
  ritmo,
  ritmoMax,
  align,
  corner,
  portrait,
}: {
  corner: Corner;
  portrait?: ReactNode;
  name: string;
  hp: number;
  hpMax: number;
  energy: number;
  energyMax: number;
  punches: number;
  ritmo: number | undefined;
  ritmoMax: number | undefined;
  align: "left" | "right";
}) {
  const palette = paletteFor(corner);
  const hpTrail = useHpTrail(hp);
  return (
    <div
      className={`pointer-events-none flex w-[42%] flex-col gap-1 rounded-sm pt-1 ${align === "right" ? "items-end text-right" : "items-start"}`}
      data-testid={`hud-side-${corner}`}
      data-corner={corner}
      style={{
        borderTop: `3px solid ${palette.solid}`,
        backgroundImage: `linear-gradient(${palette.tint}, transparent 70%)`,
      }}
    >
      <div
        className={`flex items-center gap-2 ${align === "right" ? "flex-row-reverse" : ""}`}
      >
        {portrait ? <div className="shrink-0">{portrait}</div> : null}
        <div className="flex flex-col leading-tight">
          <span
            className="font-display text-sm font-semibold tracking-wide"
            style={{ color: palette.text }}
            data-testid="hud-name"
          >
            {name}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--color-muted)]">
            {palette.label}
          </span>
        </div>
      </div>
      <ProgressBar
        value={hp}
        max={hpMax}
        trail={hpTrail}
        label="PV"
        tone="hp"
        className="w-full"
      />
      <ProgressBar
        value={energy}
        max={energyMax}
        label="Energía"
        tone="energy"
        className="w-full"
      />
      {ritmo !== undefined && ritmoMax !== undefined ? (
        <ProgressBar
          value={ritmo}
          max={ritmoMax}
          label="Ritmo"
          tone="#ab47bc"
          blinkBelow={0}
          className="w-full"
        />
      ) : null}
      <div className="text-[11px] text-[var(--color-muted)]">
        Golpes: {punches}
      </div>
    </div>
  );
}

/** Non-interactive combat HUD (ÉPICA 8 B.4). */
export function HUD({ hud, portraitA, portraitB }: Props) {
  return (
    <div
      className="pointer-events-none flex w-full items-start justify-between gap-2 px-1"
      data-testid="match-hud"
      aria-live="polite"
    >
      <Side
        align="left"
        corner={FIGHTER_CORNER.a}
        name={hud.fighterA.name}
        hp={hud.fighterA.hp}
        hpMax={hud.fighterA.hpMax}
        energy={hud.fighterA.energy}
        energyMax={hud.fighterA.energyMax}
        punches={hud.fighterA.punchesLanded}
        ritmo={hud.fighterA.ritmo}
        ritmoMax={hud.fighterA.ritmoMax}
        portrait={portraitA}
      />
      <div className="flex flex-col items-center pt-1">
        <div className="rounded bg-black/50 px-3 py-1 font-display text-lg tabular-nums">
          {formatRoundClock(hud.ticksRemaining, hud.tickDurationMs)}
        </div>
        <div className="mt-1 text-[11px] uppercase text-[var(--color-muted)]">
          R{hud.round}
        </div>
        <div
          className="mt-1 text-[11px] font-semibold text-white"
          data-testid="hud-distance"
        >
          {distanceLabel(hud.distance)}
        </div>
      </div>
      <Side
        align="right"
        corner={FIGHTER_CORNER.b}
        name={hud.fighterB.name}
        hp={hud.fighterB.hp}
        hpMax={hud.fighterB.hpMax}
        energy={hud.fighterB.energy}
        energyMax={hud.fighterB.energyMax}
        punches={hud.fighterB.punchesLanded}
        ritmo={hud.fighterB.ritmo}
        ritmoMax={hud.fighterB.ritmoMax}
        portrait={portraitB}
      />
    </div>
  );
}
