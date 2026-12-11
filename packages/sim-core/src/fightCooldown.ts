import { addDays, daysBetween } from "./training.js";

/** Game days a boxer must rest after a fight before fighting again. */
export const FIGHT_COOLDOWN_DAYS = 3;

export type FightCooldownSubject = {
  /** Game date of the boxer's last real fight; absent → no cooldown. */
  lastBoutDate?: string | null;
};

/** First game date the boxer may fight again; null when he never fought. */
export function fightAvailableDate(
  boxer: FightCooldownSubject,
  cooldownDays: number = FIGHT_COOLDOWN_DAYS,
): string | null {
  return boxer.lastBoutDate ? addDays(boxer.lastBoutDate, cooldownDays) : null;
}

/** Game days left before the boxer may fight on `gameDate` (0 = available). */
export function fightRestDaysLeft(
  boxer: FightCooldownSubject,
  gameDate: string,
  cooldownDays: number = FIGHT_COOLDOWN_DAYS,
): number {
  const available = fightAvailableDate(boxer, cooldownDays);
  return available ? Math.max(0, daysBetween(gameDate, available)) : 0;
}

export function canFight(
  boxer: FightCooldownSubject,
  gameDate: string,
  cooldownDays: number = FIGHT_COOLDOWN_DAYS,
): boolean {
  return fightRestDaysLeft(boxer, gameDate, cooldownDays) === 0;
}

export function fightRestMessage(daysLeft: number): string {
  return `Descansa ${daysLeft} ${daysLeft === 1 ? "día" : "días"} más`;
}

/** Why the boxer cannot fight on `gameDate`, or null when he can. */
export function fightRestBlock(
  boxer: FightCooldownSubject,
  gameDate: string,
  cooldownDays: number = FIGHT_COOLDOWN_DAYS,
): string | null {
  const left = fightRestDaysLeft(boxer, gameDate, cooldownDays);
  if (left === 0) return null;
  return `${fightRestMessage(left)} (disponible el ${fightAvailableDate(boxer, cooldownDays)}).`;
}

/**
 * A fight on `date` closer than the cooldown to another of the boxer's fights
 * (both directions), or null when the date is free.
 */
export function fightSpacingConflict(
  date: string,
  otherFightDates: readonly string[],
  cooldownDays: number = FIGHT_COOLDOWN_DAYS,
): string | null {
  return (
    otherFightDates.find((d) => Math.abs(daysBetween(d, date)) < cooldownDays) ??
    null
  );
}
