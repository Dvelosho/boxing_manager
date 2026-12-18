/**
 * Tutorial v2.2: isolated time bubble, 3 fights, train → sponsor → train → fight3.
 * Numbers and copy live in data/tutorial.json.
 */

import { z } from "zod";
import tutorialJson from "../data/tutorial.json" with { type: "json" };
import type { TutorialMail } from "./mail.js";

const TutorialConfigSchema = z.object({
  version: z.string(),
  tournamentLabel: z.string(),
  mail: z.object({
    sender: z.string(),
    subject: z.string(),
    body: z.string(),
  }),
  managerTalk: z.string(),
  postFight1: z.string(),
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
  uiGuards: z.array(z.string()).length(4),
  uiStances: z.array(z.string()).length(2),
  defaultGuard: z.string(),
  defaultStance: z.string(),
  defaultTactic: z.enum(["ofensiva", "normal", "defensiva"]),
  fight1ActiveOffenseSlots: z.number().int().positive(),
  fight1ActiveDefenseSlots: z.number().int().nonnegative(),
  fight2ActiveSlots: z.number().int().positive(),
  fight2ActiveDefenseSlots: z.number().int().nonnegative(),
  fight3ActiveSlots: z.number().int().positive(),
  fight3ActiveDefenseSlots: z.number().int().nonnegative(),
  /** Move id forced in train1 (skill-unlock teaching). */
  forceTrainMove: z.string(),
  /** Guard the fight-3 rival prefers (hint + forced in N rounds). */
  fight3FavoriteGuard: z.string(),
  /** How many of 3 rounds use fight3FavoriteGuard. */
  fight3GuardRounds: z.number().int().positive(),
  firstBoxer: z.object({
    age: z.number().int().positive(),
    heightCm: z.number().int().positive(),
    weightClass: z.string(),
  }),
  trainingSkillGain: z.record(z.string(), z.number()),
  trainingPrimaryGain: z.object({
    fuerza: z.number(),
    agilidad: z.number(),
    vitalidad: z.number(),
  }),
  copy: z.object({
    headerMailTip: z.string(),
    inboxExplain: z.string(),
    gymCreateTip: z.string(),
    boxerCreateTip: z.string(),
    mailStepTip: z.string(),
    afterFight1: z.string(),
    trainingExplain: z.string(),
    trainingSkillUnlockPopup: z.string(),
    trainingCalendar: z.string(),
    trainingDoneContinue: z.string(),
    trainingFreeExplain: z.string(),
    dayChangeTitle: z.string(),
    dayChangeBody: z.string(),
    dayChangeFight3Body: z.string(),
    trainingReportSubject: z.string(),
    trainingReportBody: z.string(),
    fightReportSubject: z.string(),
    prizeSubject: z.string(),
    prizeBody: z.string(),
    calendarDiscover: z.string(),
    sponsorMailTip: z.string(),
    completeTitle: z.string(),
    completeBody: z.string(),
    nutritionLocked: z.string(),
    navLocked: z.string(),
    guardStanceExplain: z.string(),
    comboSlotHint: z.string(),
    comboUnlockedHint: z.string(),
    tacticLockedHint: z.string(),
    tacticRpsExplain: z.string(),
    slotPercentsExplain: z.string(),
    fight1SlotsHint: z.string(),
    fight2SlotsHint: z.string(),
    fight3SlotsHint: z.string(),
    fight1PrepIntro: z.string(),
    fight2PrepIntro: z.string(),
    fight3PrepIntro: z.string(),
    fight2RivalPlanHint: z.string(),
    fight3RivalPlanHint: z.string(),
    roundEditStepPick: z.string(),
    roundEditStepReview: z.string(),
    roundEditStepDone: z.string(),
    unlockLaterHint: z.string(),
    trainAnimPlaceholder: z.string(),
    restCadenceTip: z.string(),
  }),
});

export type TutorialConfig = z.infer<typeof TutorialConfigSchema>;

export const tutorialConfig: TutorialConfig =
  TutorialConfigSchema.parse(tutorialJson);

/** Styles offered in fight 2 (excludes contragolpeador / contraataque). */
export const TUTORIAL_STYLES = tutorialConfig.selectableStyles;

/** 4 guards exposed in tutorial / prep UX. */
export const TUTORIAL_GUARDS = tutorialConfig.uiGuards;

/** 2 stances exposed in tutorial / prep UX. */
export const TUTORIAL_STANCES = tutorialConfig.uiStances;

export type TutorialStatus =
  | "inactive"
  | "offered"
  | "active"
  | "completed"
  | "skipped";

