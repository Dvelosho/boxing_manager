import { ProgressBar } from "../common/ProgressBar";
import { formatRoundClock } from "../../utils/formatTime";
import type { MatchHudSnapshot } from "../../stores/matchStore";

type Props = {
  hud: MatchHudSnapshot;
};

function Side({
  name,
  hp,
  hpMax,
  energy,
  energyMax,
  equilibrium,
  equilibriumMax,
  punches,
  ritmo,
  ritmoMax,
  align,
}: {
  name: string;
  hp: number;
  hpMax: number;
  energy: number;
  energyMax: number;
  equilibrium: number;
  equilibriumMax: number;
  punches: number;
  ritmo: number | undefined;
  ritmoMax: number | undefined;
  align: "left" | "right";
}) {
  return (
    <div
      className={`pointer-events-none flex w-[42%] flex-col gap-1 ${align === "right" ? "items-end text-right" : "items-start"}`}
    >
      <div className="font-display text-sm tracking-wide">{name}</div>
      <ProgressBar value={hp} max={hpMax} label="PV" tone="hp" className="w-full" />
      <ProgressBar
        value={energy}
        max={energyMax}
        label="Energía"
        tone="energy"
        className="w-full"
      />
      <ProgressBar
        value={equilibrium}
        max={equilibriumMax}
        label="Eq"
        tone="eq"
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
export function HUD({ hud }: Props) {
  return (
    <div
      className="pointer-events-none flex w-full items-start justify-between gap-2 px-1"
      data-testid="match-hud"
      aria-live="polite"
    >
      <Side
        align="left"
        name={hud.fighterA.name}
        hp={hud.fighterA.hp}
        hpMax={hud.fighterA.hpMax}
        energy={hud.fighterA.energy}
        energyMax={hud.fighterA.energyMax}
        equilibrium={hud.fighterA.equilibrium}
        equilibriumMax={hud.fighterA.equilibriumMax}
        punches={hud.fighterA.punchesLanded}
        ritmo={hud.fighterA.ritmo}
        ritmoMax={hud.fighterA.ritmoMax}
      />
      <div className="flex flex-col items-center pt-1">
        <div className="rounded bg-black/50 px-3 py-1 font-display text-lg tabular-nums">
          {formatRoundClock(hud.ticksRemaining, hud.tickDurationMs)}
        </div>
        <div className="mt-1 text-[11px] uppercase text-[var(--color-muted)]">
          R{hud.round}
        </div>
      </div>
      <Side
        align="right"
        name={hud.fighterB.name}
        hp={hud.fighterB.hp}
        hpMax={hud.fighterB.hpMax}
        energy={hud.fighterB.energy}
        energyMax={hud.fighterB.energyMax}
        equilibrium={hud.fighterB.equilibrium}
        equilibriumMax={hud.fighterB.equilibriumMax}
        punches={hud.fighterB.punchesLanded}
        ritmo={hud.fighterB.ritmo}
        ritmoMax={hud.fighterB.ritmoMax}
      />
    </div>
  );
}
