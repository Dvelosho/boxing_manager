import { Button } from "../common/Button";
import type { RoundRest } from "../../hooks/useMatch";

type Props = {
  rest: RoundRest;
  speed: number;
  totalRounds?: number;
  onSkip: () => void;
};

/** Between-rounds overlay: end of round, rest and countdown to the next bell. */
export function RoundRestOverlay({ rest, speed, totalRounds, onSkip }: Props) {
  const seconds = Math.max(1, Math.ceil((rest.remainingMs * speed) / 1000));
  const progress =
    rest.totalMs > 0 ? 1 - rest.remainingMs / rest.totalMs : 1;
  const of = totalRounds ? ` de ${totalRounds}` : "";

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1 bg-black/85 px-3 text-center"
      data-testid="round-rest"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-4">
        <div className="text-left">
          <p className="font-display text-lg leading-tight">
            Fin del round {rest.endedRound}
          </p>
          <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
            Descanso
          </p>
          <p className="text-xs">
            Round {rest.nextRound}
            {of} empieza en
          </p>
        </div>
        <p
          className="font-display text-5xl leading-none tabular-nums"
          data-testid="round-rest-countdown"
        >
          {seconds}
        </p>
      </div>
      <Button variant="secondary" className="px-4" onClick={onSkip}>
        Saltar descanso
      </Button>
      <div
        className="absolute bottom-0 left-0 h-1 bg-amber-400"
        style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }}
        aria-hidden="true"
      />
    </div>
  );
}