/**
 * offered → mail tip / inbox
 * manager_talk → pep talk before fight 1
 * fight1 → prep / pelea 1 (guardia colapsada)
 * post_fight1 → charla post pelea
 * train1 → forzar Esquivar + popup habilidades
 * fight2 → prep completa + tip táctico
 * sponsor_mail → primer correo de patrocinio
 * train2 → entrenamiento libre (sin franja Ayer/Hoy/Mañ.)
 * fight3 → última pelea + pista guardia/golpe
 * done → terminado
 *
 * calendar_discover: legacy; v2.2 salta a sponsor_mail tras pelea 2.
 */
export type TutorialPhase =
  | "offered"
  | "manager_talk"
  | "fight1"
  | "post_fight1"
  | "train1"
  | "fight2"
  | "calendar_discover"
  | "sponsor_mail"
  | "train2"
  | "fight3"
  | "done"
  // Legacy v1 phases kept for normalize / old saves
  | "intro";

export type TutorialMailVariant =
  | "intro"
  | "training_report"
  | "fight_report"
  | "prize";

export type TutorialState = {
  status: TutorialStatus;
  phase: TutorialPhase | null;
  boxerId: string | null;
  mailId: string | null;
  /** Event ids for fights 1–2 (fight 2 may be appended after training). */
  fightIds: string[];
  rivalIds: string[];
  nutritionLocked: boolean;
  /** True after the single prize mail / bonus was paid. */
  tournamentBonusPaid: boolean;
  /** Fight index (1–2) just finished, for result copy. */
  lastFinishedFight: 1 | 2 | 3 | null;
  /** Offensive basics known at first-boxer create (all 4 when fixed starters). */
  chosenMoves: string[];
  /** Player tapped the T calendar day. */
  calendarDiscovered: boolean;
  /**
   * Internal tutorial day counter (0 at start). Advances on train without
   * touching the save's normal `gameDate`.
   */
  tutorialDay: number;
  /** Show the end-of-tutorial congratulations once after completion. */
  completeMessagePending?: boolean;
  /**
   * One-shot flag: rest-cadence tip already shown while programming training.
   * Does not block the training flow.
   */
  restCadenceTipShown?: boolean;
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
    chosenMoves: [],
    calendarDiscovered: false,
    tutorialDay: 0,
    completeMessagePending: false,
    restCadenceTipShown: false,
  };
}

function migratePhase(phase: TutorialPhase | null): TutorialPhase | null {
  if (phase === "intro") return "manager_talk";
  // Legacy: old saves used train2/fight3 as aliases of fight2; keep real phases.
  return phase;
}

export function normalizeTutorialState(
  raw: TutorialState | undefined | null,
): TutorialState {
  if (!raw || typeof raw !== "object") return emptyTutorialState();
  const last =
    raw.lastFinishedFight === 1 ||
    raw.lastFinishedFight === 2 ||
    raw.lastFinishedFight === 3
      ? raw.lastFinishedFight
      : null;
  const phase = migratePhase(raw.phase ?? null);
  let status = raw.status ?? "inactive";
  // Old saves stuck with phase "done" but still "active" must unlock the UI.
  if (status === "active" && phase === "done") {
    status = "completed";
  }
  return {
    status,
    phase,
    boxerId: raw.boxerId ?? null,
    mailId: raw.mailId ?? null,
    fightIds: Array.isArray(raw.fightIds) ? raw.fightIds.filter(Boolean) : [],
    rivalIds: Array.isArray(raw.rivalIds) ? raw.rivalIds.filter(Boolean) : [],
    nutritionLocked: status === "active" ? Boolean(raw.nutritionLocked) : false,
    tournamentBonusPaid: Boolean(raw.tournamentBonusPaid),
    lastFinishedFight: last,
    chosenMoves: Array.isArray(raw.chosenMoves)
      ? raw.chosenMoves.filter(Boolean)
      : [],
    calendarDiscovered: Boolean(raw.calendarDiscovered),
    tutorialDay:
      typeof raw.tutorialDay === "number" && raw.tutorialDay >= 0
        ? Math.floor(raw.tutorialDay)
        : 0,
    completeMessagePending: Boolean(raw.completeMessagePending),
    restCadenceTipShown: Boolean(raw.restCadenceTipShown),
  };
}

/** Mark the tutorial finished and queue the congratulations banner. */
export function completeTutorialState(tutorial: TutorialState): TutorialState {
  return {
    ...tutorial,
    status: "completed",
    phase: "done",
    nutritionLocked: false,
    completeMessagePending: true,
  };
}

