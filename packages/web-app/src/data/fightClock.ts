/**
 * In-game clock helpers: fights carry a wall-clock time (default 21:00).
 * The Dev day-advance jumps to the next morning, then to a fight's time
 * when entering a day that has one scheduled.
 */

export const DEFAULT_FIGHT_TIME = "21:00";
export const DAY_START_TIME = "08:00";

export function eventTime(event: { time?: string | null }): string {
  return event.time && /^\d{2}:\d{2}$/.test(event.time)
    ? event.time
    : DEFAULT_FIGHT_TIME;
}

/** True when the game clock has reached the fight's date and time. */
export function isFightReady(
  event: { date: string; time?: string | null },
  gameDate: string,
  gameTime: string,
): boolean {
  if (event.date < gameDate) return true;
  if (event.date > gameDate) return false;
  return eventTime(event) <= gameTime;
}

export function formatFightWhen(date: string, time?: string | null): string {
  return `${date} · ${eventTime({ time })}`;
}
