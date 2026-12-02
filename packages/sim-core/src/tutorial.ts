/**
 * Post-onboarding skippable tutorial: 3 fixed fights, mail invite, training
 * gap and style pick. Numbers and copy live in data/tutorial.json.
 */

import { z } from "zod";
import tutorialJson from "../data/tutorial.json" with { type: "json" };
import type { TutorialMail } from "./mail.js";
import { addDays } from "./training.js";

const TutorialConfigSchema = z.object({
  version: z.string(),
  tournamentLabel: z.string(),
  mail: z.object({
    sender: z.string(),
    subject: z.string(),
    body: z.string(),
  }),
  intro: z.string(),
  prizes: z.object({
    fight1: z.number().int().nonnegative(),
    fight2: z.number().int().nonnegative(),
    fight3: z.number().int().nonnegative(),
    tournamentBonus: z.number().int().nonnegative(),
    notes: z.string(),
  }),
  specialEventIds: z.object({
    fight1: z.string(),
    fight2: z.string(),
    fight3: z.string(),
  }),
  rounds: z.number().int().positive(),
  eventType: z.enum(["friendly", "ranking"]),
  daysBetweenFights: z.number().int().positive(),
  selectableStyles: z.array(z.string()).min(4),
  styleBeats: z.record(z.string(), z.string()),
  basicMoves: z.array(z.string()).min(1),
  fight2ActiveSlots: z.number().int().positive(),
  trainingSkillGain: z.record(z.string(), z.number()),
  trainingPrimaryGain: z.object({
    fuerza: z.number(),
    agilidad: z.number(),
    vitalidad: z.number(),
  }),
  copy: z.object({
    afterFight1: z.string(),
    trainingExplain: z.string(),
    afterFight2: z.string(),
    afterFight3Win: z.string(),
    afterFight3Loss: z.string(),
    nutritionLocked: z.string(),
    comboSlotHint: z.string(),
    fight2SlotsHint: z.string(),
    stylePickHint: z.string(),
  }),
});

export type TutorialConfig = z.infer<typeof TutorialConfigSchema>;

export const tutorialConfig: TutorialConfig =
  TutorialConfigSchema.parse(tutorialJson);

/** Styles offered in fight 3 (excludes contragolpeador / contraataque). */
export const TUTORIAL_STYLES = tutorialConfig.selectableStyles;

export type TutorialStatus = "inactive" | "offered" | "active" | "completed" | "skipped";

/**
 * offered → mail waiting
 * intro → short tip before fight 1 prep
 * fight1 | fight2 | fight3 → that fight is the current gate
 * train1 | train2 → between fights (nutrition locked, +2 days)
 */
export type TutorialPhase =
  | "offered"
  | "intro"
  | "fight1"
  | "train1"
  | "fight2"
  | "train2"
  | "fight3"
  | "done";

export type TutorialState = {
  status: TutorialStatus;
  phase: TutorialPhase | null;
  boxerId: string | null;
  mailId: string | null;
  /** Event ids for fights 1–3 (fixed once accepted). */
  fightIds: string[];
  rivalIds: string[];
  nutritionLocked: boolean;
  /** True after the lump-sum tournament bonus was paid. */
  tournamentBonusPaid: boolean;
  /** Fight index (1–3) just finished, for result copy. */
  lastFinishedFight: 1 | 2 | 3 | null;
};

export function emptyTutorialState(): TutorialState {
  return {
    status: "inactive",
    phase: null,
    boxerId: null,
    mailId: null,
    fightIds: [],
    rivalIds: [],
    nutritionLocked: false,
    tournamentBonusPaid: false,
    lastFinishedFight: null,
  };
}

export function normalizeTutorialState(
  raw: TutorialState | undefined | null,
): TutorialState {
  if (!raw || typeof raw !== "object") return emptyTutorialState();
  return {
    status: raw.status ?? "inactive",
    phase: raw.phase ?? null,
    boxerId: raw.boxerId ?? null,
    mailId: raw.mailId ?? null,
    fightIds: Array.isArray(raw.fightIds) ? raw.fightIds.filter(Boolean) : [],
    rivalIds: Array.isArray(raw.rivalIds) ? raw.rivalIds.filter(Boolean) : [],
    nutritionLocked: Boolean(raw.nutritionLocked),
    tournamentBonusPaid: Boolean(raw.tournamentBonusPaid),
    lastFinishedFight:
      raw.lastFinishedFight === 1 ||
      raw.lastFinishedFight === 2 ||
      raw.lastFinishedFight === 3
        ? raw.lastFinishedFight
        : null,
  };
}

export function tutorialMailId(gymId: string, boxerId: string): string {
  return `tutorial:${gymId}:${boxerId}`;
}

export function buildTutorialInviteMail(input: {
  gymId: string;
  boxerId: string;
  date: string;
}): TutorialMail {
  const id = tutorialMailId(input.gymId, input.boxerId);
  return {
    id,
    gymId: input.gymId,
    date: input.date,
    read: false,
    kind: "tutorial",
    sender: tutorialConfig.mail.sender,
    subject: tutorialConfig.mail.subject,
    status: "pendiente",
    payload: {
      body: tutorialConfig.mail.body,
      tournamentLabel: tutorialConfig.tournamentLabel,
      boxerId: input.boxerId,
    },
  };
}

/** Style the rival should use so the player style is strong against them. */
export function rivalStyleWeakTo(playerStyle: string): string {
  const beats = tutorialConfig.styleBeats[playerStyle];
  if (beats) return beats;
  const fallback = TUTORIAL_STYLES.find((s) => s !== playerStyle);
  return fallback ?? "fajador";
}

export function specialEventIdForFight(index: 1 | 2 | 3): string {
  if (index === 1) return tutorialConfig.specialEventIds.fight1;
  if (index === 2) return tutorialConfig.specialEventIds.fight2;
  return tutorialConfig.specialEventIds.fight3;
}

export function fightDateForIndex(
  startDate: string,
  index: 1 | 2 | 3,
): string {
  const gap = tutorialConfig.daysBetweenFights;
  if (index === 1) return startDate;
  if (index === 2) return addDays(startDate, gap);
  return addDays(startDate, gap * 2);
}

export function fightIndexOfEvent(
  tutorial: TutorialState,
  eventId: string,
): 1 | 2 | 3 | null {
  const i = tutorial.fightIds.indexOf(eventId);
  if (i === 0) return 1;
  if (i === 1) return 2;
  if (i === 2) return 3;
  return null;
}

export function isTutorialEvent(
  tutorial: TutorialState,
  eventId: string,
): boolean {
  return fightIndexOfEvent(tutorial, eventId) != null;
}

export function tutorialActive(tutorial: TutorialState): boolean {
  return tutorial.status === "active" || tutorial.status === "offered";
}

export function tournamentBonusAmount(): number {
  return tutorialConfig.prizes.tournamentBonus;
}

export function tutorialPrizeNotes(): string {
  return tutorialConfig.prizes.notes;
}