export function tutorialMailId(
  gymId: string,
  boxerId: string,
  variant: TutorialMailVariant = "intro",
): string {
  if (variant === "intro") return `tutorial:${gymId}:${boxerId}`;
  return `tutorial:${variant}:${gymId}:${boxerId}`;
}

export function buildTutorialInviteMail(input: {
  gymId: string;
  boxerId: string;
  date: string;
}): TutorialMail {
  const id = tutorialMailId(input.gymId, input.boxerId, "intro");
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
      variant: "intro",
    },
  };
}

export function buildTutorialInfoMail(input: {
  gymId: string;
  boxerId: string;
  date: string;
  variant: Exclude<TutorialMailVariant, "intro">;
  subject: string;
  body: string;
  fightIndex?: 1 | 2;
  report?: TutorialMail["payload"]["report"];
  training?: TutorialMail["payload"]["training"];
  rewards?: TutorialMail["payload"]["rewards"];
}): TutorialMail {
  return {
    id: tutorialMailId(input.gymId, input.boxerId, input.variant),
    gymId: input.gymId,
    date: input.date,
    read: false,
    kind: "tutorial",
    sender: tutorialConfig.mail.sender,
    subject: input.subject,
    status: "aceptada",
    payload: {
      body: input.body,
      tournamentLabel: tutorialConfig.tournamentLabel,
      boxerId: input.boxerId,
      variant: input.variant,
      ...(input.fightIndex ? { fightIndex: input.fightIndex } : {}),
      ...(input.report ? { report: input.report } : {}),
      ...(input.training ? { training: input.training } : {}),
      ...(input.rewards ? { rewards: input.rewards } : {}),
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

/**
 * Tutorial fights share the save's frozen gameDate (isolated bubble).
 * Index is kept for API compat; both map to `startDate`.
 */
export function fightDateForIndex(
  startDate: string,
  _index: 1 | 2 | 3,
): string {
  return startDate;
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

/**
 * Training is the next tutorial step: after fight 1 (train1 / Esquivar) or
 * after accepting the sponsor (train2 / libre).
 */
export function tutorialTrainingPending(tutorial: TutorialState): boolean {
  return (
    tutorial.status === "active" &&
    (tutorial.phase === "post_fight1" ||
      tutorial.phase === "train1" ||
      tutorial.phase === "train2")
  );
}

/** First tutorial training: force Esquivar + skill-unlock teaching. */
export function tutorialForceEsquivaTraining(
  tutorial: TutorialState,
): boolean {
  return (
    tutorial.status === "active" &&
    (tutorial.phase === "post_fight1" || tutorial.phase === "train1")
  );
}

/** Free training after sponsor (hide Ayer/Hoy/Mañ. strip). */
export function tutorialFreeTraining(tutorial: TutorialState): boolean {
  return tutorial.status === "active" && tutorial.phase === "train2";
}

/**
 * Soft tip while the player programs training (train1 path). Shown once;
 * never blocks navigation or confirm.
 */
export function tutorialRestCadenceTipPending(
  tutorial: TutorialState,
): boolean {
  return (
    tutorialTrainingPending(tutorial) && !tutorial.restCadenceTipShown
  );
}

/** Mark the rest-cadence tip as already shown (idempotent). */
export function markRestCadenceTipShown(
  tutorial: TutorialState,
): TutorialState {
  if (tutorial.restCadenceTipShown) return tutorial;
  return { ...tutorial, restCadenceTipShown: true };
}

export function tournamentBonusAmount(): number {
  return tutorialConfig.prizes.tournamentBonus;
}

export function tutorialPrizeNotes(): string {
  return tutorialConfig.prizes.notes;
}

export function remainingBasicMoves(chosen: readonly string[]): string[] {
  const set = new Set(chosen);
  return tutorialConfig.basicMoves.filter((m) => !set.has(m));
}

/** The bubble is over even if a stale save still says "active". */
function tutorialBubbleOpen(tutorial: TutorialState): boolean {
  return tutorialActive(tutorial) && tutorial.phase !== "done";
}

function isOfferedStep(tutorial: TutorialState): boolean {
  return tutorial.status === "offered" || tutorial.phase === "offered";
}

/** Profile (and edit form) of the tutorial boxer. */
export function tutorialBoxerProfilePath(tutorial: TutorialState): string {
  return tutorial.boxerId
    ? `/boxeadores/${tutorial.boxerId}/perfil`
    : "/boxeadores";
}

/** Isolated tutorial cup. Not listed in the career event catalog. */
export const TUTORIAL_TOURNAMENT_ID = "tutorial-novatos";
export const TUTORIAL_TOURNAMENT_CONFIG_ID = "tutorial_novatos";

/** Social category events only: `/social/categoria/<peso>/eventos`. */
export function isTutorialEventsPath(pathname: string): boolean {
  const path = (pathname.split("?")[0] ?? pathname).replace(/\/+$/, "") || "/";
  return /^\/social\/categoria\/[^/]+\/eventos$/.test(path);
}

/**
 * Routes allowed while the tutorial bubble is active: Inicio, Correo, the
 * tutorial boxer's profile and whatever the current step needs (tutorial
 * fights, training after fight 1). Everything else unlocks when it ends.
 */
export function tutorialRouteAllowed(
  tutorial: TutorialState,
  pathname: string,
): boolean {
  if (!tutorialBubbleOpen(tutorial)) return true;

  const path = (pathname.split("?")[0] ?? pathname).replace(/\/+$/, "") || "/";
  if (path === "/" || path === "/correo" || path.startsWith("/correo/")) {
    return true;
  }
  if (path === "/configuracion" || path === "/aviso-privacidad") {
    return true;
  }
  // Eventos de la categoría, Mis eventos y la ficha del torneo tutorial.
  // El resto de Social sigue cerrado.
  if (
    isTutorialEventsPath(path) ||
    /^\/social\/categoria\/[^/]+$/.test(path) ||
    path === "/eventos/mios"
  ) {
    return true;
  }
  if (path === `/torneo/${TUTORIAL_TOURNAMENT_ID}`) {
    return true;
  }

  if (path.startsWith("/boxeadores")) {
    // Saves without a linked boxer must not get stuck outside the roster.
    if (!tutorial.boxerId) return true;
    if (
      path === `/boxeadores/${tutorial.boxerId}` ||
      path === `/boxeadores/${tutorial.boxerId}/perfil`
    ) {
      return true;
    }
    // Post-create screen (perfil + correo buttons) lives on /boxeadores/nuevo.
    return isOfferedStep(tutorial) && path === "/boxeadores/nuevo";
  }

  if (path.startsWith("/evento/")) {
    const eventId = path.split("/")[2] ?? "";
    return tutorial.fightIds.includes(eventId);
  }

  if (path === "/entrenamiento" || path.startsWith("/entrenamiento/")) {
    return tutorialTrainingPending(tutorial);
  }

  return false;
}

export type TutorialNavUnlock =
  | "always"
  | "after_mail"
  | "train"
  | "profile"
  | "never";

export function tutorialNavItems(): {
  to: string;
  label: string;
  mark: string;
  end?: boolean;
  unlockWhen: TutorialNavUnlock;
}[] {
  return [
    { to: "/", label: "Inicio", mark: "I", end: true, unlockWhen: "always" },
    { to: "/correo", label: "Correo", mark: "C", unlockWhen: "always" },
    {
      to: "/boxeadores",
      label: "Boxeadores",
      mark: "B",
      // During the tutorial it opens the tutorial boxer's profile only.
      unlockWhen: "profile",
    },
    {
      to: "/entrenamiento",
      label: "Entrenamiento",
      mark: "E",
      unlockWhen: "train",
    },
    { to: "/finanzas", label: "Finanzas", mark: "F", unlockWhen: "never" },
    { to: "/tienda", label: "Tienda", mark: "T", unlockWhen: "never" },
    { to: "/ojeador", label: "Ojeador", mark: "O", unlockWhen: "never" },
    {
      to: "/patrocinadores",
      label: "Patrocinadores",
      mark: "R",
      unlockWhen: "never",
    },
    // Sidebar/drawer only — not in BOTTOM_NAV_PATHS.
    {
      to: "/social",
      label: "Social",
      mark: "S",
      unlockWhen: "never",
    },
    {
      to: "/configuracion",
      label: "Configuración",
      mark: "A",
      unlockWhen: "always",
    },
  ];
}

export function isTutorialNavUnlocked(
  tutorial: TutorialState,
  unlockWhen: TutorialNavUnlock,
): boolean {
  if (!tutorialBubbleOpen(tutorial)) return true;
  if (unlockWhen === "always" || unlockWhen === "profile") return true;
  if (unlockWhen === "never") return false;
  if (isOfferedStep(tutorial)) return false;
  if (unlockWhen === "after_mail") return true;
  return tutorialTrainingPending(tutorial);
}

/** Where a nav item points: Boxeadores opens the tutorial boxer's profile. */
export function tutorialNavTarget(
  tutorial: TutorialState,
  item: { to: string; unlockWhen: TutorialNavUnlock },
): string {
  if (item.unlockWhen === "profile" && tutorialBubbleOpen(tutorial)) {
    return tutorialBoxerProfilePath(tutorial);
  }
  return item.to;
}
