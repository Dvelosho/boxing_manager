import { COUNT_MAX } from "../../config/fightTiming";
import { paletteFor } from "../../utils/corners";
import { countColor } from "../../utils/downCount";
import type { Side } from "../../utils/corners";

type Props = {
  count: number;
  side: Side | null;
  name: string;
  /** Counted out: the number stays and the label changes. */
  out?: boolean;
};

/**
 * Referee count over the ring while a boxer is down: a big number that goes
 * from amber to red, one pip per second and the boxer's name in his corner's
 * colour. The fight is held on the knockdown while it is on screen.
 */
export function RefereeCount({ count, side, name, out = false }: Props) {
  const corner = side === "a" ? "blue" : side === "b" ? "red" : "neutral";
  const palette = paletteFor(corner);
  const color = countColor(Math.max(1, count));
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-1.5 z-20 flex flex-col items-center gap-0.5"
      data-testid="referee-count"
      data-count={count}
      data-side={side ?? undefined}
      role="status"
      aria-label={`Cuenta del árbitro: ${count}`}
    >
      <div className="rounded-full bg-black/70 px-3 py-0.5 text-[11px] font-semibold uppercase tracking-widest text-[#f5f5f7]">
        {out ? "Fuera" : "Pelea en pausa"} ·{" "}
        <span style={{ color: palette.text }}>{name}</span>
      </div>
      <div
        key={count}
        className="count-pop font-display text-5xl font-bold leading-none tabular-nums"
        style={{ color, textShadow: "0 2px 12px rgba(0,0,0,0.85), 0 0 18px rgba(0,0,0,0.6)" }}
        data-testid="referee-count-number"
        aria-hidden="true"
      >
        {count}
      </div>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: COUNT_MAX }, (_, i) => (
          <span
            key={i}
            className="h-1.5 w-4 rounded-full"
            style={{
              backgroundColor: i < count ? countColor(i + 1) : "rgba(255,255,255,0.22)",
            }}
          />
        ))}
      </div>
    </div>
  );
}
