/** Format sim ticks as mm:ss given tickDurationMs (default 100). */
export function formatTime(
  ticks: number,
  tickDurationMs = 100,
): string {
  const totalSec = Math.max(0, Math.floor((ticks * tickDurationMs) / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Round timer countdown display. */
export function formatRoundClock(
  ticksRemaining: number,
  tickDurationMs = 100,
): string {
  return formatTime(ticksRemaining, tickDurationMs);
}
