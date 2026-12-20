/**
 * Manager domain state keyed by Firebase uid.
 * localStorage is the offline cache; Firestore `saves/{uid}` is the cloud copy.
 */
import { create } from "zustand";
import {
  flushCloudPersist,
  scheduleCloudPersist,
  fetchCloudSave,
  writeCloudSave,
  cloudSavesEnabled,
} from "../lib/cloudSave";
import {
  flushPublicGymPublish,
  schedulePublicGymPublish,
} from "../lib/publicGym";
import {
  likeGymCallable,
  likeGymCloudErrorMessage,
  socialCloudEnabled,
} from "../lib/socialCloud";
import {
  boxerToDailySnapshot,
  claimDailyRewardCallable,
  dailyCloudEnabled,
  dailyCloudErrorMessage,
  enrollDailyEventCallable,
  fetchDailyBand,
  fetchDailyEntrants,
  listPendingDailyRewards,
  type DailyFighterSnapshot,
  type DailyRewardItem,
} from "../lib/dailyCloud";
import {
  resolveSaveSources,
  type SaveConflict,
} from "../lib/saveResolve";
import { parseManagerBackup } from "../lib/saveBackup";
import {
  roundsForEventType,
  type FighterProfile,
  type MatchEventType,
} from "@boxing-manager/sim-core/types";
import {
  baseWeight,
  canChangeClass,
  classLimitKg,
  defaultReach,
  feasibleClassChanges,
  weightClassLabel,
  weightOnDay,
} from "@boxing-manager/sim-core/body";
import {
  clampNutritionistDays,
  daysToReach,
  getPlan,
  normalizeNutrition,
  nutritionConfig,
  nutritionistHireCost,
  nutritionistUnlocked,
  settleWeight,
  withWeight,
  type Nutrition,
} from "@boxing-manager/sim-core/nutrition";
import {
  resolveWeighIn,
  weightLimitFor,
} from "@boxing-manager/sim-core/weighIn";
import { assessEventWeight } from "@boxing-manager/sim-core/eventWeight";
import {
  FIGHT_COOLDOWN_DAYS,
  fightRestBlock,
  fightSpacingConflict,
} from "@boxing-manager/sim-core/fightCooldown";
import {
  assessListingWeight,
  enrollmentFightDate,
  enrollmentWeightLimit,
  type EventListing,
} from "@boxing-manager/sim-core/championships";
import {
  applyMatchResult,
  autoResolveNpcMatches,
  closeRegistration,
  createTournamentInstance,
  desertEntrant,
  ensureDailyBandInstance,
  eventFightTime,
  furthestRoundReached,
  getDailyEventConfig,
  getEventConfig,
  isDailyEventConfig,
  isInsideEventFatigueShield,
  migrateTournaments,
  openInstanceForConfig,
  prizeForRound,
  registerEntrant,
  shouldCloseRegistration,
  type TournamentInstance,
} from "@boxing-manager/sim-core/events";
import {
  DAILY_EVENT_REGISTRATION_CLOSE_TIME,
  DAILY_EVENT_START_TIME,
  dailyEnrollmentDayKey,
  dailyFightsStarted,
} from "@boxing-manager/sim-core/serverTime";
import {
  authoritativeServerDateIso,
  authoritativeServerHm,
  canUseServerClockForGates,
  getServerInstant,
  serverClockEnforced,
  syncServerClock,
} from "../lib/serverClock";
import {
  circuitNpcPool,
  playerLevelScore,
} from "../data/tournaments";
import {
  generateRivalBatch,
  rivalsConfig,
  type GeneratedRival,
} from "@boxing-manager/sim-core/rivals";
import {
  advanceScouting,
  emptyScouting,
  freeSundaySearch,
  gymSearch,
  markDismissed,
  markSigned,
  normalizeScouting,
  startMission,
  type Prospect,
  type ScoutingState,
} from "@boxing-manager/sim-core/scouting";
import {
  clampPopularity,
  fighterRating,
  getSpecialEvent,
  resolveFightEconomy,
  type FightEconomyReport,
} from "@boxing-manager/sim-core/career";
import {
  addIncome,
  advanceGym,
  buyExtraSlot,
  canAddBoxer,
  chargeFine,
  clampGymPopularity,
  gymAlerts,
  initialGymState,
  migrateGymState,
  normalizeGymState,
  resolveGymFight,
  spendCash,
  upgradeGym,
  type GymFightReport,
  type GymState,
  type RosterEntry,
  type LegacyGymState,
  type WeeklyReport,
} from "@boxing-manager/sim-core/gym";
import {
  fireAreaStaff as fireAreaStaffIn,
  fireTrainer as fireTrainerIn,
  hireAreaStaff as hireAreaStaffIn,
  hireTrainer as hireTrainerIn,
  replaceTrainer as replaceTrainerIn,
  trainingBonusSources,
  upgradeFacility as upgradeFacilityIn,
} from "@boxing-manager/sim-core/gymStaff";
import {
  acceptMarketingOffer,
  buildMarketingHireOffer,
  declineMarketingOffer,
  dismissMarketingContract,
  updateMarketingContracts,
  type MarketingTarget,
} from "@boxing-manager/sim-core/marketing";
import { validateGymName } from "@boxing-manager/sim-core/moderation";
import {
  emptySocialState,
  isNpcSocialGymId,
  likeGym as likeGymIn,
  normalizeSocialState,
  socialKnownGymIds,
  syncNpcDailyLikes,
  type SocialState,
} from "@boxing-manager/sim-core/social";
import { freeSessionsFromFacilities } from "@boxing-manager/sim-core/staff";
import {
  addMail,
  advanceOffice,
  answerOffer as answerOfferIn,
  buildDailyEventInviteMail,
  emptyMailbox,
  markRead,
  stripFightReportMails,
  marketingMail,
  offerMail,
  openOffers,
  releaseBoxer,
  reportMail,
  seedOffers,
  syncAlerts,
  trainMail,
  unreadCount,
  type Mailbox,
  type Office,
  type OfficeContext,
} from "@boxing-manager/sim-core/mail";
import {
  answerStoryOffer,
  emptyStoryState,
  fightMafiaLoan,
  injuryBlocksTraining,
  normalizeStoryState,
  offerStoryEvents,
  payMafiaLoan,
  pruneStoryBuffs,
  storyBonusSources,
  storyFoodPerk,
  syncCashStory,
  type StoryRecruitSheet,
  type StoryState,
} from "@boxing-manager/sim-core/storyEvents";
import {
  buildTutorialInfoMail,
  buildTutorialInviteMail,
  completeTutorialState,
  emptyTutorialState,
  fightIndexOfEvent,
  isTutorialEvent,
  TUTORIAL_TOURNAMENT_CONFIG_ID,
  TUTORIAL_TOURNAMENT_ID,
  markRestCadenceTipShown,
  normalizeTutorialState,
  tournamentBonusAmount,
  tutorialConfig,
  tutorialFreeTraining,
  tutorialTrainingPending,
  type TutorialState,
} from "@boxing-manager/sim-core/tutorial";
import {
  applyTutorialSkillGains,
  clearTutorialCombos,
  equalizeTutorialRivalStats,
  grantTutorialCombos,
  pickTutorialRivalId,
  rivalStyleWeakTo,
  specialIds,
  tutorialFight1RivalPlans,
  tutorialFight2RivalPlans,
  tutorialFight3RivalPlans,
} from "../data/tutorialFlow";
import {
  EMPTY_ONBOARDING,
  ONBOARDING_EVENT_ID,
  ONBOARDING_PLAYER_ID,
  ONBOARDING_RIVAL_ID,
  buildOnboardingEvent,
  buildOnboardingFighters,
  normalizeOnboarding,
  type OnboardingState,
} from "../data/onboarding";
import {
  cancelContract as cancelSponsorContract,
  emptySponsorship,
  migrateSponsorship,
  foodSponsor,
  manualSponsorSearch,
  offerAfterEvent,
  settleContracts,
  sponsorStaff,
  trainingSponsor,
  type FightMethod,
  type FoodSponsor,
  type SponsorCandidate,
  type SponsorContract,
  type SponsorshipState,
  type SponsorStaffMember,
  type TrainingSponsor,
} from "@boxing-manager/sim-core/sponsors";
import {
  addDays,
  daysBetween,
  isPreFightDay,
  planCostBreakdown,
  runTrainingPlan,
  trainingHorizon,
  validateDay,
  type PlanCostBreakdown,
  type PlanFatigueOptions,
  type TrainingDay,
  type TrainingRunReport,
  type TrainingSession,
} from "@boxing-manager/sim-core/training";
import {
  NO_BOXER_STYLE,
  NOVICE_MOVE_SKILL,
} from "../data/boxerCreate";
import {
  advanceBoxerCalendar,
  advanceBoxerEconomy,
  boxerValor,
  economyOf,
  fromProfile,
  withEconomy,
  toProfile,
  withTrainingDefaults,
} from "../data/boxerTraining";
import {
  closeBoxerFatigueDay,
  dayLogSessionTypes,
  passFatigueDays,
  withFightFatigue,
} from "../data/boxerFatigue";
import { datedWeights, eatDays, type BoxerFood } from "../data/boxerNutrition";
import {
  finalizeDayLogEntry,
  trainMailBodyLines,
  trainedDayEntry,
} from "../data/dayReports";
import { withRivalNames } from "../data/fightHistory";
import {
  canFlushDailyTrainMail,
  detectBrowserTimezone,
  localDateInTimezone,
  queueTrainReports,
  resolvePlayerTimezone,
  trainBoxerReportFromDayLog,
  type PendingTrainMail,
} from "../data/playerTimezone";
import {
  enrichCircuitRival,
  mapLegacyRivalId,
  rivalDefaultPopularity,
  seedRivals,
  shouldDropLegacyRivalBoxer,
} from "../data/rivals";
import { normalizeGymLogo } from "../data/gymLogo";
import { normalizeGymLocation } from "../data/gymLocations";
import type {
  BoxerBodyFields,
  BoxerEconomyFields,
  BoxerNutritionFields,
  BoxerTrainingFields,
  DayLogEntry,
  LegacyBoxer,
  ManagerBoxer,
  ManagerEvent,
  ManagerGym,
  ManagerSnapshot,
  ScheduledTraining,
  StoredWeighIn,
} from "../data/types";
import {
  migrateLegacyPending,
  scheduledDay,
  scheduledOn,
  TRAINING_LOOKAHEAD_DAYS,
  trainingDateBlock,
  withoutScheduled,
  withScheduled,
} from "../data/trainingSchedule";
import {
  DAY_START_TIME,
  DEFAULT_FIGHT_TIME,
  eventTime,
  isFightReady,
} from "../data/fightClock";

/**
 * Backfill unlocks, training and economy fields for snapshots saved by older
 * versions, and date the weight on the game date: a weight saved for another
 * day is carried to it with the boxer's plan.
 */
function normalizeBoxer(
  b: LegacyBoxer | ManagerBoxer,
  gameDate: string,
): ManagerBoxer {
  const popularity =
    b.popularity ?? (b.isRival ? rivalDefaultPopularity(b.id) : undefined);
  return enrichCircuitRival(
    settleWeight(
      withTrainingDefaults(
        { ...b, ...(popularity !== undefined ? { popularity } : {}) },
        gameDate,
      ),
      gameDate,
    ),
  );
}

/** Local calendar date (YYYY-MM-DD) used to seed a new game clock. */
function todayIso(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

const STORAGE_PREFIX = "bm-manager-v1:";

/** Gym id used before the manager names a gym; re-keyed by setGym. */
const DEFAULT_GYM_ID = "gym";

function gymIdOf(gym: ManagerGym | null): string {
  return gym?.id ?? DEFAULT_GYM_ID;
}

function storageKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

function emptySnapshot(uid: string): ManagerSnapshot {
  const now = new Date().toISOString();
  const gameDate = todayIso();
  return {
    version: 1,
    uid,
    gym: null,
    boxers: seedRivals(gameDate, now),
    events: [],
    gameDate,
    gameTime: DAY_START_TIME,
    dayLog: [],
    trainingSchedule: [],
    gymState: initialGymState(gameDate),
    sponsorship: emptySponsorship(),
    mailbox: emptyMailbox(),
    scouting: emptyScouting(),
    story: emptyStoryState(),
    tutorial: emptyTutorialState(),
    tournaments: [],
    onboarding: { ...EMPTY_ONBOARDING },
    playerTimezone: resolvePlayerTimezone({
      browserTz: detectBrowserTimezone(),
    }),
    lastDailyTrainMailOn: null,
    pendingTrainMail: null,
    social: emptySocialState(),
    updatedAt: now,
  };
}

function mergeDayLog(
  existing: readonly DayLogEntry[],
  entries: readonly DayLogEntry[],
): DayLogEntry[] {
  const byDate = new Map<string, DayLogEntry>();
  for (const e of existing) byDate.set(e.date, { ...e, training: [...e.training] });
  for (const e of entries) {
    const prev = byDate.get(e.date);
    if (!prev) {
      byDate.set(e.date, { date: e.date, training: [...e.training] });
      continue;
    }
    const training = [...prev.training];
    for (const t of e.training) {
      const i = training.findIndex((x) => x.boxerId === t.boxerId);
      if (i >= 0) training[i] = t;
      else training.push(t);
    }
    byDate.set(e.date, { date: e.date, training });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function refundScheduled(
  state: GymState,
  entry: ScheduledTraining,
  boxerName: string,
  date: string,
  why: string,
): GymState {
  if (entry.paid <= 0) return state;
  return addIncome(state, {
    kind: "entrenamiento",
    label: `Devolución entrenamiento de ${boxerName} (${why})`,
    amount: entry.paid,
    date,
    boxerId: entry.boxerId,
  });
}

function trainingTypesForDay(
  dayLog: readonly DayLogEntry[],
  date: string,
): Record<string, string[][]> {
  const entry = dayLog.find((d) => d.date === date);
  if (!entry) return {};
  const out: Record<string, string[][]> = {};
  for (const t of entry.training) {
    if ((t.status ?? "trained") !== "trained") continue;
    const types = t.sessionTypes ?? [];
    out[t.boxerId] = [types];
  }
  return out;
}

function openEventOnDate(
  events: readonly ManagerEvent[],
  date: string,
): ManagerEvent | undefined {
  return events
    .filter(
      (e) =>
        e.date === date &&
        e.status !== "done" &&
        e.status !== "withdrawn",
    )
    .sort((a, b) => eventTime(a).localeCompare(eventTime(b)))[0];
}

/** Fatigue options of a gym boxer's training today (the store closes days itself). */
function trainingFatigueOptions(boxer: ManagerBoxer): PlanFatigueOptions {
  return { boxerId: boxer.id, restedOn: boxer.restedOn ?? null, closeLastDay: false };
}

/** Apply a training run to a stored boxer, overtraining injury included. */
function withTrainingResult(
  b: ManagerBoxer,
  profile: FighterProfile,
  report: TrainingRunReport,
): ManagerBoxer {
  const trained = fromProfile(b, profile);
  if (!report.injury || injuryBlocksTraining(b.injury, report.injury.date)) {
    return trained;
  }
  const { severity, untilDate, source } = report.injury;
  return { ...trained, injury: { severity, untilDate, source } };
}

function clearExpiredInjuries(boxers: ManagerBoxer[], date: string): ManagerBoxer[] {
  let changed = false;
  const out = boxers.map((b) => {
    if (!b.injury || date < b.injury.untilDate) return b;
    changed = true;
    return { ...b, injury: null };
  });
  return changed ? out : boxers;
}

function storyRecruitToBoxer(
  sheet: StoryRecruitSheet,
  gameDate: string,
  createdAt: string,
): ManagerBoxer {
  return withTrainingDefaults(
    {
      id: sheet.id,
      name: sheet.name,
      nickname: sheet.nickname,
      weightClass: sheet.weightClass,
      heightCm: sheet.heightCm,
      reachCm: sheet.reachCm,
      weightKg: sheet.weightKg,
      complexion: sheet.complexion,
      fuerza: sheet.fuerza,
      agilidad: sheet.agilidad,
      vitalidad: sheet.vitalidad,
      style: sheet.style,
      learnedGuards: sheet.learnedGuards,
      skills: sheet.skills,
      wins: 0,
      losses: 0,
      draws: 0,
      isRival: false,
      createdAt,
      age: sheet.age,
    },
    gameDate,
  );
}

/** After cash/date moves: mafia loan, game over, and one-shot story offers. */
function syncStoryWorld(input: {
  story: StoryState;
  gymState: GymState;
  mailbox: Mailbox;
  boxers: ManagerBoxer[];
  gymId: string;
  date: string;
}): {
  story: StoryState;
  gymState: GymState;
  mailbox: Mailbox;
  boxers: ManagerBoxer[];
} {
  const boxers = clearExpiredInjuries(input.boxers, input.date);
  let story = pruneStoryBuffs(input.story, input.date);
  let { gymState, mailbox } = input;
  ({ story, gymState, mailbox } = syncCashStory({
    story,
    gymState,
    mailbox,
    gymId: input.gymId,
    date: input.date,
  }));
  const offered = offerStoryEvents({
    story,
    mailbox,
    gymId: input.gymId,
    date: input.date,
    gymState,
    rosterSize: boxers.filter((b) => !b.isRival && !b.isOnboardingDemo).length,
  });
  return {
    story: offered.story,
    gymState,
    mailbox: offered.mailbox,
    boxers,
  };
}

function rosterEntries(boxers: readonly ManagerBoxer[]): RosterEntry[] {
  return boxers
    .filter((b) => !b.isRival && !b.isOnboardingDemo)
    .map((b) => ({ id: b.id, name: b.name, popularity: b.popularity }));
}

/** What sponsors look at in each boxer of the gym. */
function sponsorRoster(boxers: readonly ManagerBoxer[]): SponsorCandidate[] {
  return boxers
    .filter((b) => !b.isRival && !b.isOnboardingDemo)
    .map((b) => ({
      id: b.id,
      name: b.name,
      popularity: b.popularity,
      stats: { fuerza: b.fuerza, agilidad: b.agilidad, vitalidad: b.vitalidad },
      style: b.style,
      wins: b.wins,
      lastFightDate: b.lastFightDate,
    }));
}

function officeContext(
  gymId: string,
  boxers: readonly ManagerBoxer[],
  gymState: GymState,
): OfficeContext {
  return {
    gymId,
    seedKey: gymId,
    roster: sponsorRoster(boxers),
    gymPopularity: gymState.popularity,
  };
}

/** Mail the current debt and departure warnings (once per week each). */
function withAlertMail(
  mailbox: Mailbox,
  gymId: string,
  gymState: GymState,
  boxers: readonly ManagerBoxer[],
  gameDate: string,
): Mailbox {
  return syncAlerts(mailbox, gymAlerts(gymState, rosterEntries(boxers)), {
    gymId,
    date: gameDate,
    weekStart: gymState.weekStart,
  });
}

/**
 * Existing saves that already accepted the first sponsor while still on
 * sponsor_mail must unlock the rest of the game.
 */
function unstickTutorial(tutorial: TutorialState, mailbox: Mailbox): TutorialState {
  if (tutorial.status !== "active" || tutorial.phase !== "sponsor_mail") {
    return tutorial;
  }
  const accepted = mailbox.items.some(
    (m) => m.kind === "oferta" && m.status === "aceptada",
  );
  return accepted ? completeTutorialState(tutorial) : tutorial;
}

/**
 * Sponsorship and mail for a save made before them: the boxers' contracts
 * become the gym's, past weekly reports arrive as read mail and the gym gets
 * its first offer.
 */
function migrateOffice(
  gymId: string,
  legacy: readonly LegacyBoxer[],
  boxers: readonly ManagerBoxer[],
  gymState: GymState,
  gameDate: string,
): Office {
  const reports = gymState.reports.map((r) => ({ ...reportMail(r, gymId), read: true }));
  const ctx = officeContext(gymId, boxers, gymState);
  let office: Office = {
    sponsorship: migrateSponsorship(legacy, gymId),
    mailbox: addMail(emptyMailbox(), reports),
  };
  office = advanceOffice(office, gameDate, gameDate, ctx);
  return ctx.roster.length > 0 ? seedOffers(office, gameDate, ctx) : office;
}

function dailySnapshotToRival(
  snap: DailyFighterSnapshot,
  gameDate: string,
): ManagerBoxer {
  const limit = classLimitKg(snap.weightClass);
  const heightCm = 175;
  const complexion = "media";
  const weightKg =
    limit != null
      ? Math.max(1, limit - 1)
      : baseWeight(heightCm, complexion, snap.weightClass);
  return withTrainingDefaults(
    {
      id: snap.boxerId,
      name: snap.name,
      nickname: snap.nickname,
      weightClass: snap.weightClass,
      heightCm,
      reachCm: snap.reachCm ?? defaultReach(heightCm),
      weightKg,
      complexion,
      age: 26,
      fuerza: snap.primaries.fuerza,
      agilidad: snap.primaries.agilidad,
      vitalidad: snap.primaries.vitalidad,
      style: snap.style,
      learnedGuards: snap.learnedGuards,
      skills: snap.skills,
      combosSkill: snap.combosSkill,
      learnedCombos: snap.learnedCombos,
      popularity: 8,
      wins: 0,
      losses: 0,
      draws: 0,
      isRival: true,
      createdAt: new Date().toISOString(),
    },
    gameDate,
  );
}

/** A generated rival as a stored opponent (not part of the roster). */
function rivalToBoxer(r: GeneratedRival, gameDate: string, createdAt: string): ManagerBoxer {
  return withTrainingDefaults(
    {
      id: r.id,
      name: r.name,
      nickname: r.nickname,
      weightClass: r.weightClass,
      heightCm: r.heightCm,
      reachCm: r.reachCm,
      weightKg: r.weightKg,
      complexion: r.complexion,
      age: r.age,
      fuerza: r.fuerza,
      agilidad: r.agilidad,
      vitalidad: r.vitalidad,
      style: r.style,
      learnedGuards: r.learnedGuards,
      skills: r.skills,
      combosSkill: r.combosSkill,
      learnedCombos: r.learnedCombos,
      popularity: r.popularity,
      wins: r.wins,
      losses: r.losses,
      draws: r.draws,
      isRival: true,
      difficulty: r.difficulty,
      createdAt,
    },
    gameDate,
  );
}

/** A signed prospect joins the roster with the sheet the scout kept hidden. */
function prospectToBoxer(p: Prospect, gameDate: string, createdAt: string): ManagerBoxer {
  return withTrainingDefaults(
    {
      id: p.id,
      name: p.name,
      nickname: p.nickname,
      weightClass: p.weightClass,
      heightCm: p.heightCm,
      reachCm: p.reachCm,
      weightKg: p.weightKg,
      complexion: p.complexion,
      age: p.age,
      fuerza: p.fuerza,
      agilidad: p.agilidad,
      vitalidad: p.vitalidad,
      style: p.style,
      learnedGuards: p.learnedGuards,
      learnedStances: ["orthodox"],
      skills: p.skills,
      combosSkill: p.combosSkill,
      learnedCombos: p.learnedCombos,
      popularity: p.popularity,
      wins: p.wins,
      losses: p.losses,
      draws: p.draws,
      isRival: false,
      ...(p.traits ? { traits: p.traits } : {}),
      ...(p.lefty ? { lefty: true } : {}),
      ...(p.trainMovesBonus ? { trainMovesBonus: p.trainMovesBonus } : {}),
      ...(p.potential ? { potential: p.potential } : {}),
      createdAt,
    },
    gameDate,
  );
}

/** Scouts back by `toDate` leave their report in the mail. */
function withScouts(
  office: Office,
  scouting: ScoutingState,
  toDate: string,
  uid: string | null,
  gymId: string,
): { office: Office; scouting: ScoutingState } {
  const res = advanceScouting(scouting, office.mailbox, toDate, {
    gymId,
    seedKey: `${uid ?? ""}:${gymId}`,
  });
  return { office: { ...office, mailbox: res.mailbox }, scouting: res.scouting };
}

function rekeyGym<T extends { gymId: string }>(items: readonly T[], from: string, to: string): T[] {
  return items.map((x) => (x.gymId === from ? { ...x, gymId: to } : x));
}

/** Contracts and offers of the boxers who left end with a notice in the mail. */
function releaseAll(
  office: Office,
  boxers: readonly ManagerBoxer[],
  ids: readonly string[],
  reason: "despedido" | "salida",
  date: string,
  gymId: string,
): Office {
  return ids.reduce((o, id) => {
    const boxer = boxers.find((b) => b.id === id);
    return boxer ? releaseBoxer(o, { id, name: boxer.name }, reason, date, gymId) : o;
  }, office);
}

/** Pending fights of a boxer are over when he leaves. */
function isOpenEvent(e: ManagerEvent): boolean {
  return e.status !== "done" && e.status !== "withdrawn";
}

function openRankingEvents(events: readonly ManagerEvent[], boxerId: string): ManagerEvent[] {
  return events.filter(
    (e) => e.boxerId === boxerId && e.eventType === "ranking" && isOpenEvent(e),
  );
}

/** While changing class, the boxer cannot enter another ranking. */
function rankingEntryBlock(
  boxer: Pick<ManagerBoxer, "nutrition"> | undefined,
): string | null {
  if (!boxer?.nutrition.targetClass) return null;
  return `No puedes entrar a un ranking hasta llegar al peso de ${weightClassLabel(boxer.nutrition.targetClass)}.`;
}

/** Rest after the last fight, and spacing against the boxer's other fights. */
function fightEntryBlock(
  boxer: ManagerBoxer | undefined,
  events: readonly ManagerEvent[],
  tutorial: TutorialState,
  gameDate: string,
  date: string,
): string | null {
  if (!boxer || boxer.isRival) return null;
  const rest = fightRestBlock(boxer, gameDate);
  if (rest) return rest;
  const tutorialIds = new Set(tutorial.fightIds);
  const conflict = fightSpacingConflict(
    date,
    events
      .filter((e) => e.boxerId === boxer.id && isOpenEvent(e) && !tutorialIds.has(e.id))
      .map((e) => e.date),
  );
  return conflict
    ? `Ya tiene una pelea el ${conflict}. Entre peleas debe descansar ${FIGHT_COOLDOWN_DAYS} días.`
    : null;
}

function nutritionistEfficiency(gymState: GymState, gameDate: string): number {
  const until = gymState.nutritionistUntil;
  if (!until || gameDate >= until) return 1;
  return nutritionConfig.nutritionist.efficiencyMult;
}

/** Boxers that left the gym go away with their pending fights. */
function withoutDeparted(
  boxers: ManagerBoxer[],
  events: ManagerEvent[],
  departed: readonly string[],
): { boxers: ManagerBoxer[]; events: ManagerEvent[] } {
  if (departed.length === 0) return { boxers, events };
  const gone = new Set(departed);
  return {
    boxers: boxers.filter((b) => !gone.has(b.id)),
    events: events.filter((e) => !isOpenEvent(e) || !gone.has(e.boxerId)),
  };
}

/** Popularity the press department added to each boxer at the weekly closes. */
function withPressPopularity(
  boxers: ManagerBoxer[],
  gains: Record<string, number>,
): ManagerBoxer[] {
  if (Object.keys(gains).length === 0) return boxers;
  return boxers.map((b) =>
    gains[b.id] ? { ...b, popularity: clampPopularity(b.popularity + gains[b.id]!) } : b,
  );
}

function loadSnapshot(uid: string): ManagerSnapshot {
  try {
    const raw = localStorage.getItem(storageKey(uid));
    if (!raw) return emptySnapshot(uid);
    const parsed = JSON.parse(raw) as ManagerSnapshot;
    if (parsed.version !== 1 || parsed.uid !== uid) return emptySnapshot(uid);
    const gameDate = parsed.gameDate ?? todayIso();
    // Remap old default / tutorial rival ids onto the circuit set.
    const remappedEvents = (parsed.events ?? []).map((e) => ({
      ...e,
      rivalId: mapLegacyRivalId(e.rivalId),
    }));
    const remappedTutorial = parsed.tutorial
      ? {
          ...parsed.tutorial,
          rivalIds: (parsed.tutorial.rivalIds ?? []).map(mapLegacyRivalId),
        }
      : parsed.tutorial;
    const withoutLegacy = (parsed.boxers ?? []).filter(
      (b) => !shouldDropLegacyRivalBoxer(b),
    );
    // Ensure circuit rivals always present (idempotent).
    const existingIds = new Set(withoutLegacy.map((b) => b.id));
    const missing = seedRivals(gameDate).filter((r) => !existingIds.has(r.id));
    const boxers =
      missing.length > 0 ? [...withoutLegacy, ...missing] : withoutLegacy;
    // Drop duplicate rival seeds if somehow duplicated.
    const seen = new Set<string>();
    const deduped = boxers.filter((b) => {
      if (seen.has(b.id)) return false;
      seen.add(b.id);
      return true;
    });
    // Saves from before the manager: the boxers' balances become its cash.
    const legacy = deduped as LegacyBoxer[];
    const gymState = normalizeGymState(
      (parsed.gymState as LegacyGymState | undefined) ??
        migrateGymState(gameDate, legacy),
    );
    const normalized = legacy.map((b) => normalizeBoxer(b, gameDate));
    const gymId = gymIdOf(parsed.gym);
    const office: Office =
      parsed.sponsorship && parsed.mailbox
        ? { sponsorship: parsed.sponsorship, mailbox: parsed.mailbox }
        : migrateOffice(gymId, legacy, normalized, gymState, gameDate);
    const gym =
      parsed.gym == null
        ? parsed.gym
        : {
            ...normalizeGymLocation(parsed.gym),
            logo:
              parsed.gym.logo == null
                ? parsed.gym.logo
                : normalizeGymLogo(parsed.gym.logo),
          };
    return {
      ...parsed,
      gameDate,
      gym,
      gymState,
      boxers: normalized,
      events: withRivalNames(remappedEvents, normalized),
      scouting: normalizeScouting(parsed.scouting, gymState.popularity),
      sponsorship: office.sponsorship,
      mailbox: withAlertMail(
        stripFightReportMails(office.mailbox),
        gymId,
        gymState,
        normalized,
        gameDate,
      ),
      story: normalizeStoryState(parsed.story),
      tutorial: unstickTutorial(
        normalizeTutorialState(remappedTutorial),
        office.mailbox,
      ),
      onboarding: normalizeOnboarding(
        parsed.onboarding,
        normalized.some((b) => !b.isRival && !b.isOnboardingDemo),
      ),
      tournaments: migrateTournaments(parsed.tournaments),
      social: normalizeSocialState(parsed.social),
    };
  } catch {
    return emptySnapshot(uid);
  }
}

/** Best-effort localStorage write. Returns false when storage is blocked/full. */
function persist(snapshot: ManagerSnapshot): boolean {
  try {
    localStorage.setItem(storageKey(snapshot.uid), JSON.stringify(snapshot));
    return true;
  } catch {
    // Safari private mode / quota / security errors — keep in-memory state.
    return false;
  }
}

function newId(prefix: string): string {
  const uuid =
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${uuid}`;
}

function tournamentScoreMap(
  boxers: readonly ManagerBoxer[],
): Map<string, number> {
  const scores = new Map<string, number>();
  for (const b of boxers) {
    scores.set(b.id, b.valor ?? boxerValor(b));
  }
  return scores;
}

/**
 * Create ManagerEvent cards for scheduled matches that involve a player
 * boxer (player side is always `boxerId`). Skips matches that already have
 * a linked event.
 */
function materializePlayerMatches(input: {
  tournament: TournamentInstance;
  config: NonNullable<ReturnType<typeof getEventConfig>>;
  boxers: readonly ManagerBoxer[];
  gameDate: string;
  gameTime: string;
}): { tournament: TournamentInstance; events: ManagerEvent[] } {
  const playerIds = new Set(
    input.boxers
      .filter((b) => !b.isRival && !b.isOnboardingDemo)
      .map((b) => b.id),
  );
  const events: ManagerEvent[] = [];
  const fightTime = isDailyEventConfig(input.config)
    ? eventFightTime(input.config)
    : undefined;
  const skipWeigh = Boolean(input.config.skipWeighIn);
  const matches = input.tournament.matches.map((m) => {
    if (m.status !== "scheduled" || !m.boxerAId || !m.boxerBId) return m;
    if (m.managerEventId) return m;
    const aPlayer = playerIds.has(m.boxerAId);
    const bPlayer = playerIds.has(m.boxerBId);
    if (!aPlayer && !bPlayer) return m;
    const boxerId = aPlayer ? m.boxerAId : m.boxerBId;
    const rivalId = aPlayer ? m.boxerBId : m.boxerAId;
    const eventId = newId("event");
    const weightLimit = skipWeigh
      ? null
      : weightLimitFor({
          eventType: input.config.eventType,
          specialEventId: input.config.id,
          ...(input.config.weightClass
            ? { weightClass: input.config.weightClass }
            : {
                weightClass:
                  input.boxers.find((b) => b.id === boxerId)?.weightClass,
              }),
        });
    const time =
      fightTime ??
      (m.date <= input.gameDate ? input.gameTime : DEFAULT_FIGHT_TIME);
    events.push({
      id: eventId,
      date: m.date,
      time,
      eventType: input.config.eventType,
      rounds: input.config.rounds,
      boxerId,
      rivalId,
      specialEventId: input.config.id,
      tournamentId: input.tournament.id,
      tournamentMatchId: m.id,
      ...(weightLimit ? { weightLimit } : {}),
      status: "scheduled",
      createdAt: new Date().toISOString(),
    });
    return { ...m, managerEventId: eventId };
  });
  return {
    tournament: { ...input.tournament, matches },
    events,
  };
}

/**
 * Close an open tournament: fill NPCs, build bracket, auto-resolve NPC
 * bouts, and create ManagerEvent cards for player matches.
 */
function materializeTournamentClose(input: {
  tournament: TournamentInstance;
  config: NonNullable<ReturnType<typeof getEventConfig>>;
  closedOn: string;
  boxers: readonly ManagerBoxer[];
  gameDate: string;
  gameTime: string;
}): { tournament: TournamentInstance; events: ManagerEvent[] } {
  const playerIds = new Set(
    input.boxers
      .filter((b) => !b.isRival && !b.isOnboardingDemo)
      .map((b) => b.id),
  );
  const playerScores = input.tournament.entrants
    .filter((e) => e.status === "registered" && playerIds.has(e.boxerId))
    .map((e) => {
      const b = input.boxers.find((x) => x.id === e.boxerId);
      return playerLevelScore(
        b ?? {
          id: e.boxerId,
          popularity: 0,
          fuerza: 40,
          agilidad: 40,
          vitalidad: 40,
          skills: {},
          learnedGuards: [],
          aptitudes: {},
        },
      );
    });
  const closed = closeRegistration({
    tournament: input.tournament,
    config: input.config,
    closedOn: input.closedOn,
    playerScores,
    npcPool: circuitNpcPool(input.boxers),
    seedKey: `${input.tournament.id}:${input.closedOn}`,
  });
  let tournament = autoResolveNpcMatches(
    closed.tournament,
    input.config,
    tournamentScoreMap(input.boxers),
    `${input.tournament.id}:${input.closedOn}`,
  );
  return materializePlayerMatches({
    tournament,
    config: input.config,
    boxers: input.boxers,
    gameDate: input.gameDate,
    gameTime: input.gameTime,
  });
}

/** Auto-close open tournaments whose deadline or cupo is due. */
function closeDueTournaments(input: {
  tournaments: TournamentInstance[];
  boxers: readonly ManagerBoxer[];
  gameDate: string;
  gameTime: string;
  /** When advancing a day, force-close daily instances of the previous day. */
  forceCloseDailies?: boolean;
}): { tournaments: TournamentInstance[]; events: ManagerEvent[] } {
  const events: ManagerEvent[] = [];
  const serverHm =
    serverClockEnforced() && canUseServerClockForGates()
      ? authoritativeServerHm()
      : null;
  const tournaments = input.tournaments.map((t) => {
    if (t.status !== "open") return t;
    const config = getEventConfig(t.configId);
    if (!config) return t;
    const daily = isDailyEventConfig(config);
    const dailyForce =
      Boolean(input.forceCloseDailies) &&
      daily &&
      (t.dayKey ?? t.openedOn) < input.gameDate;
    // Daily + Firebase: wall-clock close uses Chile server HH:MM.
    const gateTime = daily && serverHm ? serverHm : input.gameTime;
    if (
      !dailyForce &&
      !shouldCloseRegistration(t, config, input.gameDate, gateTime)
    ) {
      return t;
    }
    const closedOn = daily ? (t.dayKey ?? t.openedOn) : input.gameDate;
    const closed = materializeTournamentClose({
      tournament: t,
      config,
      closedOn,
      boxers: input.boxers,
      gameDate: input.gameDate,
      gameTime: input.gameTime,
    });
    events.push(...closed.events);
    return closed.tournament;
  });
  return { tournaments, events };
}

function maybeSendDailyInvite(
  mailbox: Mailbox,
  gymId: string,
  date: string,
): Mailbox {
  const daily = getDailyEventConfig();
  if (!daily) return mailbox;
  return addMail(mailbox, [
    buildDailyEventInviteMail({
      gymId,
      date,
      eventConfigId: daily.id,
      eventLabel: daily.label,
      registrationCloseTime:
        daily.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME,
      eventStartTime: daily.eventStartTime ?? DAILY_EVENT_START_TIME,
    }),
  ]);
}

type ManagerState = {
  uid: string | null;
  gym: ManagerGym | null;
  boxers: ManagerBoxer[];
  events: ManagerEvent[];
  /** In-game calendar date (YYYY-MM-DD). */
  gameDate: string;
  /** In-game clock `HH:MM`. */
  gameTime: string;
  /** Past-day training reports for the calendar strip. */
  dayLog: DayLogEntry[];
  /** Training scheduled per boxer and future game date. */
  trainingSchedule: ScheduledTraining[];
  /** Manager's cash, gym level, slots, popularity and weekly finances. */
  gymState: GymState;
  /** Sponsor contracts and history of the gym. */
  sponsorship: SponsorshipState;
  mailbox: Mailbox;
  /** Scouts that are away (their reports arrive in the mail). */
  scouting: ScoutingState;
  /** Mafia loan, popularity offers and temporary story buffs. */
  story: StoryState;
  /** Player real-world IANA timezone for daily training mails. */
  playerTimezone: string;
  /** Real local date of the last daily training mail. */
  lastDailyTrainMailOn: string | null;
  /** Training digest waiting for the next local midnight. */
  pendingTrainMail: PendingTrainMail | null;
  /** Skippable post-onboarding tutorial tournament. */
  tutorial: TutorialState;
  /** First-run demo fight, intro and optional logo. */
  onboarding: OnboardingState;
  /** Inscription tournaments (EventConfig instances). */
  tournaments: TournamentInstance[];
  /** Social likes and NPC gym counters. */
  social: SocialState;
  /**
   * Give a like to another gym.
   * Real gyms: Cloud Function (1/from→to per America/Santiago day).
   * NPC fill / demo: local sim-core (no fame to the player from NPCs).
   */
  likeSocialGym: (
    targetGymId: string,
  ) => Promise<
    | { ok: true; fameGranted: number; targetKind: "player" | "npc" }
    | { ok: false; reason: string }
  >;
  /** Apply today's NPC likes if the calendar moved (also on hydrate). */
  syncSocialDay: () => void;
  hydrated: boolean;
  /** When local and cloud both have progress and clocks diverge. */
  saveConflict: SaveConflict | null;
  /** Sync local-only (tests / demo). Prefer `hydrateForUid` after Auth. */
  loadForUid: (uid: string) => void;
  /** Resolve local + Firestore save, then hydrate. */
  hydrateForUid: (uid: string) => Promise<void>;
  /** Player choice after `saveConflict`. */
  resolveSaveConflict: (choice: "local" | "cloud") => Promise<void>;
  /** Current snapshot for export backup. */
  exportSnapshot: () => ManagerSnapshot | null;
  /** Replace the current save from a JSON backup (same uid). */
  importSnapshot: (
    raw: unknown,
  ) => { ok: true } | { ok: false; reason: string };
  /** Flush pending cloud write + public gym denorm (logout / tests). */
  flushCloudSave: () => Promise<void>;
  clear: () => void;
  /** Create the demo fighters and the opening fight if the career has no boxer yet. */
  beginOnboardingDemo: () => void;
  /** Store the demo result without touching the career calendar or money. */
  finishOnboardingFight: (result: NonNullable<ManagerEvent["result"]>) => void;
  /** Mark the logo step done, whether the player saved a shield or skipped it. */
  finishOnboardingLogo: () => void;
  setGym: (input: {
    name: string;
    city: string;
    country: string;
    countryId?: string | null;
    cityId?: string | null;
    region?: string | null;
    regionId?: string | null;
    logoUrl?: string | null;
    logo?: ManagerGym["logo"];
    /** Explicit IANA timezone; otherwise browser + country/city. */
    playerTimezone?: string | null;
  }) => ManagerGym | null;
  /** Persist / refresh player timezone (browser or country+city). */
  setPlayerTimezone: (tz: string) => void;
  /**
   * Send pending daily train report if local midnight passed in player TZ.
   * `now` is injectable for tests.
   */
  flushDailyTrainMail: (now?: Date) => boolean;
  addBoxer: (input: Omit<ManagerBoxer, "id" | "createdAt" | "isRival" | "wins" | "losses" | "draws" | "difficulty" | keyof BoxerTrainingFields | keyof BoxerEconomyFields | keyof BoxerBodyFields | keyof BoxerNutritionFields> & Partial<BoxerTrainingFields> & Partial<BoxerBodyFields> & {
    wins?: number;
    losses?: number;
    draws?: number;
    /** Offensive basics at tutorial first-boxer create (all 4 when fixed). */
    tutorialChosenMoves?: string[];
  }) => ManagerBoxer;
  updateBoxer: (
    id: string,
    patch: Partial<
      Pick<
        ManagerBoxer,
        | "name"
        | "nickname"
        | "heightCm"
        | "reachCm"
        | "complexion"
        | "faceId"
        | "face"
        | "fuerza"
        | "agilidad"
        | "vitalidad"
        | "style"
        | "learnedGuards"
        | "skills"
        | "movePresets"
        | "primaryMovePresetId"
      >
    >,
  ) => void;
  /** Fire a boxer: his contracts end without penalty and his offers are deleted. */
  deleteBoxer: (id: string) => void;
  /** Random rivals of a weight class and difficulty, added to the opponents. */
  generateRivals: (input: {
    weightClass: string;
    difficulty: string;
  }) => ManagerBoxer[];
  /** Send a scout away: pays the fee; his report arrives in the mail. */
  hireScout: (input: {
    scoutId: string;
    weightClass: string | null;
  }) => { ok: true; returnsOn: string } | { ok: false; reason: string };
  /** Free Sunday search: instant report; a full roster only blocks the signing. */
  freeScoutSearch: (input?: {
    weightClass?: string | null;
  }) => { ok: true; mailId: string } | { ok: false; reason: string };
  /** Free search in the own gym (cooldown in game days); the find arrives in the mail. */
  searchGymBoxer: () => { ok: true; mailId: string } | { ok: false; reason: string };
  /** Sign the prospect of a scout report: needs a free slot; reveals the full sheet. */
  signProspect: (
    mailId: string,
  ) => { ok: true; boxer: ManagerBoxer } | { ok: false; reason: string };
  /** Decline a prospect: removes from the open list; no hire, no refund. */
  dismissProspect: (
    mailId: string,
  ) => { ok: true } | { ok: false; reason: string };
  /** Cancel a sponsor contract anytime (fame penalty, lose benefits). */
  cancelSponsor: (
    contractId: string,
  ) => { ok: true; text: string } | { ok: false; reason: string };
  /** Free manual sponsor search (1×/week, reset Wednesday). */
  searchSponsors: () =>
    | { ok: true; text: string; offers: number }
    | { ok: false; reason: string };
  /** True once the free create-boxer slot was used (gym → primer boxeador). */
  freeBoxerUsed: () => boolean;
  /** Weigh-in of an event with a weight limit (once per event). */
  weighInEvent: (
    id: string,
  ) => { ok: true; result: StoredWeighIn } | { ok: false; reason: string };
  /** Change the food plan and/or quality of a boxer. Pass goalKg when setting a cut/gain. */
  setNutrition: (
    id: string,
    patch: Partial<
      Pick<Nutrition, "plan" | "quality" | "goalKg" | "targetClass" | "scope" | "scopeEndsOn">
    >,
  ) => { ok: true } | { ok: false; reason: string };
  /**
   * Enroll a boxer in an Events-tab listing: weight gate, optional sensible
   * nutrition plan; ranking/legacy create a fight card, tournaments register
   * into an inscription pool (fights appear when registration closes).
   */
  enrollInListing: (input: {
    listing: EventListing;
    boxerId: string;
    rivalId: string;
  }) => Promise<
    | {
        ok: true;
        event?: ManagerEvent;
        notice: string;
        planApplied: boolean;
        tournamentId?: string;
      }
    | { ok: false; reason: string }
  >;
  /** Desert an open/in-progress tournament inscription (lose fee + fame). */
  desertTournament: (
    tournamentId: string,
    boxerId: string,
  ) => { ok: true; notice: string } | { ok: false; reason: string };
  /** Pending velada rewards from Firestore (cloud only). */
  pendingDailyRewards: DailyRewardItem[];
  /** Pull the enrolled cloud velada band into local tournament/events. */
  syncCloudDailyBand: () => Promise<void>;
  /** Refresh pending velada prize mails from the server. */
  syncDailyRewards: () => Promise<void>;
  /** Claim a velada prize (idempotent); applies cash/fame locally. */
  claimDailyReward: (
    rewardId: string,
  ) => Promise<
    | { ok: true; cash: number; fame: number; alreadyClaimed: boolean }
    | { ok: false; reason: string }
  >;
  /** Last cloud daily enrollment (UI bracket). */
  cloudDailyEnrollment: {
    dayKey: string;
    bandKey: string;
    boxerId: string;
    gymId: string;
  } | null;
  /** Head for another feasible class: sets the plan and the goal weight. */
  startClassChange: (
    id: string,
    targetClass: string,
    opts?: { confirmLeaveRanking?: boolean },
  ) =>
    | { ok: true; goalKg: number; days: number | null; leftRanking?: boolean }
    | {
        ok: false;
        needsConfirm: true;
        rankingLabel: string;
        message: string;
      }
    | { ok: false; reason: string };
  /** Stop heading to another class and keep the weight. */
  cancelClassChange: (id: string) => void;
  /** Move the boxer to the class his weight is already in. */
  changeWeightClass: (
    id: string,
    targetClass: string,
  ) =>
    | { ok: true; from: string; to: string; openEvents: number }
    | { ok: false; reason: string };
  /** Hire a day-nutritionist (fame unlock) to speed weight change. */
  hireNutritionist: (
    days: number,
  ) => { ok: true; until: string; cost: number } | { ok: false; reason: string };
  /** Why a boxer cannot enter a ranking right now, if blocked. */
  rankingEntryBlock: (boxerId: string) => string | null;
  /** Sponsor discounting the gym's food today, if any. */
  foodSponsorToday: () => FoodSponsor | null;
  /** True when every boxer slot of the gym is taken. */
  rosterFull: () => boolean;
  buyGymSlot: () => { ok: true } | { ok: false; reason: string };
  upgradeGymLevel: () => { ok: true } | { ok: false; reason: string };
  hireTrainer: (id: string) => { ok: true } | { ok: false; reason: string };
  fireTrainer: (id: string) => { ok: true } | { ok: false; reason: string };
  /** Fire one trainer and hire another in a single step. */
  replaceTrainer: (
    fireId: string,
    hireId: string,
  ) => { ok: true } | { ok: false; reason: string };
  /** Buy a facility or upgrade it by one level. */
  upgradeFacility: (id: string) => { ok: true } | { ok: false; reason: string };
  hireAreaStaff: (
    role: "kinesiologo" | "nutricionista",
  ) => { ok: true } | { ok: false; reason: string };
  fireAreaStaff: (
    role: "kinesiologo" | "nutricionista",
  ) => { ok: true } | { ok: false; reason: string };
  /** Hire a playable marketing contract (requires marketing area active). */
  hireMarketing: (
    level: number,
    target: MarketingTarget,
  ) => { ok: true } | { ok: false; reason: string };
  dismissMarketing: (contractId: string) => { ok: true } | { ok: false; reason: string };
  answerMarketingOffer: (
    mailId: string,
    accept: boolean,
  ) => { ok: true } | { ok: false; reason: string };
  createEvent: (input: {
    date: string;
    /** Fight clock `HH:MM`; defaults to 21:00. */
    time?: string;
    eventType: MatchEventType;
    rounds?: number;
    boxerId: string;
    rivalId: string;
    /**
     * Skip the enrollment weight gate (tests / rare admin). Normal UI never
     * sets this — impossible cuts must fail with a clear Spanish error.
     */
    allowWeightMiss?: boolean;
    specialEventId?: string;
    /** Weight class limit of a normal fight; tournaments bring their own. */
    weightClass?: string;
  }) => ManagerEvent;
  updateEvent: (id: string, patch: Partial<ManagerEvent>) => void;
  finishEvent: (
    id: string,
    result: NonNullable<ManagerEvent["result"]>,
  ) => void;
  /**
   * Dev: advance to the start of the next day. If that day has a scheduled
   * fight, jumps the clock to the fight time and returns its id.
   */
  advanceToNextDay: () =>
    | { ok: true; gameDate: string; gameTime: string; fightEventId?: string }
    | { ok: false; reason: string };
  /** True when the game clock has reached the event's date/time. */
  isEventReady: (eventId: string) => boolean;
  /** Scheduled (not done) fight dates of a boxer after the current game date. */
  upcomingFightDates: (boxerId: string) => string[];
  /** Nearest upcoming scheduled event of a boxer (strictly after gameDate). */
  nextEvent: (boxerId: string) => ManagerEvent | undefined;
  /** Id of the current gym (contracts and mail are keyed by it). */
  gymId: () => string;
  unreadMail: () => number;
  readMail: (id: string) => void;
  /** Accept or decline a sponsor offer (or renewal) received by mail. */
  answerOffer: (
    mailId: string,
    accept: boolean,
  ) =>
    | { ok: true; contract?: SponsorContract; tutorialCompleted?: boolean }
    | { ok: false; reason: string };
  /** Dismiss the end-of-tutorial congratulations banner. */
  dismissTutorialCompleteMessage: () => void;
  /** Accept or decline a popularity / roster story offer. */
  answerStoryMail: (
    mailId: string,
    accept: boolean,
  ) => { ok: true; boxer?: ManagerBoxer } | { ok: false; reason: string };
  /** Accept the tutorial intro mail and schedule fight 1 (time bubble). */
  acceptTutorial: (
    mailId: string,
  ) => { ok: true; fightIds: string[] } | { ok: false; reason: string };
  /** Skip the tutorial from mail or any tutorial screen. */
  skipTutorial: () => { ok: true } | { ok: false; reason: string };
  /** Close manager pep talk and open fight 1 prep. */
  acknowledgeTutorialIntro: () =>
    | { ok: true; eventId: string }
    | { ok: false; reason: string };
  /** Close post-fight-1 talk and unlock training. */
  acknowledgeTutorialPostFight1: () =>
    | { ok: true }
    | { ok: false; reason: string };
  /**
   * Tutorial training: unlock remaining basics without advancing gameDate.
   * Schedules fight 2 on the same frozen date and sends a training report mail.
   */
  runTutorialTraining: (trainedMoves?: string[]) =>
    | {
        ok: true;
        fromDate: string;
        toDate: string;
        nextEventId: string;
        grantedCombos?: string[];
        dayChange?: boolean;
        fight3?: boolean;
      }
    | { ok: false; reason: string };
  /** After sponsor: free train → +1 day → schedule fight 3. */
  runTutorialTrain2ToFight3: () =>
    | {
        ok: true;
        fromDate: string;
        toDate: string;
        nextEventId: string;
        grantedCombos?: string[];
        dayChange?: boolean;
        fight3?: boolean;
      }
    | { ok: false; reason: string };
  /** Player tapped the calendar T marker — opens sponsor mail (legacy path). */
  discoverTutorialCalendar: () => { ok: true } | { ok: false; reason: string };
  /** One-shot rest-cadence tip while programming tutorial training. */
  markTutorialRestCadenceTipShown: () => void;
  /** After forced sponsor step: continue to train2 (not end). */
  acknowledgeTutorialSponsor: () => { ok: true } | { ok: false; reason: string };
  /** Sync rival style on fight 2 when the player picks a style. */
  syncTutorialRivalStyle: (
    playerStyle: string,
  ) => { ok: true } | { ok: false; reason: string };
  /** Pay the active mafia collection. */
  payMafia: () => { ok: true } | { ok: false; reason: string };
  /** Special fight vs the mafia boxer (always a loss; forgives the loan). */
  fightMafia: (
    boxerId: string,
  ) =>
    | { ok: true; summary: string; rounds: number }
    | { ok: false; reason: string };
  /** Accept the open renewal offer of a contract. */
  renewContract: (
    contractId: string,
  ) => { ok: true; contract?: SponsorContract } | { ok: false; reason: string };
  /** Sponsor paying part of today's paid training sessions, if any. */
  trainingSponsorToday: () => TrainingSponsor | null;
  /** Staff lent to the gym by its sponsors today. */
  sponsorStaffToday: () => SponsorStaffMember[];
  /**
   * Apply today's training (`days[0]`) without advancing the game clock. Any
   * later day becomes a dated entry in `trainingSchedule` (today + i).
   */
  trainBoxer: (
    boxerId: string,
    days: TrainingDay[],
  ) =>
    | {
        ok: true;
        report: TrainingRunReport;
        fromDate: string;
        /** Same as fromDate — assigning a plan does not move the clock. */
        toDate: string;
        /** Always empty here; weekly closes happen on pass-day. */
        weeklyReports: WeeklyReport[];
        departed: string[];
        /** Food is charged when the day is passed, not when planning. */
        food: BoxerFood[];
        /** How many later days were scheduled. */
        scheduledDays: number;
      }
    | { ok: false; reason: string };
  /** Schedule (and pay) one future day; it resolves when that day arrives. */
  scheduleTraining: (
    boxerId: string,
    date: string,
    sessions: TrainingSession[],
  ) =>
    | { ok: true; entry: ScheduledTraining; costBreakdown: PlanCostBreakdown }
    | { ok: false; reason: string };
  /** Remove a future day and refund what it cost. */
  cancelScheduledTraining: (
    boxerId: string,
    date: string,
  ) => { ok: true; refunded: number } | { ok: false; reason: string };
  getBoxer: (id: string) => ManagerBoxer | undefined;
  getEvent: (id: string) => ManagerEvent | undefined;
  roster: () => ManagerBoxer[];
  rivals: () => ManagerBoxer[];
};

function commit(
  set: (partial: Partial<ManagerState>) => void,
  get: () => ManagerState,
  patch: Partial<
    Pick<
      ManagerState,
      | "gym"
      | "boxers"
      | "events"
      | "gameDate"
      | "gameTime"
      | "dayLog"
      | "trainingSchedule"
      | "gymState"
      | "sponsorship"
      | "mailbox"
      | "scouting"
      | "story"
      | "tutorial"
      | "tournaments"
      | "onboarding"
      | "playerTimezone"
      | "lastDailyTrainMailOn"
      | "pendingTrainMail"
      | "social"
      | "cloudDailyEnrollment"
    >
  >,
): boolean {
  const {
    uid,
    gym,
    boxers,
    events,
    gameDate,
    gameTime,
    dayLog,
    trainingSchedule,
    gymState,
    sponsorship,
    mailbox,
    scouting,
    story,
    tutorial,
    tournaments,
    onboarding,
    playerTimezone,
    lastDailyTrainMailOn,
    pendingTrainMail,
    social,
    cloudDailyEnrollment,
  } = get();
  // Without a uid, persist would write under a null key and leave React
  // state unchanged — callers (e.g. CreateGymPage) would look like a no-op.
  if (!uid) return false;
  const nextGym = patch.gym !== undefined ? patch.gym : gym;
  const nextDate = patch.gameDate ?? gameDate;
  const nextBoxers = datedWeights(patch.boxers ?? boxers, nextDate);
  const nextGymState = patch.gymState ?? gymState;
  const next = {
    version: 1 as const,
    uid,
    gym: nextGym,
    boxers: nextBoxers,
    events: patch.events ?? events,
    gameDate: nextDate,
    gameTime: patch.gameTime ?? gameTime,
    dayLog: patch.dayLog ?? dayLog,
    trainingSchedule: patch.trainingSchedule ?? trainingSchedule,
    gymState: nextGymState,
    sponsorship: patch.sponsorship ?? sponsorship,
    scouting: patch.scouting ?? scouting,
    story: patch.story ?? story,
    tutorial: patch.tutorial ?? tutorial,
    tournaments: patch.tournaments ?? tournaments,
    onboarding: patch.onboarding ?? onboarding,
    playerTimezone: patch.playerTimezone ?? playerTimezone,
    lastDailyTrainMailOn:
      patch.lastDailyTrainMailOn !== undefined
        ? patch.lastDailyTrainMailOn
        : lastDailyTrainMailOn,
    pendingTrainMail:
      patch.pendingTrainMail !== undefined
        ? patch.pendingTrainMail
        : pendingTrainMail,
    social: patch.social ?? social,
    cloudDailyEnrollment:
      patch.cloudDailyEnrollment !== undefined
        ? patch.cloudDailyEnrollment
        : cloudDailyEnrollment,
    mailbox: withAlertMail(
      patch.mailbox ?? mailbox,
      gymIdOf(nextGym),
      nextGymState,
      nextBoxers,
      nextDate,
    ),
    updatedAt: new Date().toISOString(),
  } satisfies ManagerSnapshot;
  // Always update memory when uid is present. Persist is best-effort so a
  // blocked localStorage cannot throw out of setGym / AuthProvider hydrate.
  persist(next);
  scheduleCloudPersist(uid, next);
  if (next.gym) {
    schedulePublicGymPublish(uid, next.gym, next.boxers);
  }
  set({
    gym: next.gym,
    boxers: next.boxers,
    events: next.events,
    gameDate: next.gameDate,
    gameTime: next.gameTime ?? DAY_START_TIME,
    dayLog: next.dayLog ?? [],
    trainingSchedule: next.trainingSchedule ?? [],
    gymState: next.gymState,
    sponsorship: next.sponsorship,
    mailbox: next.mailbox,
    scouting: next.scouting,
    story: next.story,
    tutorial: next.tutorial,
    tournaments: next.tournaments ?? [],
    onboarding: next.onboarding ?? EMPTY_ONBOARDING,
    playerTimezone: next.playerTimezone ?? playerTimezone,
    lastDailyTrainMailOn: next.lastDailyTrainMailOn ?? null,
    pendingTrainMail: next.pendingTrainMail ?? null,
    social: next.social ?? emptySocialState(),
    cloudDailyEnrollment: next.cloudDailyEnrollment ?? null,
  });
  return true;
}

export const useManagerStore = create<ManagerState>((set, get) => ({
  uid: null,
  gym: null,
  boxers: [],
  events: [],
  gameDate: todayIso(),
  gameTime: DAY_START_TIME,
  dayLog: [],
  trainingSchedule: [],
  gymState: initialGymState(todayIso()),
  sponsorship: emptySponsorship(),
  mailbox: emptyMailbox(),
  scouting: emptyScouting(),
  story: emptyStoryState(),
  tutorial: emptyTutorialState(),
  tournaments: [],
  onboarding: { ...EMPTY_ONBOARDING },
  social: emptySocialState(),
  playerTimezone: resolvePlayerTimezone({
    browserTz: detectBrowserTimezone(),
  }),
  lastDailyTrainMailOn: null,
  pendingTrainMail: null,
  hydrated: false,
  saveConflict: null,
  pendingDailyRewards: [],
  cloudDailyEnrollment: null,

  loadForUid: (uid) => {
    const snap = loadSnapshot(uid);
    const gameDate = snap.gameDate ?? todayIso();
    const gameTime = snap.gameTime ?? DAY_START_TIME;
    const dayLog = snap.dayLog ?? [];
    const trainingSchedule = migrateLegacyPending(
      snap.pendingTraining,
      snap.trainingSchedule,
    );
    const playerTimezone = resolvePlayerTimezone({
      existing: snap.playerTimezone,
      browserTz: detectBrowserTimezone(),
      countryId: snap.gym?.countryId,
      cityId: snap.gym?.cityId,
    });
    const lastDailyTrainMailOn = snap.lastDailyTrainMailOn ?? null;
    const pendingTrainMail = snap.pendingTrainMail ?? null;
    const tournaments = migrateTournaments(snap.tournaments);
    const social = normalizeSocialState(snap.social);
    set({
      uid,
      gym: snap.gym,
      boxers: snap.boxers,
      events: snap.events,
      gameDate,
      gameTime,
      dayLog,
      trainingSchedule,
      gymState: snap.gymState ?? initialGymState(gameDate),
      sponsorship: snap.sponsorship ?? emptySponsorship(),
      mailbox: snap.mailbox ?? emptyMailbox(),
      scouting: snap.scouting ?? emptyScouting(),
      story: normalizeStoryState(snap.story),
      tutorial: normalizeTutorialState(snap.tutorial),
      onboarding: normalizeOnboarding(
        snap.onboarding,
        snap.boxers.some((b) => !b.isRival && !b.isOnboardingDemo),
      ),
      tournaments,
      social,
      playerTimezone,
      lastDailyTrainMailOn,
      pendingTrainMail,
      hydrated: true,
      saveConflict: null,
      cloudDailyEnrollment: snap.cloudDailyEnrollment ?? null,
    });
    const { pendingTraining: _legacyPending, ...rest } = snap;
    void _legacyPending;
    persist({
      ...rest,
      gameDate,
      gameTime,
      dayLog,
      trainingSchedule,
      tournaments,
      social,
      playerTimezone,
      lastDailyTrainMailOn,
      pendingTrainMail,
      cloudDailyEnrollment: snap.cloudDailyEnrollment ?? null,
      onboarding: normalizeOnboarding(
        snap.onboarding,
        snap.boxers.some((b) => !b.isRival && !b.isOnboardingDemo),
      ),
    });
    // After hydrate, flush any digest waiting past local midnight.
    get().flushDailyTrainMail();
  },

  hydrateForUid: async (uid) => {
    set({ uid, hydrated: false, saveConflict: null });
    const local = loadSnapshot(uid);
    let cloudSnapshot: ManagerSnapshot | null = null;
    if (cloudSavesEnabled()) {
      try {
        const cloud = await fetchCloudSave(uid);
        cloudSnapshot = cloud?.snapshot ?? null;
      } catch {
        // Offline / permission — keep local cache.
        cloudSnapshot = null;
      }
    }

    const resolved = resolveSaveSources(local, cloudSnapshot);
    if (resolved.kind === "conflict") {
      set({ uid, saveConflict: resolved.conflict, hydrated: false });
      return;
    }

    persist(resolved.snapshot);
    get().loadForUid(uid);

    if (resolved.upload && cloudSavesEnabled()) {
      const normalized = loadSnapshot(uid);
      try {
        await writeCloudSave(uid, normalized, {
          ...(resolved.migratedFromLocal
            ? { migratedFromLocal: true }
            : {}),
        });
      } catch {
        scheduleCloudPersist(uid, normalized, {
          ...(resolved.migratedFromLocal
            ? { migratedFromLocal: true }
            : {}),
          debounceMs: 0,
        });
      }
    }
  },

  resolveSaveConflict: async (choice) => {
    const conflict = get().saveConflict;
    const uid = get().uid;
    if (!conflict || !uid) return;
    const chosen = choice === "local" ? conflict.local : conflict.cloud;
    persist({ ...chosen, uid, version: 1 });
    set({ saveConflict: null });
    get().loadForUid(uid);
    if (cloudSavesEnabled()) {
      const normalized = loadSnapshot(uid);
      try {
        await writeCloudSave(uid, normalized);
      } catch {
        scheduleCloudPersist(uid, normalized, { debounceMs: 0 });
      }
    }
  },

  exportSnapshot: () => {
    const uid = get().uid;
    if (!uid) return null;
    return loadSnapshot(uid);
  },

  importSnapshot: (raw) => {
    const uid = get().uid;
    if (!uid) return { ok: false, reason: "Sin sesión activa" };
    const parsed = parseManagerBackup(raw, uid);
    if (!parsed.ok) return parsed;
    const next: ManagerSnapshot = {
      ...parsed.snapshot,
      uid,
      version: 1,
      updatedAt: new Date().toISOString(),
    };
    persist(next);
    get().loadForUid(uid);
    if (cloudSavesEnabled()) {
      scheduleCloudPersist(uid, loadSnapshot(uid), { debounceMs: 0 });
    }
    return { ok: true };
  },

  flushCloudSave: async () => {
    await flushCloudPersist();
    await flushPublicGymPublish();
  },

  clear: () => {
    void flushCloudPersist();
    set({
      uid: null,
      gym: null,
      boxers: [],
      events: [],
      gameDate: todayIso(),
      gameTime: DAY_START_TIME,
      dayLog: [],
      trainingSchedule: [],
      gymState: initialGymState(todayIso()),
      sponsorship: emptySponsorship(),
      mailbox: emptyMailbox(),
      scouting: emptyScouting(),
      story: emptyStoryState(),
      tutorial: emptyTutorialState(),
      tournaments: [],
      onboarding: { ...EMPTY_ONBOARDING },
      social: emptySocialState(),
      playerTimezone: resolvePlayerTimezone({
        browserTz: detectBrowserTimezone(),
      }),
      lastDailyTrainMailOn: null,
      pendingTrainMail: null,
      hydrated: false,
      saveConflict: null,
      pendingDailyRewards: [],
      cloudDailyEnrollment: null,
    });
  },

  syncSocialDay: () => {
    if (!get().uid) return;
    const gymId = gymIdOf(get().gym);
    const seedKey = `${get().uid ?? ""}:${gymId}`;
    const synced = syncNpcDailyLikes({
      social: get().social,
      seedKey,
      gameDate: get().gameDate,
      playerGymId: gymId,
    });
    if (synced.social.npcLikesSyncedOn === get().social.npcLikesSyncedOn) {
      return;
    }
    const gymState =
      synced.playerFameGained > 0
        ? {
            ...get().gymState,
            popularity: clampGymPopularity(
              get().gymState.popularity + synced.playerFameGained,
            ),
          }
        : get().gymState;
    commit(set, get, { social: synced.social, gymState });
  },

  likeSocialGym: async (targetGymId) => {
    if (!get().uid) return { ok: false, reason: "Sin sesión activa" };
    if (!get().gym) {
      return { ok: false, reason: "Crea tu gym primero" };
    }
    const gymId = gymIdOf(get().gym);
    if (targetGymId === gymId) {
      return { ok: false, reason: "No puedes darte like a tu propio gym" };
    }

    // Real gyms go through the callable when cloud social is on.
    if (socialCloudEnabled() && !isNpcSocialGymId(targetGymId)) {
      try {
        const remote = await likeGymCallable({
          toGymId: targetGymId,
          fromGymId: gymId,
        });
        const social: SocialState = {
          ...get().social,
          likesGivenByDate: {
            ...get().social.likesGivenByDate,
            [targetGymId]: remote.dayKey,
          },
        };
        if (!commit(set, get, { social })) {
          return { ok: false, reason: "Sin sesión activa" };
        }
        return {
          ok: true,
          fameGranted: 0,
          targetKind: "player",
        };
      } catch (e) {
        return { ok: false, reason: likeGymCloudErrorMessage(e) };
      }
    }

    const seedKey = `${get().uid ?? ""}:${gymId}`;
    const known = socialKnownGymIds(seedKey, gymId);
    // Allow local likes to real ids already recorded in likesGivenByDate
    // (offline cache) plus NPC fill ids.
    if (!known.has(targetGymId) && !get().social.likesGivenByDate[targetGymId]) {
      // Still permit liking NPC-only ids; unknown non-NPC fails.
      if (!isNpcSocialGymId(targetGymId)) {
        return { ok: false, reason: "Gym no encontrado" };
      }
    }
    const res = likeGymIn({
      social: get().social,
      fromGymId: gymId,
      targetGymId,
      playerGymId: gymId,
      gameDate: get().gameDate,
      knownGymIds: new Set([...known, targetGymId]),
    });
    if (!res.ok) return res;
    const gymState =
      res.fameGranted > 0
        ? {
            ...get().gymState,
            popularity: clampGymPopularity(
              get().gymState.popularity + res.fameGranted,
            ),
          }
        : get().gymState;
    if (!commit(set, get, { social: res.social, gymState })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      fameGranted: res.fameGranted,
      targetKind: res.targetKind,
    };
  },

  setPlayerTimezone: (tz) => {
    const next = tz.trim();
    if (!next) return;
    commit(set, get, { playerTimezone: next });
  },

  flushDailyTrainMail: (now = new Date()) => {
    const pending = get().pendingTrainMail;
    const tz = get().playerTimezone;
    const localDate = localDateInTimezone(now, tz);
    if (
      !canFlushDailyTrainMail(pending, localDate, get().lastDailyTrainMailOn)
    ) {
      return false;
    }
    const gymId = gymIdOf(get().gym);
    const boxers = pending!.boxers;
    const mail = trainMail(
      {
        body: trainMailBodyLines(boxers),
        localDate,
        ...(pending!.gameDate ? { gameDate: pending!.gameDate } : {}),
        boxers,
      },
      gymId,
      get().gameDate,
    );
    return commit(set, get, {
      mailbox: addMail(get().mailbox, [mail]),
      pendingTrainMail: null,
      lastDailyTrainMailOn: localDate,
    });
  },

  setGym: (input) => {
    const nameCheck = validateGymName(input.name);
    if (!nameCheck.ok) return null;
    const previousId = gymIdOf(get().gym);
    const gym: ManagerGym = {
      id: get().gym?.id ?? newId("gym"),
      name: nameCheck.name,
      city: input.city.trim(),
      country: input.country.trim(),
      countryId: input.countryId ?? null,
      cityId: input.cityId ?? null,
      region: input.region?.trim() || null,
      regionId: input.regionId ?? null,
      logoUrl: input.logoUrl?.trim() || null,
      logo: input.logo == null ? null : normalizeGymLogo(input.logo),
      createdAt: get().gym?.createdAt ?? new Date().toISOString(),
    };
    const playerTimezone = resolvePlayerTimezone({
      existing: input.playerTimezone,
      browserTz: detectBrowserTimezone(),
      countryId: input.countryId,
      cityId: input.cityId,
    });
    const { sponsorship, mailbox } = get();
    const rekeyed =
      gym.id === previousId
        ? {}
        : {
            sponsorship: {
              contracts: rekeyGym(sponsorship.contracts, previousId, gym.id),
              history: rekeyGym(sponsorship.history, previousId, gym.id),
            },
            mailbox: {
              items: rekeyGym(mailbox.items, previousId, gym.id).map((m) =>
                m.kind === "oferta" && m.offer.gymId === previousId
                  ? { ...m, offer: { ...m.offer, gymId: gym.id } }
                  : m,
              ),
            },
          };
    if (!commit(set, get, { gym, playerTimezone, ...rekeyed })) return null;
    if (!get().boxers.some((b) => !b.isRival && !b.isOnboardingDemo)) {
      get().beginOnboardingDemo();
    }
    return gym;
  },

  beginOnboardingDemo: () => {
    if (get().boxers.some((b) => !b.isRival && !b.isOnboardingDemo)) return;
    if (get().onboarding.demoFightDone) return;
    const existing = get().events.find((e) => e.id === ONBOARDING_EVENT_ID);
    if (existing && get().boxers.some((b) => b.id === ONBOARDING_PLAYER_ID)) return;
    const { player, rival } = buildOnboardingFighters(get().gameDate);
    const boxers = [
      ...get().boxers.filter(
        (b) => b.id !== ONBOARDING_PLAYER_ID && b.id !== ONBOARDING_RIVAL_ID,
      ),
      player,
      rival,
    ];
    const events = [
      ...get().events.filter((e) => e.id !== ONBOARDING_EVENT_ID),
      buildOnboardingEvent(get().gameDate),
    ];
    commit(set, get, {
      boxers,
      events,
      onboarding: { ...get().onboarding, demoFightDone: false },
    });
  },

  finishOnboardingFight: (result) => {
    const events = get().events.map((e) =>
      e.id === ONBOARDING_EVENT_ID
        ? { ...e, status: "done" as const, result }
        : e,
    );
    commit(set, get, {
      events,
      onboarding: { demoFightDone: true, logoDone: true },
    });
  },

  finishOnboardingLogo: () => {
    commit(set, get, {
      onboarding: { ...get().onboarding, logoDone: true },
    });
  },

  addBoxer: (input) => {
    if (get().rosterFull()) {
      throw new Error("No quedan cupos en el gym: compra un cupo o sube de nivel");
    }
    const firstRoster = get().roster().length === 0;
    const boxer: ManagerBoxer = normalizeBoxer(
      {
        id: newId("boxer"),
        name: input.name.trim(),
        nickname: input.nickname.trim(),
        weightClass: input.weightClass,
        ...(input.heightCm !== undefined ? { heightCm: input.heightCm } : {}),
        ...(input.reachCm !== undefined ? { reachCm: input.reachCm } : {}),
        ...(input.complexion !== undefined ? { complexion: input.complexion } : {}),
        ...(input.weightKg !== undefined ? { weightKg: input.weightKg } : {}),
        ...(input.faceId !== undefined ? { faceId: input.faceId } : {}),
        ...(input.face !== undefined ? { face: input.face } : {}),
        fuerza: input.fuerza,
        agilidad: input.agilidad,
        vitalidad: input.vitalidad,
        style: typeof input.style === "string" ? input.style : NO_BOXER_STYLE,
        learnedGuards: input.learnedGuards ?? [],
        skills: input.skills ?? {},
        ...(input.age !== undefined ? { age: input.age } : {}),
        ...(input.learnedStances ? { learnedStances: input.learnedStances } : {}),
        wins: input.wins ?? 0,
        losses: input.losses ?? 0,
        draws: input.draws ?? 0,
        isRival: false,
        createdAt: new Date().toISOString(),
      },
      get().gameDate,
    );
    const boxers = [
      ...get().boxers.filter((b) => !firstRoster || !b.isOnboardingDemo),
      boxer,
    ];
    const events = firstRoster
      ? get().events.filter((e) => e.id !== ONBOARDING_EVENT_ID)
      : get().events;
    const onboarding = firstRoster
      ? { demoFightDone: true, logoDone: true }
      : get().onboarding;
    const gymId = gymIdOf(get().gym);
    const tutorial = get().tutorial;
    const chosen =
      input.tutorialChosenMoves?.filter(Boolean) ??
      Object.keys(boxer.skills).filter((k) =>
        tutorialConfig.basicMoves.includes(k),
      );
    if (
      firstRoster &&
      tutorial.status === "inactive" &&
      get().gym &&
      get().uid
    ) {
      const mail = buildTutorialInviteMail({
        gymId,
        boxerId: boxer.id,
        date: get().gameDate,
      });
      commit(set, get, {
        boxers,
        events,
        onboarding,
        mailbox: addMail(get().mailbox, [mail]),
        tutorial: {
          ...emptyTutorialState(),
          status: "offered",
          phase: "offered",
          boxerId: boxer.id,
          mailId: mail.id,
          chosenMoves: chosen,
          // Lock nutrition only after the player starts the active bubble.
          nutritionLocked: false,
        },
      });
    } else {
      commit(set, get, { boxers, events, onboarding });
    }
    return boxer;
  },

  updateBoxer: (id, patch) => {
    const boxers = get().boxers.map((b) => {
      if (b.id !== id || b.isRival) return b;
      const next = { ...b, ...patch };
      const bodyChanged =
        patch.heightCm !== undefined || patch.complexion !== undefined;
      return bodyChanged
        ? withWeight(
            {
              ...next,
              // Continuous height → reach (manual create / edit no longer pick reach).
              reachCm: defaultReach(next.heightCm),
            },
            baseWeight(next.heightCm, next.complexion, next.weightClass),
            get().gameDate,
          )
        : next;
    });
    commit(set, get, { boxers });
  },

  deleteBoxer: (id) => {
    const target = get().boxers.find((b) => b.id === id);
    if (!target || target.isRival) return;
    const gymId = gymIdOf(get().gym);
    const office = releaseBoxer(
      { sponsorship: get().sponsorship, mailbox: get().mailbox },
      { id, name: target.name },
      "despedido",
      get().gameDate,
      gymId,
    );
    const { boxers, events } = withoutDeparted(get().boxers, get().events, [id]);
    commit(set, get, {
      boxers,
      events,
      sponsorship: office.sponsorship,
      mailbox: office.mailbox,
    });
  },

  generateRivals: (input) => {
    const { boxers, gameDate, events } = get();
    const gymId = gymIdOf(get().gym);
    const batch = generateRivalBatch({
      key: `${get().uid ?? ""}:${gymId}`,
      weightClass: input.weightClass,
      difficulty: input.difficulty,
      takenIds: new Set(boxers.map((b) => b.id)),
    });
    const now = new Date().toISOString();
    const added = batch.map((r) => rivalToBoxer(r, gameDate, now));
    const used = new Set(events.filter(isOpenEvent).map((e) => e.rivalId));
    const generated = [...boxers, ...added].filter((b) => b.difficulty !== undefined);
    const surplus = generated.length - rivalsConfig.maxStored;
    const drop = new Set(
      generated
        .filter((b) => !used.has(b.id) && !added.some((a) => a.id === b.id))
        .slice(0, Math.max(0, surplus))
        .map((b) => b.id),
    );
    commit(set, get, {
      boxers: [...boxers, ...added].filter((b) => !drop.has(b.id)),
    });
    return added;
  },

  hireScout: (input) => {
    const res = startMission(get().scouting, get().gymState, {
      scoutId: input.scoutId,
      weightClass: input.weightClass,
      date: get().gameDate,
      gymId: gymIdOf(get().gym),
    });
    if (!res.ok) return res;
    if (!commit(set, get, { scouting: res.scouting, gymState: res.gymState })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, returnsOn: res.mission.returnsOn };
  },

  freeScoutSearch: (input) => {
    const gymId = gymIdOf(get().gym);
    const res = freeSundaySearch({
      state: get().scouting,
      mailbox: get().mailbox,
      date: get().gameDate,
      gymId,
      seedKey: gymId,
      gymPopularity: get().gymState.popularity,
      weightClass: input?.weightClass ?? null,
    });
    if (!res.ok) return res;
    if (
      !commit(set, get, {
        scouting: res.scouting,
        mailbox: res.mailbox,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, mailId: res.mailId };
  },

  searchGymBoxer: () => {
    const gymId = gymIdOf(get().gym);
    const res = gymSearch({
      state: get().scouting,
      mailbox: get().mailbox,
      date: get().gameDate,
      gymId,
      seedKey: `${get().uid ?? ""}:${gymId}`,
      gymLevel: get().gymState.level,
    });
    if (!res.ok) return res;
    if (!commit(set, get, { scouting: res.scouting, mailbox: res.mailbox })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, mailId: res.mailId };
  },

  freeBoxerUsed: () => get().roster().length > 0,

  cancelSponsor: (contractId) => {
    const res = cancelSponsorContract(
      get().sponsorship,
      contractId,
      get().gameDate,
    );
    if (!res.ok) return res;
    const boxers = get().boxers.map((b) =>
      b.id === res.boxerId
        ? {
            ...b,
            popularity: clampPopularity(b.popularity - res.boxerFamePenalty),
          }
        : b,
    );
    const gymState = {
      ...get().gymState,
      popularity: clampGymPopularity(
        get().gymState.popularity - res.gymFamePenalty,
      ),
    };
    if (
      !commit(set, get, {
        sponsorship: res.state,
        boxers,
        gymState,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      text: `Contrato cancelado. Fama gym −${res.gymFamePenalty}, boxeador −${res.boxerFamePenalty}. Se pierden los beneficios de inmediato.`,
    };
  },

  searchSponsors: () => {
    const gymId = gymIdOf(get().gym);
    const ctx = officeContext(gymId, get().boxers, get().gymState);
    const res = manualSponsorSearch(get().sponsorship, {
      seedKey: gymId,
      gymId,
      date: get().gameDate,
      roster: ctx.roster,
      gymPopularity: get().gymState.popularity,
      contracts: get().sponsorship.contracts,
      pending: openOffers(get().mailbox, gymId).map((m) => m.offer),
    });
    if (!res.ok) return res;
    const mailbox = addMail(get().mailbox, res.offers.map(offerMail));
    if (!commit(set, get, { sponsorship: res.state, mailbox })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      offers: res.offers.length,
      text:
        res.offers.length === 0
          ? "Buscaste sponsors: ninguna marca respondió esta semana."
          : `Buscaste sponsors: ${res.offers.length} ${res.offers.length === 1 ? "oferta llegó" : "ofertas llegaron"} al correo.`,
    };
  },

  signProspect: (mailId) => {
    const mail = get().mailbox.items.find((m) => m.id === mailId);
    if (!mail || mail.kind !== "ojeador") return { ok: false, reason: "Informe no encontrado" };
    if (mail.status === "fichado") return { ok: false, reason: "Ya lo fichaste" };
    if (mail.status === "descartado") {
      return { ok: false, reason: "Ya descartaste a este prospecto" };
    }
    if (mail.status === "perdido") {
      return { ok: false, reason: "Llegaste tarde: el prospecto firmó con otro gym" };
    }
    if (get().rosterFull()) {
      return { ok: false, reason: "No quedan cupos en el gym: compra un cupo o sube de nivel" };
    }
    if (get().boxers.some((b) => b.id === mail.report.prospect.id)) {
      return { ok: false, reason: "Ya lo fichaste" };
    }
    const boxer = prospectToBoxer(
      mail.report.prospect,
      get().gameDate,
      new Date().toISOString(),
    );
    if (
      !commit(set, get, {
        boxers: [...get().boxers, boxer],
        mailbox: markSigned(get().mailbox, mailId, boxer.id),
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, boxer };
  },

  dismissProspect: (mailId) => {
    const mail = get().mailbox.items.find((m) => m.id === mailId);
    if (!mail || mail.kind !== "ojeador") return { ok: false, reason: "Informe no encontrado" };
    if (mail.status === "fichado") return { ok: false, reason: "Ya lo fichaste" };
    if (mail.status === "descartado") return { ok: true };
    if (mail.status === "perdido") {
      return { ok: false, reason: "El prospecto ya no está disponible" };
    }
    if (!commit(set, get, { mailbox: markDismissed(get().mailbox, mailId) })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  weighInEvent: (id) => {
    const event = get().events.find((e) => e.id === id);
    if (!event) return { ok: false, reason: "Evento no encontrado" };
    if (!event.weightLimit) return { ok: false, reason: "El evento no tiene límite de peso" };
    if (event.weighIn) return { ok: true, result: event.weighIn };
    if (!isOpenEvent(event)) return { ok: false, reason: "El evento ya terminó" };
    const boxer = get().boxers.find((b) => b.id === event.boxerId);
    if (!boxer) return { ok: false, reason: "Boxeador no encontrado" };
    const gameDate = get().gameDate;
    const result: StoredWeighIn = {
      ...resolveWeighIn(event.weightLimit, weightOnDay(boxer, event.date)),
      date: gameDate,
    };
    const gymState =
      result.fine > 0
        ? chargeFine(get().gymState, {
            kind: "multa",
            label: `Multa de pesaje de ${boxer.name}`,
            amount: result.fine,
            date: gameDate,
            boxerId: boxer.id,
          })
        : get().gymState;
    const events = get().events.map((e) =>
      e.id === id
        ? {
            ...e,
            weighIn: result,
            ...(result.outcome === "withdrawn" ? { status: "withdrawn" as const } : {}),
          }
        : e,
    );
    if (!commit(set, get, { events, gymState })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, result };
  },

  setNutrition: (id, patch) => {
    if (get().tutorial.nutritionLocked) {
      return { ok: false, reason: tutorialConfig.copy.nutritionLocked };
    }
    const boxer = get().boxers.find((b) => b.id === id);
    if (!boxer || boxer.isRival) return { ok: false, reason: "Boxeador no encontrado" };
    const next = normalizeNutrition({
      plan: patch.plan ?? boxer.nutrition.plan,
      quality: patch.quality ?? boxer.nutrition.quality,
      ...(patch.goalKg !== undefined
        ? {
            goalKg: patch.goalKg,
            ...(patch.targetClass
              ? { targetClass: patch.targetClass }
              : boxer.nutrition.targetClass
                ? { targetClass: boxer.nutrition.targetClass }
                : {}),
          }
        : patch.plan !== undefined && patch.plan !== boxer.nutrition.plan
          ? {}
          : boxer.nutrition.goalKg !== undefined
            ? {
                goalKg: boxer.nutrition.goalKg,
                ...(boxer.nutrition.targetClass
                  ? { targetClass: boxer.nutrition.targetClass }
                  : {}),
              }
            : {}),
      ...(patch.scope !== undefined
        ? {
            scope: patch.scope,
            ...(patch.scopeEndsOn !== undefined
              ? { scopeEndsOn: patch.scopeEndsOn }
              : patch.scope === "siempre"
                ? {}
                : boxer.nutrition.scopeEndsOn
                  ? { scopeEndsOn: boxer.nutrition.scopeEndsOn }
                  : {}),
          }
        : {
            ...(boxer.nutrition.scope ? { scope: boxer.nutrition.scope } : {}),
            ...(boxer.nutrition.scopeEndsOn
              ? { scopeEndsOn: boxer.nutrition.scopeEndsOn }
              : {}),
          }),
    });
    const boxers = get().boxers.map((b) => (b.id === id ? { ...b, nutrition: next } : b));
    if (!commit(set, get, { boxers })) return { ok: false, reason: "Sin sesión activa" };
    return { ok: true };
  },

  enrollInListing: async (input) => {
    const boxer = get().boxers.find((b) => b.id === input.boxerId);
    if (!boxer || boxer.isRival) return { ok: false, reason: "Boxeador no encontrado" };
    const { listing } = input;
    if (listing.locked || !listing.eligible) {
      return { ok: false, reason: listing.lockReason ?? "No cumples los requisitos" };
    }
    if (listing.kind === "ranking") {
      const block = rankingEntryBlock(boxer);
      if (block) return { ok: false, reason: block };
    }

    const gameDate = get().gameDate;
    const assessment = assessListingWeight(
      listing,
      {
        heightCm: boxer.heightCm,
        weightKg: boxer.weightKg,
        age: boxer.age,
        weightClass: boxer.weightClass,
        weightDate: boxer.weightDate,
        nutrition: boxer.nutrition,
      },
      gameDate,
    );
    if (assessment?.status === "impossible") {
      return { ok: false, reason: assessment.message };
    }
    const date = enrollmentFightDate(
      listing.kind,
      gameDate,
      assessment,
      listing.tournament?.configId ?? listing.specialEventId,
    );
    const restBlock = fightEntryBlock(boxer, get().events, get().tutorial, gameDate, date);
    if (restBlock) return { ok: false, reason: restBlock };

    let planApplied = false;
    if (assessment?.status === "needs_plan" && assessment.recommended) {
      const applied = get().setNutrition(boxer.id, {
        ...assessment.recommended,
        scope: "hasta_pelea",
        scopeEndsOn: date,
      });
      if (!applied.ok) return applied;
      planApplied = true;
    }

    const weightLimit = enrollmentWeightLimit(listing, boxer.weightClass);
    // Re-check with the final date (specials may stretch lead beyond the default).
    if (weightLimit) {
      const finalDays = Math.max(0, daysBetween(gameDate, date));
      const finalCheck = assessEventWeight({
        body: {
          heightCm: boxer.heightCm,
          weightKg: get().getBoxer(boxer.id)!.weightKg,
          age: boxer.age,
          weightClass: boxer.weightClass,
          weightDate: get().getBoxer(boxer.id)!.weightDate,
          nutrition: get().getBoxer(boxer.id)!.nutrition,
        },
        limit: weightLimit,
        fromDate: gameDate,
        daysAvailable: finalDays,
      });
      if (finalCheck.status === "impossible") {
        return { ok: false, reason: finalCheck.message };
      }
      if (finalCheck.status === "needs_plan" && finalCheck.recommended && !planApplied) {
        const applied = get().setNutrition(boxer.id, finalCheck.recommended);
        if (!applied.ok) return applied;
        planApplied = true;
      }
    }

    const planNote = planApplied
      ? ` Plan de nutrición aplicado para llegar a ${assessment?.targetKg?.toFixed(1).replace(".", ",") ?? "?"} kg.`
      : "";

    // Inscription tournaments: pay fee (unless valor entry), join pool;
    // fights appear on close.
    const config =
      listing.tournament
        ? getEventConfig(listing.tournament.configId)
        : listing.specialEventId
          ? getEventConfig(listing.specialEventId)
          : undefined;
    if (config && listing.kind !== "ranking") {
      let gymState = get().gymState;
      if (config.entryFee > 0) {
        const spent = spendCash(gymState, {
          kind: "compra",
          label: `Inscripción ${config.label}`,
          amount: config.entryFee,
          date: gameDate,
          boxerId: boxer.id,
        });
        if (!spent.ok) return { ok: false, reason: spent.reason };
        gymState = spent.state;
      }

      let tournaments = [...get().tournaments];
      let instance: TournamentInstance;
      if (isDailyEventConfig(config)) {
        // Con Firebase: gates 20:00/22:00 usan getServerNow (no el reloj del SO).
        // Demo/tests sin Functions siguen el gameTime de la partida.
        if (serverClockEnforced()) {
          await syncServerClock();
          if (!canUseServerClockForGates()) {
            return {
              ok: false,
              reason:
                "No hay hora de servidor. Reintenta en unos segundos o revisa la conexión (Functions desplegadas).",
            };
          }
          // After 20:00 Chile, enrollment rolls to tomorrow (no hard lock).
        }

        // Multijugador: inscripción autoritativa en Firestore.
        if (dailyCloudEnabled()) {
          const gymId = gymIdOf(get().gym);
          if (!get().gym) {
            return { ok: false, reason: "Crea tu gym primero" };
          }
          try {
            const valor = boxer.valor ?? boxerValor(boxer);
            const fighter = boxerToDailySnapshot(boxer, valor);
            const remote = await enrollDailyEventCallable({
              gymId,
              boxerId: boxer.id,
              fighter,
            });
            commit(set, get, {
              cloudDailyEnrollment: {
                dayKey: remote.dayKey,
                bandKey: remote.bandKey,
                boxerId: boxer.id,
                gymId,
              },
            });
            const bandNote = ` Bracket Valor ${remote.valorBandMin}–${remote.valorBandMax - 1}.`;
            return {
              ok: true,
              notice: `Inscrito en ${config.label} (multijugador).${bandNote} Cupo ${remote.entrantCount}/${remote.maxEntrants}. Cierra a las ${config.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME} (hora de Chile).${planNote}${
                remote.closedEarly
                  ? " Cupo lleno: bracket cerrado con relleno NPC."
                  : ""
              }`,
              planApplied,
              tournamentId: `daily-${remote.dayKey}-${remote.bandKey}`,
            };
          } catch (e) {
            return { ok: false, reason: dailyCloudErrorMessage(e) };
          }
        }

        // Demo / local: dayKey = enrollment target (hoy o mañana post-20:00).
        const enrollDay = serverClockEnforced()
          ? dailyEnrollmentDayKey(
              getServerInstant(),
              config.registrationCloseTime ??
                DAILY_EVENT_REGISTRATION_CLOSE_TIME,
            )
          : gameDate;
        const ensured = ensureDailyBandInstance(
          tournaments,
          config,
          enrollDay,
          boxer.valor ?? boxerValor(boxer),
          newId("tournament"),
        );
        tournaments = ensured.tournaments;
        instance = ensured.instance;
      } else {
        instance =
          openInstanceForConfig(tournaments, config.id) ??
          createTournamentInstance(config, gameDate, newId("tournament"));
        if (!tournaments.some((t) => t.id === instance.id)) {
          tournaments = [instance, ...tournaments];
        }
      }
      const registered = registerEntrant(instance, config, {
        boxerId: boxer.id,
        gameDate,
        feePaid: config.entryFee,
      });
      if (!registered.ok) return { ok: false, reason: registered.reason };
      instance = registered.tournament;
      tournaments = tournaments.map((t) => (t.id === instance.id ? instance : t));

      let events = [...get().events];
      const bandNote =
        isDailyEventConfig(config) && instance.valorBandMin !== undefined
          ? ` Bracket Valor ${instance.valorBandMin}–${(instance.valorBandMax ?? instance.valorBandMin + (config.valorBandWidth ?? 10)) - 1}.`
          : "";
      let notice = `Inscrito en ${config.label}.${bandNote} Cupo ${instance.entrants.filter((e) => e.status === "registered" || e.status === "active").length}/${config.maxEntrants}. ${
        isDailyEventConfig(config)
          ? `Cierra a las ${config.registrationCloseTime ?? DAILY_EVENT_REGISTRATION_CLOSE_TIME} (hora de Chile).`
          : `Fecha límite ${instance.registrationDeadline}.`
      }${planNote}`;

      const closeGateTime =
        isDailyEventConfig(config) &&
        serverClockEnforced() &&
        canUseServerClockForGates()
          ? authoritativeServerHm()
          : get().gameTime;
      if (
        registered.closed ||
        shouldCloseRegistration(
          instance,
          config,
          gameDate,
          closeGateTime,
        )
      ) {
        const closed = materializeTournamentClose({
          tournament: instance,
          config,
          closedOn: isDailyEventConfig(config)
            ? (instance.dayKey ?? gameDate)
            : gameDate,
          boxers: get().boxers,
          gameTime: get().gameTime,
          gameDate,
        });
        instance = closed.tournament;
        events = [...closed.events, ...events];
        notice = `Inscrito en ${config.label}. Inscripción cerrada: peleas fijadas en el calendario.${planNote}`;
      }
      tournaments = tournaments.map((t) =>
        t.id === instance.id ? instance : t,
      );

      if (
        !commit(set, get, {
          gymState,
          tournaments,
          events,
        })
      ) {
        return { ok: false, reason: "Sin sesión activa" };
      }
      const playerEvent = events.find(
        (e) =>
          e.tournamentId === instance.id &&
          e.boxerId === boxer.id &&
          isOpenEvent(e),
      );
      return {
        ok: true,
        notice,
        planApplied,
        tournamentId: instance.id,
        ...(playerEvent ? { event: playerEvent } : {}),
      };
    }

    try {
      const event = get().createEvent({
        date,
        eventType: listing.eventType,
        rounds: listing.rounds,
        boxerId: boxer.id,
        rivalId: input.rivalId,
        ...(listing.specialEventId ? { specialEventId: listing.specialEventId } : {}),
        // Own-class limit when the special has none (verano / ranking).
        ...(!listing.specialEventId || !getSpecialEvent(listing.specialEventId)?.weightClass
          ? { weightClass: boxer.weightClass }
          : {}),
      });
      return {
        ok: true,
        event,
        notice: `Inscrito en ${listing.label}.${planNote}`,
        planApplied,
      };
    } catch (err) {
      return {
        ok: false,
        reason: err instanceof Error ? err.message : "No se pudo inscribir",
      };
    }
  },

  syncCloudDailyBand: async () => {
    const cloud = get().cloudDailyEnrollment;
    if (!cloud || !dailyCloudEnabled() || !get().uid) return;
    try {
      const band = await fetchDailyBand(cloud.dayKey, cloud.bandKey);
      if (!band?.tournament) return;
      const humans = await fetchDailyEntrants(cloud.dayKey, cloud.bandKey);
      const snapshots = [...humans, ...band.npcFill];
      const existing = new Set(get().boxers.map((b) => b.id));
      const rivals = snapshots
        .filter((s) => s.boxerId !== cloud.boxerId && !existing.has(s.boxerId))
        .map((s) => dailySnapshotToRival(s, get().gameDate));
      const boxers = rivals.length > 0 ? [...get().boxers, ...rivals] : get().boxers;
      const config = getDailyEventConfig();
      if (!config) return;
      let tournament = {
        ...band.tournament,
        id: `daily-${cloud.dayKey}-${cloud.bandKey}`,
      };
      let events = [...get().events];
      if (
        (band.status === "closed" || band.status === "settled") &&
        tournament.matches.length > 0
      ) {
        const already = events.some(
          (e) =>
            e.tournamentId === tournament.id &&
            e.boxerId === cloud.boxerId &&
            e.status !== "done" &&
            e.status !== "withdrawn",
        );
        if (!already) {
          const made = materializePlayerMatches({
            tournament,
            config,
            boxers,
            gameDate: get().gameDate,
            gameTime: get().gameTime,
          });
          tournament = made.tournament;
          events = [...made.events, ...events];
        }
      }
      const tournaments = [
        tournament,
        ...get().tournaments.filter((t) => t.id !== tournament.id),
      ];
      commit(set, get, { boxers, tournaments, events });
    } catch {
      /* keep previous local copy */
    }
  },

  syncDailyRewards: async () => {
    const uid = get().uid;
    if (!uid || !dailyCloudEnabled()) {
      set({ pendingDailyRewards: [] });
      return;
    }
    try {
      const pending = await listPendingDailyRewards(uid);
      set({ pendingDailyRewards: pending });
    } catch {
      /* keep previous */
    }
  },

  claimDailyReward: async (rewardId) => {
    if (!get().uid) return { ok: false, reason: "Sin sesión activa" };
    if (!dailyCloudEnabled()) {
      return { ok: false, reason: "Premios de velada solo en modo nube" };
    }
    try {
      const res = await claimDailyRewardCallable(rewardId);
      if (!res.alreadyClaimed) {
        let gymState = get().gymState;
        if (res.cash > 0) {
          gymState = addIncome(gymState, {
            kind: "premio",
            label: `Premio velada ${res.dayKey}`,
            amount: res.cash,
            date: get().gameDate,
            boxerId: res.boxerId,
          });
        }
        if (res.fame > 0) {
          gymState = {
            ...gymState,
            popularity: clampGymPopularity(gymState.popularity + res.fame),
          };
        }
        const boxers = get().boxers.map((b) =>
          b.id === res.boxerId && res.fame > 0
            ? {
                ...b,
                popularity: clampPopularity(b.popularity + res.fame),
              }
            : b,
        );
        if (!commit(set, get, { gymState, boxers })) {
          return { ok: false, reason: "Sin sesión activa" };
        }
      }
      await get().syncDailyRewards();
      return {
        ok: true,
        cash: res.cash,
        fame: res.fame,
        alreadyClaimed: res.alreadyClaimed,
      };
    } catch (e) {
      return { ok: false, reason: dailyCloudErrorMessage(e) };
    }
  },

  desertTournament: (tournamentId, boxerId) => {
    const tournament = get().tournaments.find((t) => t.id === tournamentId);
    if (!tournament) return { ok: false, reason: "Evento no encontrado" };
    const config = getEventConfig(tournament.configId);
    if (!config) return { ok: false, reason: "Configuración de evento desconocida" };
    const result = desertEntrant(tournament, config, boxerId);
    if (!result.ok) return result;

    let gymState = get().gymState;
    if (result.extraFee > 0) {
      const spent = spendCash(gymState, {
        kind: "multa",
        label: `Penalización por desertar (${config.label})`,
        amount: result.extraFee,
        date: get().gameDate,
        boxerId,
      });
      if (!spent.ok) return { ok: false, reason: spent.reason };
      gymState = spent.state;
    }

    const boxers = get().boxers.map((b) =>
      b.id === boxerId
        ? {
            ...b,
            popularity: clampPopularity(b.popularity - result.fameLost),
          }
        : b,
    );
    // Withdraw linked open fight cards for this boxer in the tournament.
    const events = get().events.map((e) =>
      e.tournamentId === tournamentId &&
      e.boxerId === boxerId &&
      isOpenEvent(e)
        ? { ...e, status: "withdrawn" as const }
        : e,
    );
    const tournaments = get().tournaments.map((t) =>
      t.id === tournamentId ? result.tournament : t,
    );
    if (!commit(set, get, { gymState, boxers, events, tournaments })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      notice: `Desertaste de ${config.label}. Pierdes la cuota ($${result.feeForfeited}) y ${result.fameLost} de fama${
        result.extraFee > 0 ? `, más $${result.extraFee} de multa` : ""
      }.`,
    };
  },

  startClassChange: (id, targetClass, opts) => {
    if (get().tutorial.nutritionLocked) {
      return { ok: false, reason: tutorialConfig.copy.nutritionLocked };
    }
    const boxer = get().boxers.find((b) => b.id === id);
    if (!boxer || boxer.isRival) return { ok: false, reason: "Boxeador no encontrado" };
    const feasible = feasibleClassChanges({
      currentClass: boxer.weightClass,
      heightCm: boxer.heightCm,
      age: boxer.age,
      complexion: boxer.complexion,
    });
    const option = feasible.find((f) => f.id === targetClass);
    if (!option) {
      return { ok: false, reason: "Esa categoría no es viable con su contextura o altura" };
    }
    const rankingOpen = openRankingEvents(get().events, id);
    if (rankingOpen.length > 0 && !opts?.confirmLeaveRanking) {
      const rankingLabel = weightClassLabel(boxer.weightClass);
      return {
        ok: false,
        needsConfirm: true,
        rankingLabel,
        message: `En este momento estás en el ranking ${rankingLabel}. Si cambias de peso no podrás seguir participando en el ranking; esto tendrá un efecto negativo en tu popularidad y no podrás entrar a otro ranking hasta que tengas el peso requerido. ¿Quieres continuar?`,
      };
    }
    const goalKg = option.goalKg;
    const nutrition: Nutrition = {
      plan: option.direction === "down" ? "bajar" : "subir",
      quality: boxer.nutrition.quality,
      goalKg,
      targetClass,
    };
    if (getPlan(nutrition.plan).direction === 0) return { ok: false, reason: "Plan no válido" };

    let boxers = get().boxers.map((b) => (b.id === id ? { ...b, nutrition } : b));
    let events = get().events;
    let leftRanking = false;
    if (rankingOpen.length > 0) {
      leftRanking = true;
      const penalty = nutritionConfig.rankingLeave.popularityPenalty;
      const openIds = new Set(rankingOpen.map((e) => e.id));
      events = events.map((e) =>
        openIds.has(e.id) ? { ...e, status: "withdrawn" as const } : e,
      );
      boxers = boxers.map((b) =>
        b.id === id
          ? { ...b, popularity: clampPopularity(b.popularity - penalty), nutrition }
          : b,
      );
    }

    const eff = nutritionistEfficiency(get().gymState, get().gameDate);
    if (!commit(set, get, { boxers, events })) return { ok: false, reason: "Sin sesión activa" };
    return {
      ok: true,
      goalKg,
      days: daysToReach(
        { heightCm: boxer.heightCm, weightKg: boxer.weightKg, age: boxer.age },
        nutrition,
        goalKg,
        eff,
      ),
      ...(leftRanking ? { leftRanking: true } : {}),
    };
  },

  cancelClassChange: (id) => {
    const boxer = get().boxers.find((b) => b.id === id);
    if (!boxer || boxer.isRival) return;
    const boxers = get().boxers.map((b) =>
      b.id === id ? { ...b, nutrition: normalizeNutrition({ quality: b.nutrition.quality }) } : b,
    );
    commit(set, get, { boxers });
  },

  changeWeightClass: (id, targetClass) => {
    const boxer = get().boxers.find((b) => b.id === id);
    if (!boxer || boxer.isRival) return { ok: false, reason: "Boxeador no encontrado" };
    if (boxer.weightClass === targetClass) return { ok: false, reason: "Ya está en esa categoría" };
    if (!canChangeClass(boxer.weightKg, targetClass)) {
      return { ok: false, reason: "Su peso todavía no corresponde a esa categoría" };
    }
    const from = boxer.weightClass;
    const boxers = get().boxers.map((b) =>
      b.id === id
        ? { ...b, weightClass: targetClass, nutrition: normalizeNutrition({ quality: b.nutrition.quality }) }
        : b,
    );
    const openEvents = get().events.filter(
      (e) => e.boxerId === id && isOpenEvent(e) && e.weightLimit && e.weightLimit.classId !== targetClass,
    ).length;
    if (!commit(set, get, { boxers })) return { ok: false, reason: "Sin sesión activa" };
    return { ok: true, from, to: targetClass, openEvents };
  },

  hireNutritionist: (days) => {
    if (get().tutorial.nutritionLocked) {
      return { ok: false, reason: tutorialConfig.copy.nutritionLocked };
    }
    const gymState = get().gymState;
    if ((gymState.facilities.nutricion ?? 0) < 1) {
      return {
        ok: false,
        reason: "Compra y habilita el área de nutrición en la Tienda",
      };
    }
    if (!nutritionistUnlocked(gymState.popularity)) {
      return {
        ok: false,
        reason: `Necesitas fama ${nutritionConfig.nutritionist.fameUnlock} en el gym (tienes ${Math.floor(gymState.popularity)})`,
      };
    }
    const n = clampNutritionistDays(days);
    const cost = nutritionistHireCost(n);
    if (gymState.cash < cost) {
      return { ok: false, reason: `Te faltan $${cost - Math.max(0, Math.floor(gymState.cash))}` };
    }
    const gameDate = get().gameDate;
    const base =
      gymState.nutritionistUntil && gymState.nutritionistUntil > gameDate
        ? gymState.nutritionistUntil
        : gameDate;
    const until = addDays(base, n);
    const spent = spendCash(gymState, {
      kind: "nutricionista",
      label: `Nutricionista por ${n} ${n === 1 ? "día" : "días"}`,
      amount: cost,
      date: gameDate,
    });
    if (!spent.ok) return { ok: false, reason: spent.reason };
    if (
      !commit(set, get, {
        gymState: { ...spent.state, nutritionistUntil: until },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, until, cost };
  },

  rankingEntryBlock: (boxerId) => {
    const boxer = get().boxers.find((b) => b.id === boxerId);
    return rankingEntryBlock(boxer);
  },

  foodSponsorToday: () => foodSponsor(get().sponsorship, gymIdOf(get().gym), get().gameDate),

  rosterFull: () =>
    !canAddBoxer(
      get().gymState,
      get().boxers.filter((b) => !b.isRival && !b.isOnboardingDemo).length,
    ),

  buyGymSlot: () => {
    const res = buyExtraSlot(get().gymState, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  upgradeGymLevel: () => {
    const res = upgradeGym(get().gymState, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  hireTrainer: (id) => {
    const res = hireTrainerIn(get().gymState, id, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  fireTrainer: (id) => {
    const res = fireTrainerIn(get().gymState, id, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  replaceTrainer: (fireId, hireId) => {
    const res = replaceTrainerIn(get().gymState, fireId, hireId, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  upgradeFacility: (id) => {
    const res = upgradeFacilityIn(get().gymState, id, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  hireAreaStaff: (role) => {
    const res = hireAreaStaffIn(get().gymState, role, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  fireAreaStaff: (role) => {
    const res = fireAreaStaffIn(get().gymState, role, get().gameDate);
    if (!res.ok) return res;
    if (!commit(set, get, { gymState: res.state })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  hireMarketing: (level, target) => {
    const gym = get().gymState;
    if ((gym.facilities.marketing ?? 0) < 1) {
      return { ok: false, reason: "Compra y habilita el área de marketing en la Tienda" };
    }
    if (gym.construction.some((j) => j.kind === "facility" && j.facilityId === "marketing" && j.targetLevel === 1)) {
      return { ok: false, reason: "El área de marketing sigue en obras" };
    }
    const offer = buildMarketingHireOffer({ level, target, date: get().gameDate });
    if (!offer) return { ok: false, reason: "Nivel de marketing no disponible" };
    const conflict = gym.marketingContracts.find(
      (c) =>
        (target.kind === "gym" && c.target.kind === "gym") ||
        (target.kind === "boxer" &&
          c.target.kind === "boxer" &&
          c.target.boxerId === target.boxerId),
    );
    if (conflict) {
      return { ok: false, reason: "Ya hay un contrato de marketing sobre ese objetivo" };
    }
    const paid = spendCash(gym, {
      kind: "compra",
      label: `Contrato marketing: ${offer.label}`,
      amount: offer.hireCost,
      date: get().gameDate,
    });
    if (!paid.ok) return paid;
    const accepted = acceptMarketingOffer(paid.state.marketingContracts, offer, get().gameDate);
    if (!accepted.ok) return accepted;
    if (
      !commit(set, get, {
        gymState: { ...paid.state, marketingContracts: accepted.contracts },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  dismissMarketing: (contractId) => {
    const gym = get().gymState;
    if (!gym.marketingContracts.some((c) => c.id === contractId)) {
      return { ok: false, reason: "Contrato no encontrado" };
    }
    if (
      !commit(set, get, {
        gymState: {
          ...gym,
          marketingContracts: dismissMarketingContract(gym.marketingContracts, contractId),
        },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  answerMarketingOffer: (mailId, accept) => {
    const mail = get().mailbox.items.find((m) => m.id === mailId);
    if (!mail || mail.kind !== "marketing") {
      return { ok: false, reason: "Correo no encontrado" };
    }
    if (mail.status !== "pendiente") {
      return { ok: false, reason: "La oferta ya fue respondida" };
    }
    const offer = mail.offer;
    let gym = get().gymState;
    if (accept) {
      const paid = spendCash(gym, {
        kind: "compra",
        label: `Renovación marketing: ${offer.label}`,
        amount: offer.hireCost,
        date: get().gameDate,
      });
      if (!paid.ok) return paid;
      const res = acceptMarketingOffer(paid.state.marketingContracts, offer, get().gameDate);
      if (!res.ok) return res;
      gym = { ...paid.state, marketingContracts: res.contracts };
    } else {
      gym = {
        ...gym,
        marketingContracts: declineMarketingOffer(gym.marketingContracts, offer),
      };
    }
    const mailbox = {
      items: get().mailbox.items.map((m) =>
        m.id === mailId
          ? {
              ...mail,
              status: (accept ? "aceptada" : "rechazada") as "aceptada" | "rechazada",
              read: true,
            }
          : m,
      ),
    };
    if (!commit(set, get, { gymState: gym, mailbox })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  createEvent: (input) => {
    const special = input.specialEventId
      ? getSpecialEvent(input.specialEventId)
      : undefined;
    const eventType = special?.eventType ?? input.eventType;
    const boxer = get().boxers.find((b) => b.id === input.boxerId);
    if (eventType === "ranking") {
      const block = rankingEntryBlock(boxer);
      if (block) throw new Error(block);
    }
    const restBlock = fightEntryBlock(
      boxer,
      get().events,
      get().tutorial,
      get().gameDate,
      input.date,
    );
    if (restBlock) throw new Error(restBlock);
    const rounds =
      input.rounds ?? special?.rounds ?? roundsForEventType(eventType);
    const specialConfig = input.specialEventId
      ? getEventConfig(input.specialEventId)
      : undefined;
    const weightLimit = specialConfig?.skipWeighIn
      ? undefined
      : weightLimitFor({
          eventType,
          ...(special ? { specialEventId: special.id } : {}),
          ...(input.weightClass ? { weightClass: input.weightClass } : {}),
        });
    if (weightLimit && boxer && !boxer.isRival && !input.allowWeightMiss) {
      const gameDate = get().gameDate;
      const daysAvailable = Math.max(0, daysBetween(gameDate, input.date));
      const check = assessEventWeight({
        body: {
          heightCm: boxer.heightCm,
          weightKg: boxer.weightKg,
          age: boxer.age,
          weightClass: boxer.weightClass,
          weightDate: boxer.weightDate,
          nutrition: boxer.nutrition,
        },
        limit: weightLimit,
        fromDate: gameDate,
        daysAvailable,
      });
      if (check.status === "impossible") {
        throw new Error(check.message);
      }
    }
    // Same-day fights default to "now" so prep can start immediately; future
    // dates default to the evening card time (21:00).
    const time =
      input.time ??
      (input.date <= get().gameDate ? get().gameTime : DEFAULT_FIGHT_TIME);
    const event: ManagerEvent = {
      id: newId("event"),
      date: input.date,
      time,
      eventType,
      rounds,
      boxerId: input.boxerId,
      rivalId: input.rivalId,
      ...(special ? { specialEventId: special.id } : {}),
      ...(weightLimit ? { weightLimit } : {}),
      status: "scheduled",
      createdAt: new Date().toISOString(),
    };
    commit(set, get, { events: [event, ...get().events] });
    return event;
  },

  updateEvent: (id, patch) => {
    const events = get().events.map((e) =>
      e.id === id ? { ...e, ...patch } : e,
    );
    commit(set, get, { events });
  },

  isEventReady: (eventId) => {
    const event = get().events.find((e) => e.id === eventId);
    if (!event) return false;
    const config = event.specialEventId
      ? getEventConfig(event.specialEventId)
      : undefined;
    if (config && isDailyEventConfig(config) && serverClockEnforced()) {
      if (!canUseServerClockForGates()) return false;
      const serverDate = authoritativeServerDateIso();
      if (serverDate < event.date) return false;
      if (serverDate > event.date) return true;
      const startHm = config.eventStartTime ?? DAILY_EVENT_START_TIME;
      return dailyFightsStarted(authoritativeServerHm(), startHm);
    }
    return isFightReady(event, get().gameDate, get().gameTime);
  },

  advanceToNextDay: () => {
    if (get().story.mafiaStatus === "gameover") {
      return { ok: false, reason: "La partida terminó" };
    }
    if (!get().uid) return { ok: false, reason: "Sin sesión activa" };
    const fromDate = get().gameDate;
    const toDate = addDays(fromDate, 1);
    const gymId = gymIdOf(get().gym);
    const rosterNow = get().boxers.filter(
      (b) => !b.isRival && !b.isOnboardingDemo,
    );

    // Close today's report for every gym boxer (trained / idle / injured).
    let dayLog = mergeDayLog(get().dayLog, [
      finalizeDayLogEntry(
        fromDate,
        rosterNow,
        get().dayLog.find((d) => d.date === fromDate),
        toDate,
      ),
    ]);

    const trainedIds = new Set(
      (dayLog.find((d) => d.date === fromDate)?.training ?? [])
        .filter((t) => (t.status ?? "trained") === "trained")
        .map((t) => t.boxerId),
    );
    // Boxers who trained today already aged one career day in runTrainingPlan.
    // Every gym boxer recovers fatigue for the night, after what he did today.
    const aged = get().boxers.map((b) =>
      closeBoxerFatigueDay(
        trainedIds.has(b.id)
          ? advanceBoxerEconomy(b, fromDate, toDate)
          : advanceBoxerCalendar(b, fromDate, 1),
        dayLogSessionTypes(dayLog, fromDate, b.id),
        toDate,
      ),
    );
    const fed = eatDays({
      boxers: aged,
      gymState: get().gymState,
      sponsorship: get().sponsorship,
      gymId,
      fromDate,
      days: 1,
      training: trainingTypesForDay(dayLog, fromDate),
      foodPerk: storyFoodPerk(get().story, fromDate),
      efficiencyMult: nutritionistEfficiency(get().gymState, fromDate),
    });
    const week = advanceGym(fed.gymState, toDate, rosterEntries(fed.boxers));
    const marketingUpdate = updateMarketingContracts(
      week.state.marketingContracts,
      toDate,
      new Set(
        fed.boxers
          .filter((b) => !b.isRival && !b.isOnboardingDemo)
          .map((b) => b.id),
      ),
    );
    const weekState = {
      ...week.state,
      marketingContracts: marketingUpdate.contracts,
    };
    let { boxers, events } = withoutDeparted(
      withPressPopularity(fed.boxers, week.boxerPopularity),
      get().events,
      week.departures,
    );
    const advancedOffice = advanceOffice(
      releaseAll(
        {
          sponsorship: get().sponsorship,
          mailbox: addMail(
            addMail(
              get().mailbox,
              week.reports.map((r) => reportMail(r, gymId)),
            ),
            marketingUpdate.renewals.map((o) => marketingMail(o, gymId)),
          ),
        },
        fed.boxers,
        week.departures,
        "salida",
        toDate,
        gymId,
      ),
      fromDate,
      toDate,
      officeContext(gymId, boxers, weekState),
    );
    const { office, scouting } = withScouts(
      advancedOffice,
      get().scouting,
      toDate,
      get().uid,
      gymId,
    );
    let synced = syncStoryWorld({
      story: get().story,
      gymState: weekState,
      mailbox: office.mailbox,
      boxers,
      gymId,
      date: toDate,
    });
    boxers = clearExpiredInjuries(synced.boxers, toDate);

    // Resolve the training scheduled for the new day (no clock jump). Entries
    // whose date was skipped, or that can no longer run, are refunded.
    let trainingSchedule = get().trainingSchedule;
    let gymState = synced.gymState;
    let pendingTrainMail = get().pendingTrainMail;
    const trainLocalDate = localDateInTimezone(
      new Date(),
      get().playerTimezone,
    );
    for (const entry of trainingSchedule.filter((p) => p.gameDate <= toDate)) {
      trainingSchedule = withoutScheduled(
        trainingSchedule,
        entry.boxerId,
        entry.gameDate,
      );
      const boxer = boxers.find((b) => b.id === entry.boxerId && !b.isRival);
      if (!boxer) continue;
      const refund = (why: string) => {
        gymState = refundScheduled(gymState, entry, boxer.name, toDate, why);
      };
      if (entry.gameDate < toDate) {
        refund("día no jugado");
        continue;
      }
      if (injuryBlocksTraining(boxer.injury, toDate)) {
        refund("lesión");
        continue;
      }
      const res = runTrainingPlan(toProfile(boxer), [scheduledDay(entry)], {
        startDate: toDate,
        fightDates: get().upcomingFightDates(boxer.id),
        bonuses: [
          ...trainingBonusSources(gymState),
          ...storyBonusSources(synced.story, toDate),
        ],
        freeSessions: freeSessionsFromFacilities(gymState.facilities),
        fatigue: trainingFatigueOptions(boxer),
      });
      if (!res.ok) {
        refund("no se pudo entrenar");
        continue;
      }
      boxers = boxers.map((b) =>
        b.id === boxer.id ? withTrainingResult(b, res.profile, res.report) : b,
      );
      const trained = trainedDayEntry(boxer, res.report);
      dayLog = mergeDayLog(dayLog, [
        {
          date: toDate,
          training: [trained],
        },
      ]);
      const reportLine = trainBoxerReportFromDayLog(trained);
      if (reportLine) {
        pendingTrainMail = queueTrainReports(
          pendingTrainMail,
          [reportLine],
          trainLocalDate,
          toDate,
        );
      }
    }

    synced = syncStoryWorld({
      story: synced.story,
      gymState,
      mailbox: synced.mailbox,
      boxers,
      gymId,
      date: toDate,
    });

    // Close inscription tournaments whose deadline landed; force-close
    // yesterday's open daily veladas when the calendar advances.
    const closedTourneys = closeDueTournaments({
      tournaments: get().tournaments,
      boxers: synced.boxers,
      gameDate: toDate,
      gameTime: DAY_START_TIME,
      forceCloseDailies: true,
    });
    events = [...closedTourneys.events, ...events];
    const tournaments = closedTourneys.tournaments;

    const due = openEventOnDate(events, toDate);
    const gameTime = due ? eventTime(due) : DAY_START_TIME;
    const socialSync = syncNpcDailyLikes({
      social: get().social,
      seedKey: `${get().uid ?? ""}:${gymId}`,
      gameDate: toDate,
      playerGymId: gymId,
    });
    const gymStateWithLikes =
      socialSync.playerFameGained > 0
        ? {
            ...synced.gymState,
            popularity: clampGymPopularity(
              synced.gymState.popularity + socialSync.playerFameGained,
            ),
          }
        : synced.gymState;
    if (
      !commit(set, get, {
        boxers: synced.boxers,
        events,
        tournaments,
        gameDate: toDate,
        gameTime,
        dayLog,
        trainingSchedule,
        pendingTrainMail,
        gymState: gymStateWithLikes,
        sponsorship: office.sponsorship,
        mailbox: synced.mailbox,
        scouting,
        story: synced.story,
        social: socialSync.social,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    get().flushDailyTrainMail();
    return {
      ok: true,
      gameDate: toDate,
      gameTime,
      ...(due ? { fightEventId: due.id } : {}),
    };
  },

  finishEvent: (id, result) => {
    const event = get().events.find((e) => e.id === id);
    if (!event || !isOpenEvent(event)) return;
    if (get().story.mafiaStatus === "gameover") return;
    // The fight takes place on its date: the calendar catches up first.
    const fromDate = get().gameDate;
    const elapsed = Math.max(0, daysBetween(fromDate, event.date));
    const fightDate = addDays(fromDate, elapsed);
    const tutorialBout = isTutorialEvent(get().tutorial, id);
    const fighter = get().boxers.find((b) => b.id === event.boxerId);
    if (!tutorialBout && fighter && !fighter.isRival && fightRestBlock(fighter, fightDate)) return;
    const rival = get().boxers.find((b) => b.id === event.rivalId);
    const aged = get().boxers.map((b) =>
      passFatigueDays(
        advanceBoxerCalendar(b, fromDate, elapsed),
        fromDate,
        elapsed,
        dayLogSessionTypes(get().dayLog, fromDate, b.id),
      ),
    );
    const fed = eatDays({
      boxers: aged,
      gymState: get().gymState,
      sponsorship: get().sponsorship,
      gymId: gymIdOf(get().gym),
      fromDate,
      days: elapsed,
      foodPerk: storyFoodPerk(get().story, fromDate),
      efficiencyMult: nutritionistEfficiency(get().gymState, fromDate),
    });
    const week = advanceGym(fed.gymState, fightDate, rosterEntries(fed.boxers));
    const advanced = withPressPopularity(fed.boxers, week.boxerPopularity);
    let gymState = week.state;
    const gymId = gymIdOf(get().gym);
    const gone = new Set(week.departures);
    let office = advanceOffice(
      releaseAll(
        {
          sponsorship: get().sponsorship,
          mailbox: addMail(
            get().mailbox,
            week.reports.map((r) => reportMail(r, gymId)),
          ),
        },
        advanced,
        week.departures,
        "salida",
        fightDate,
        gymId,
      ),
      fromDate,
      fightDate,
      officeContext(
        gymId,
        advanced.filter((b) => !gone.has(b.id)),
        gymState,
      ),
    );
    const desk = withScouts(office, get().scouting, fightDate, get().uid, gymId);
    office = desk.office;
    const economyMethod: FightMethod =
      result.method === "ko" || result.method === "tko" ? "ko" : "decision";
    let economy: FightEconomyReport | undefined;
    let gymReport: GymFightReport | undefined;
    const fought = advanced.map((b) => {
      if (b.id !== event.boxerId || b.isRival) return b;
      const tallied =
        result.outcome === "win"
          ? { ...b, wins: b.wins + 1 }
          : result.outcome === "loss"
            ? { ...b, losses: b.losses + 1 }
            : { ...b, draws: b.draws + 1 };
      const settled = settleContracts(office.sponsorship.contracts, {
        boxerId: b.id,
        outcome: result.outcome,
        method: economyMethod,
        popularity: b.popularity,
      });
      office = {
        ...office,
        sponsorship: { ...office.sponsorship, contracts: settled.contracts },
      };
      const resolved = resolveFightEconomy(economyOf(b), {
        date: fightDate,
        sponsorPayouts: settled.payouts,
        outcome: result.outcome,
        method: economyMethod,
        eventType: event.eventType,
        ...(event.specialEventId
          ? { specialEventId: event.specialEventId }
          : {}),
        rivalPopularity: rival?.popularity ?? 0,
        rivalRating: rival
          ? fighterRating({
              baseStats: {
                fuerza: rival.fuerza,
                agilidad: rival.agilidad,
                vitalidad: rival.vitalidad,
              },
              skills: rival.skills,
            })
          : 0,
      });
      economy = resolved.report;
      const paid = resolveGymFight(gymState, {
        date: fightDate,
        boxerId: b.id,
        boxerName: b.name,
        boxerPopularity: b.popularity,
        outcome: result.outcome,
        method: economyMethod,
        prize: resolved.report.prize.amount,
        sponsorTotal: resolved.report.sponsorTotal,
      });
      gymState = paid.state;
      gymReport = paid.report;
      const rested = withEconomy(tallied, resolved.state);
      if (tutorialBout) return rested;
      const koLoss =
        result.outcome === "loss" &&
        (result.method === "ko" || result.method === "tko");
      const tourney = event.tournamentId
        ? get().tournaments.find((t) => t.id === event.tournamentId)
        : undefined;
      const tourneyCfg = tourney
        ? getEventConfig(tourney.configId)
        : event.specialEventId
          ? getEventConfig(event.specialEventId)
          : undefined;
      const skipFatigue = isInsideEventFatigueShield(tourney, tourneyCfg);
      // Intra-event exempt: defer lastBoutDate until the bracket run ends.
      const deferCooldown = Boolean(tourneyCfg?.intraEventCooldownExempt);
      return {
        ...(skipFatigue
          ? rested
          : withFightFatigue(rested, result.round ?? event.rounds, koLoss)),
        ...(deferCooldown ? {} : { lastBoutDate: fightDate }),
      };
    });
    const closed = get().events.map((e) =>
      e.id === id
        ? {
            ...e,
            status: "done" as const,
            result: {
              ...result,
              ...(economy ? { economy } : {}),
              ...(gymReport ? { gym: gymReport } : {}),
            },
          }
        : e,
    );
    let { boxers, events } = withoutDeparted(fought, closed, week.departures);

    // Advance inscription tournament bracket / league points.
    let tournaments = get().tournaments;
    if (event.tournamentId && event.tournamentMatchId) {
      const tIdx = tournaments.findIndex((t) => t.id === event.tournamentId);
      if (tIdx >= 0) {
        const t = tournaments[tIdx]!;
        const cfg = getEventConfig(t.configId);
        if (cfg) {
          const winnerId =
            result.outcome === "win"
              ? event.boxerId
              : result.outcome === "loss"
                ? event.rivalId
                : null;
          let next = applyMatchResult(t, cfg, event.tournamentMatchId, {
            winnerId,
            draw: result.outcome === "draw",
          });
          next = autoResolveNpcMatches(
            next,
            cfg,
            tournamentScoreMap(boxers),
            `${next.id}:post:${event.tournamentMatchId}`,
          );
          const more = materializePlayerMatches({
            tournament: next,
            config: cfg,
            boxers,
            gameDate: fightDate,
            gameTime: eventTime(event),
          });
          next = more.tournament;
          events = [...more.events, ...events];

          // Round prizes (cash + fame) when the player's run ends.
          if (cfg.prizeByRound) {
            const entrant = next.entrants.find(
              (e) => e.boxerId === event.boxerId,
            );
            const runOver =
              entrant?.status === "eliminated" ||
              entrant?.status === "winner" ||
              next.status === "done";
            if (runOver) {
              const round = furthestRoundReached(next, event.boxerId);
              const prize = prizeForRound(cfg, Math.max(0, round));
              if (prize.cash > 0) {
                gymState = addIncome(gymState, {
                  kind: "premio",
                  label: `${cfg.label} · ronda ${round + 1}`,
                  amount: prize.cash,
                  date: fightDate,
                  boxerId: event.boxerId,
                });
              }
              if (prize.fame > 0) {
                boxers = boxers.map((b) =>
                  b.id === event.boxerId
                    ? {
                        ...b,
                        popularity: clampPopularity(b.popularity + prize.fame),
                      }
                    : b,
                );
              }
              if (cfg.intraEventCooldownExempt) {
                boxers = boxers.map((b) =>
                  b.id === event.boxerId
                    ? { ...b, lastBoutDate: fightDate }
                    : b,
                );
              }
            }
          }

          tournaments = tournaments.map((x, i) => (i === tIdx ? next : x));
        }
      }
    }

    // Ranking fights: small skill bump on moves used in prep plans.
    if (event.eventType === "ranking" && event.preparation?.plansByRound) {
      const used = new Set<string>();
      for (const plan of Object.values(event.preparation.plansByRound)) {
        for (const key of [
          "slot1",
          "slot2",
          "slot3",
          "slot4",
          "slot5",
          "slot6",
          "slot7",
        ] as const) {
          const move = plan[key];
          if (move) used.add(move);
        }
      }
      if (used.size > 0) {
        boxers = boxers.map((b) => {
          if (b.id !== event.boxerId || b.isRival) return b;
          const skills = { ...b.skills };
          for (const move of used) {
            if (move in skills) {
              skills[move] = Math.min(100, (skills[move] ?? 0) + 1.5);
            }
          }
          return { ...b, skills };
        });
      }
    }

    let tutorial = get().tutorial;
    const fightIndex =
      tutorial.status === "active" ? fightIndexOfEvent(tutorial, id) : null;
    const isTutorialFight =
      fightIndex === 1 || fightIndex === 2 || fightIndex === 3;
    // Tutorial bubble: freeze gameDate for fights 1–2; fight 3 may already
    // have advanced a day after train2.
    const freezeDate = fightIndex === 1 || fightIndex === 2;

    // Passive sponsor offer after a relevant fight (never during tutorial fights).
    if (!isTutorialFight) {
      const postOffers = offerAfterEvent({
        seedKey: gymId,
        gymId,
        date: fightDate,
        roster: sponsorRoster(boxers),
        gymPopularity: gymState.popularity,
        contracts: office.sponsorship.contracts,
        pending: openOffers(office.mailbox, gymId).map((m) => m.offer),
      });
      if (postOffers.length > 0) {
        office = {
          ...office,
          mailbox: addMail(office.mailbox, postOffers.map(offerMail)),
        };
      }
    }

    // Fight reports no longer go to correo; history stays on the boxer profile.
    let synced = syncStoryWorld({
      story: get().story,
      gymState,
      mailbox: office.mailbox,
      boxers,
      gymId,
      date: fightDate,
    });
    if (fightIndex === 1) {
      tutorial = {
        ...tutorial,
        phase: "post_fight1",
        lastFinishedFight: 1,
        nutritionLocked: true,
      };
    } else if (fightIndex === 2) {
      const picked = event.preparation?.playerStyle;
      if (picked && tutorialConfig.selectableStyles.includes(picked)) {
        synced = {
          ...synced,
          boxers: synced.boxers.map((b) =>
            b.id === event.boxerId && !b.isRival ? { ...b, style: picked } : b,
          ),
        };
      }
      // v2.2: skip calendar_discover — go straight to sponsor mail.
      const gymIdLocal = gymIdOf(get().gym);
      const date = get().gameDate;
      const postOffers = offerAfterEvent({
        seedKey: gymIdLocal,
        gymId: gymIdLocal,
        date,
        roster: sponsorRoster(synced.boxers),
        gymPopularity: synced.gymState.popularity,
        contracts: office.sponsorship.contracts,
        pending: openOffers(synced.mailbox, gymIdLocal).map((m) => m.offer),
      });
      let mailbox = synced.mailbox;
      if (postOffers.length > 0) {
        mailbox = addMail(mailbox, postOffers.map(offerMail));
      } else {
        const forced = seedOffers(
          { sponsorship: office.sponsorship, mailbox },
          date,
          officeContext(gymIdLocal, synced.boxers, synced.gymState),
        );
        mailbox = forced.mailbox;
      }
      synced = { ...synced, mailbox };
      tutorial = {
        ...tutorial,
        phase: "sponsor_mail",
        lastFinishedFight: 2,
        nutritionLocked: false,
        calendarDiscovered: true,
      };
    } else if (fightIndex === 3) {
      let gymAfter = synced.gymState;
      let bonusPaid = tutorial.tournamentBonusPaid;
      const bonus = tournamentBonusAmount();
      if (!bonusPaid) {
        gymAfter = addIncome(gymAfter, {
          kind: "premio",
          label: `Bonus ${tutorialConfig.tournamentLabel}`,
          amount: bonus,
          date: get().gameDate,
          boxerId: event.boxerId,
        });
        bonusPaid = true;
      }
      const fightPrizes =
        tutorialConfig.prizes.fight1 +
        tutorialConfig.prizes.fight2 +
        tutorialConfig.prizes.fight3;
      const prizeMail = buildTutorialInfoMail({
        gymId,
        boxerId: event.boxerId,
        date: get().gameDate,
        variant: "prize",
        subject: tutorialConfig.copy.prizeSubject,
        body: tutorialConfig.copy.prizeBody,
        rewards: {
          cash: fightPrizes + (bonusPaid ? bonus : 0),
          fightPrizes,
          bonus: bonusPaid ? bonus : 0,
          skillsNote:
            "Esquivar, Salir + combos + matchups de táctica/guardia del tutorial",
        },
      });
      synced = {
        ...synced,
        gymState: gymAfter,
        mailbox: maybeSendDailyInvite(
          addMail(synced.mailbox, [prizeMail]),
          gymId,
          get().gameDate,
        ),
      };
      tutorial = completeTutorialState({
        ...tutorial,
        lastFinishedFight: 3,
        tournamentBonusPaid: bonusPaid,
        nutritionLocked: false,
      });
    }
    const tournamentsAfterTutorial =
      tutorial.status === "completed"
        ? tournaments.map((t) =>
            t.id === TUTORIAL_TOURNAMENT_ID
              ? { ...t, status: "done" as const }
              : t,
          )
        : tournaments;
    commit(set, get, {
      events,
      tournaments: tournamentsAfterTutorial,
      boxers: synced.boxers,
      gymState: synced.gymState,
      sponsorship: office.sponsorship,
      mailbox: synced.mailbox,
      scouting: desk.scouting,
      story: synced.story,
      tutorial,
      ...(freezeDate
        ? { gameTime: eventTime(event) }
        : elapsed > 0
          ? { gameDate: fightDate, gameTime: eventTime(event) }
          : { gameTime: eventTime(event) }),
    });
  },

  upcomingFightDates: (boxerId) => {
    const { events, gameDate } = get();
    return events
      .filter(
        (e) =>
          e.boxerId === boxerId && isOpenEvent(e) && e.date > gameDate,
      )
      .map((e) => e.date)
      .sort();
  },

  nextEvent: (boxerId) => {
    const { events, gameDate } = get();
    return events
      .filter(
        (e) =>
          e.boxerId === boxerId && isOpenEvent(e) && e.date > gameDate,
      )
      .sort((a, b) => a.date.localeCompare(b.date))[0];
  },

  gymId: () => gymIdOf(get().gym),

  unreadMail: () => unreadCount(get().mailbox, gymIdOf(get().gym)),

  readMail: (id) => {
    const mailbox = markRead(get().mailbox, id);
    if (mailbox !== get().mailbox) commit(set, get, { mailbox });
  },

  answerOffer: (mailId, accept) => {
    if (get().story.mafiaStatus === "gameover") {
      return { ok: false, reason: "La partida terminó" };
    }
    const rosterIds = get().roster().map((b) => b.id);
    const mail = get().mailbox.items.find((m) => m.id === mailId);
    const boxerPop =
      mail && mail.kind === "oferta"
        ? (get().boxers.find((b) => b.id === mail.offer.boxerId)?.popularity ?? 0)
        : 0;
    const res = answerOfferIn(
      { sponsorship: get().sponsorship, mailbox: get().mailbox },
      mailId,
      accept,
      get().gameDate,
      rosterIds,
      { gymLevel: get().gymState.level, boxerPopularity: boxerPop },
    );
    if (!res.ok) return res;
    const tutorial = get().tutorial;
    const continueAfterSponsor =
      accept &&
      tutorial.status === "active" &&
      tutorial.phase === "sponsor_mail";
    if (
      !commit(set, get, {
        sponsorship: res.office.sponsorship,
        mailbox: res.office.mailbox,
        ...(continueAfterSponsor
          ? {
              tutorial: {
                ...tutorial,
                phase: "train2",
                nutritionLocked: true,
              },
            }
          : {}),
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      ...(res.contract ? { contract: res.contract } : {}),
      ...(continueAfterSponsor ? { tutorialTrain2: true } : {}),
    };
  },

  dismissTutorialCompleteMessage: () => {
    const tutorial = get().tutorial;
    if (!tutorial.completeMessagePending) return;
    commit(set, get, {
      tutorial: { ...tutorial, completeMessagePending: false },
    });
  },

  markTutorialRestCadenceTipShown: () => {
    const tutorial = get().tutorial;
    if (tutorial.restCadenceTipShown) return;
    commit(set, get, {
      tutorial: markRestCadenceTipShown(tutorial),
    });
  },

  answerStoryMail: (mailId, accept) => {
    if (get().story.mafiaStatus === "gameover") {
      return { ok: false, reason: "La partida terminó" };
    }
    const roster = get().roster();
    const res = answerStoryOffer(get().story, get().gymState, get().mailbox, {
      mailId,
      accept,
      date: get().gameDate,
      gymId: gymIdOf(get().gym),
      rosterSize: roster.length,
      weightClass: roster[0]?.weightClass,
    });
    if (!res.ok) return res;
    let boxers = get().boxers;
    let boxer: ManagerBoxer | undefined;
    if (res.recruit) {
      boxer = storyRecruitToBoxer(
        res.recruit,
        get().gameDate,
        new Date().toISOString(),
      );
      boxers = [...boxers, boxer];
    }
    if (
      !commit(set, get, {
        story: res.story,
        gymState: res.gymState,
        mailbox: res.mailbox,
        boxers,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, ...(boxer ? { boxer } : {}) };
  },

  acceptTutorial: (mailId) => {
    const mail = get().mailbox.items.find((m) => m.id === mailId);
    if (!mail || mail.kind !== "tutorial") {
      return { ok: false, reason: "Correo de tutorial no encontrado" };
    }
    if (mail.status !== "pendiente") {
      return { ok: false, reason: "Esta invitación ya se respondió" };
    }
    const boxer = get().boxers.find((b) => b.id === mail.payload.boxerId);
    if (!boxer || boxer.isRival) {
      return { ok: false, reason: "Boxeador del tutorial no encontrado" };
    }
    const gymId = gymIdOf(get().gym);
    const start = get().gameDate;
    const ids = specialIds();
    const key = `${get().uid ?? ""}:${gymId}`;
    const now = new Date().toISOString();
    // Only schedule fight 1 now; fight 2 is created after training (same date).
    const rivalId = pickTutorialRivalId({ key, index: 1 });
    const rival = get().boxers.find((b) => b.id === rivalId && b.isRival);
    if (!rival) {
      return { ok: false, reason: "No hay rival de circuito disponible" };
    }
    const equalRival = equalizeTutorialRivalStats(rival, boxer);
    const special = getSpecialEvent(ids[0]!);
    const event: ManagerEvent = {
      id: newId("event"),
      date: start,
      time: DAY_START_TIME,
      eventType: special?.eventType ?? tutorialConfig.eventType,
      rounds: special?.rounds ?? tutorialConfig.rounds,
      boxerId: boxer.id,
      rivalId: equalRival.id,
      specialEventId: ids[0],
      tournamentId: TUTORIAL_TOURNAMENT_ID,
      status: "scheduled",
      createdAt: now,
      tutorialRivalPlans: tutorialFight1RivalPlans(
        special?.rounds ?? tutorialConfig.rounds,
        equalRival,
      ),
    };
    const tutorialCup: TournamentInstance = {
      id: TUTORIAL_TOURNAMENT_ID,
      configId: TUTORIAL_TOURNAMENT_CONFIG_ID,
      status: "in_progress",
      openedOn: start,
      registrationDeadline: start,
      entrants: [
        {
          boxerId: boxer.id,
          isNpc: false,
          enrolledOn: start,
          feePaid: 0,
          status: "active",
        },
        {
          boxerId: rival.id,
          isNpc: true,
          enrolledOn: start,
          feePaid: 0,
          status: "active",
        },
      ],
      matches: [],
    };
    const mailbox = {
      items: get().mailbox.items.map((m) =>
        m.id === mailId && m.kind === "tutorial"
          ? { ...m, status: "aceptada" as const, read: true }
          : m,
      ),
    };
    const chosen =
      get().tutorial.chosenMoves.length > 0
        ? get().tutorial.chosenMoves
        : Object.keys(boxer.skills).filter((k) =>
            tutorialConfig.basicMoves.includes(k),
          );
    const tutorial: TutorialState = {
      ...emptyTutorialState(),
      status: "active",
      phase: "manager_talk",
      boxerId: boxer.id,
      mailId,
      fightIds: [event.id],
      rivalIds: [rival.id],
      nutritionLocked: true,
      tournamentBonusPaid: false,
      lastFinishedFight: null,
      chosenMoves: chosen,
      calendarDiscovered: false,
      tutorialDay: 0,
    };
    const boxersCleared = get().boxers.map((b) => {
      if (b.id === boxer.id && !b.isRival) return clearTutorialCombos(b);
      if (b.id === equalRival.id) return equalRival;
      return b;
    });
    if (
      !commit(set, get, {
        boxers: boxersCleared,
        events: [event, ...get().events],
        tournaments: [
          tutorialCup,
          ...get().tournaments.filter((t) => t.id !== TUTORIAL_TOURNAMENT_ID),
        ],
        mailbox,
        tutorial,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, fightIds: tutorial.fightIds };
  },

  skipTutorial: () => {
    const tutorial = get().tutorial;
    if (
      tutorial.status === "completed" ||
      tutorial.status === "skipped" ||
      tutorial.status === "inactive"
    ) {
      return { ok: true };
    }
    const openIds = new Set(tutorial.fightIds);
    const events = get().events.map((e) =>
      openIds.has(e.id) && e.status !== "done"
        ? { ...e, status: "withdrawn" as const }
        : e,
    );
    let mailbox: Mailbox = {
      items: get().mailbox.items.map((m) =>
        m.kind === "tutorial" && m.status === "pendiente"
          ? { ...m, status: "saltada" as const, read: true }
          : m,
      ),
    };
    mailbox = maybeSendDailyInvite(
      mailbox,
      gymIdOf(get().gym),
      get().gameDate,
    );
    if (
      !commit(set, get, {
        events,
        tournaments: get().tournaments.map((t) =>
          t.id === TUTORIAL_TOURNAMENT_ID ? { ...t, status: "done" as const } : t,
        ),
        mailbox,
        tutorial: {
          ...tutorial,
          status: "skipped",
          phase: "done",
          nutritionLocked: false,
          lastFinishedFight: null,
        },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  acknowledgeTutorialIntro: () => {
    const tutorial = get().tutorial;
    if (
      tutorial.status !== "active" ||
      (tutorial.phase !== "manager_talk" && tutorial.phase !== "intro")
    ) {
      return { ok: false, reason: "La charla del manager no está pendiente" };
    }
    const eventId = tutorial.fightIds[0];
    if (!eventId) return { ok: false, reason: "Falta la pelea 1 del tutorial" };
    if (
      !commit(set, get, {
        tutorial: { ...tutorial, phase: "fight1" },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, eventId };
  },

  acknowledgeTutorialPostFight1: () => {
    const tutorial = get().tutorial;
    if (tutorial.status !== "active" || tutorial.phase !== "post_fight1") {
      return { ok: false, reason: "No hay charla post-pelea pendiente" };
    }
    if (
      !commit(set, get, {
        tutorial: {
          ...tutorial,
          phase: "train1",
          tutorialDay: tutorial.tutorialDay + tutorialConfig.daysBetweenFights,
          nutritionLocked: true,
        },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  runTutorialTraining: (_trainedMoves) => {
    const current = get().tutorial;
    if (current.status !== "active") {
      return { ok: false, reason: "El tutorial no está activo" };
    }
    if (!tutorialTrainingPending(current)) {
      return { ok: false, reason: "No toca entrenar en el tutorial ahora" };
    }
    void _trainedMoves;

    // train2 → fight3 (free train; advance real gameDate one day).
    if (tutorialFreeTraining(current) || current.phase === "train2") {
      return get().runTutorialTrain2ToFight3();
    }

    // Training reached without the post-fight talk: apply its day step too.
    const tutorial: TutorialState =
      current.phase === "post_fight1"
        ? {
            ...current,
            phase: "train1",
            tutorialDay:
              current.tutorialDay + tutorialConfig.daysBetweenFights,
          }
        : current;
    const boxerId = tutorial.boxerId;
    if (!boxerId) return { ok: false, reason: "Sin boxeador de tutorial" };
    const forceMove = tutorialConfig.forceTrainMove;
    // Train1 lesson: only Salir (UI locks the picker). Basics stay novice
    // via applyTutorialSkillGains; do not auto-train other moves here.
    const ensureMoves = [forceMove];
    const fromDate = get().gameDate;
    const gymId = gymIdOf(get().gym);
    const now = new Date().toISOString();
    const boxer = get().boxers.find((b) => b.id === boxerId && !b.isRival);
    if (!boxer) return { ok: false, reason: "Sin boxeador de tutorial" };

    // Isolated bubble: skill gains + combo grant — do not advance gameDate.
    const trained = applyTutorialSkillGains(
      {
        ...boxer,
        skills: {
          ...boxer.skills,
          ...Object.fromEntries(
            ensureMoves.map((m) => [m, boxer.skills[m] ?? NOVICE_MOVE_SKILL]),
          ),
          // Guarantee the unlock move got a meaningful bump for the lesson.
          [forceMove]: Math.min(
            100,
            Math.max(
              boxer.skills[forceMove] ?? NOVICE_MOVE_SKILL,
              NOVICE_MOVE_SKILL,
            ) + (tutorialConfig.trainingSkillGain[forceMove] ?? 8),
          ),
        },
      },
      ensureMoves,
    );
    const { boxer: withCombos, granted } = grantTutorialCombos(trained);

    const key = `${get().uid ?? ""}:${gymId}`;
    const rivalId = pickTutorialRivalId({
      key,
      index: 2,
      excludeIds: tutorial.rivalIds,
    });
    let rival = get().boxers.find((b) => b.id === rivalId && b.isRival);
    if (!rival) {
      return { ok: false, reason: "No hay rival de circuito disponible" };
    }
    const equalRival = equalizeTutorialRivalStats(rival, withCombos);
    const boxers = get().boxers.map((b) => {
      if (b.id === boxerId && !b.isRival) return withCombos;
      if (b.id === equalRival.id) return equalRival;
      return b;
    });

    const ids = specialIds();
    const special = getSpecialEvent(ids[1]!);
    const event2: ManagerEvent = {
      id: newId("event"),
      date: fromDate,
      time: DAY_START_TIME,
      eventType: special?.eventType ?? tutorialConfig.eventType,
      rounds: special?.rounds ?? tutorialConfig.rounds,
      boxerId,
      rivalId: equalRival.id,
      specialEventId: ids[1],
      tournamentId: TUTORIAL_TOURNAMENT_ID,
      status: "scheduled",
      createdAt: now,
      tutorialRivalPlans: tutorialFight2RivalPlans(
        special?.rounds ?? tutorialConfig.rounds,
        equalRival,
      ),
    };
    const comboNote =
      granted.length > 0
        ? ` Combos desbloqueados: ${granted.join(", ")}.`
        : "";
    const skillIds = [
      ...new Set([
        ...ensureMoves,
        forceMove,
        ...Object.keys(tutorialConfig.trainingSkillGain),
        ...tutorialConfig.basicMoves,
      ]),
    ];
    const skillDeltas = skillIds
      .map((id) => {
        const from = boxer.skills[id] ?? 0;
        const to = withCombos.skills[id] ?? 0;
        return from === to ? null : { id, from, to };
      })
      .filter((d): d is { id: string; from: number; to: number } => d != null);
    const statDeltas = (
      [
        ["fuerza", boxer.fuerza, withCombos.fuerza],
        ["agilidad", boxer.agilidad, withCombos.agilidad],
        ["vitalidad", boxer.vitalidad, withCombos.vitalidad],
      ] as const
    )
      .filter(([, from, to]) => from !== to)
      .map(([id, from, to]) => ({ id, from, to }));
    const trainMail = buildTutorialInfoMail({
      gymId,
      boxerId,
      date: fromDate,
      variant: "training_report",
      subject: tutorialConfig.copy.trainingReportSubject,
      body: `${tutorialConfig.copy.trainingReportBody}${comboNote}`,
      training: {
        boxerName: withCombos.name,
        statDeltas,
        skillDeltas,
        grantedCombos: granted,
      },
    });
    if (
      !commit(set, get, {
        boxers,
        events: [event2, ...get().events],
        mailbox: addMail(get().mailbox, [trainMail]),
        tutorial: {
          ...tutorial,
          phase: "fight2",
          fightIds: [...tutorial.fightIds, event2.id],
          rivalIds: [...tutorial.rivalIds, equalRival.id],
          nutritionLocked: true,
          tutorialDay:
            tutorial.tutorialDay + tutorialConfig.daysBetweenFights,
        },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      fromDate,
      toDate: fromDate,
      nextEventId: event2.id,
      grantedCombos: granted,
      dayChange: true as const,
    };
  },

  runTutorialTrain2ToFight3: () => {
    const tutorial = get().tutorial;
    if (tutorial.status !== "active" || tutorial.phase !== "train2") {
      return { ok: false, reason: "No toca el entrenamiento libre del tutorial" };
    }
    const boxerId = tutorial.boxerId;
    if (!boxerId) return { ok: false, reason: "Sin boxeador de tutorial" };
    const fromDate = get().gameDate;
    const toDate = addDays(fromDate, 1);
    const gymId = gymIdOf(get().gym);
    const now = new Date().toISOString();
    const key = `${get().uid ?? ""}:${gymId}`;
    const rivalId = pickTutorialRivalId({
      key,
      index: 3,
      excludeIds: tutorial.rivalIds,
    });
    const rival = get().boxers.find((b) => b.id === rivalId && b.isRival);
    if (!rival) {
      return { ok: false, reason: "No hay rival de circuito disponible" };
    }
    const ids = specialIds();
    const special = getSpecialEvent(ids[2]!);
    const event3: ManagerEvent = {
      id: newId("event"),
      date: toDate,
      time: DAY_START_TIME,
      eventType: special?.eventType ?? tutorialConfig.eventType,
      rounds: special?.rounds ?? tutorialConfig.rounds,
      boxerId,
      rivalId: rival.id,
      specialEventId: ids[2],
      tournamentId: TUTORIAL_TOURNAMENT_ID,
      status: "scheduled",
      createdAt: now,
      tutorialRivalPlans: tutorialFight3RivalPlans(
        special?.rounds ?? tutorialConfig.rounds,
      ),
    };
    if (
      !commit(set, get, {
        gameDate: toDate,
        events: [event3, ...get().events],
        tutorial: {
          ...tutorial,
          phase: "fight3",
          fightIds: [...tutorial.fightIds, event3.id],
          rivalIds: [...tutorial.rivalIds, rival.id],
          nutritionLocked: true,
          tutorialDay: tutorial.tutorialDay + 1,
        },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return {
      ok: true,
      fromDate,
      toDate,
      nextEventId: event3.id,
      grantedCombos: [] as string[],
      dayChange: true as const,
      fight3: true as const,
    };
  },

  discoverTutorialCalendar: () => {
    const tutorial = get().tutorial;
    if (
      tutorial.status !== "active" ||
      tutorial.phase !== "calendar_discover"
    ) {
      return { ok: false, reason: "Todavía no toca descubrir el calendario" };
    }
    const gymId = gymIdOf(get().gym);
    const date = get().gameDate;
    // Forced first sponsorship mail as the last tutorial step.
    const postOffers = offerAfterEvent({
      seedKey: gymId,
      gymId,
      date,
      roster: sponsorRoster(get().boxers),
      gymPopularity: get().gymState.popularity,
      contracts: get().sponsorship.contracts,
      pending: openOffers(get().mailbox, gymId).map((m) => m.offer),
    });
    let mailbox = get().mailbox;
    if (postOffers.length > 0) {
      mailbox = addMail(mailbox, postOffers.map(offerMail));
    } else {
      // Guaranteed drop even if the roster/popularity gate would skip.
      const forced = seedOffers(
        { sponsorship: get().sponsorship, mailbox },
        date,
        officeContext(gymId, get().boxers, get().gymState),
      );
      mailbox = forced.mailbox;
    }
    if (
      !commit(set, get, {
        mailbox,
        tutorial: {
          ...tutorial,
          status: "active",
          phase: "sponsor_mail",
          calendarDiscovered: true,
          nutritionLocked: false,
        },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  acknowledgeTutorialSponsor: () => {
    const tutorial = get().tutorial;
    if (tutorial.status !== "active" || tutorial.phase !== "sponsor_mail") {
      return { ok: false, reason: "No hay paso de patrocinio pendiente" };
    }
    // v2.2: accepting sponsor continues to free training (train2), not done.
    if (
      !commit(set, get, {
        tutorial: {
          ...tutorial,
          phase: "train2",
          nutritionLocked: true,
        },
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  syncTutorialRivalStyle: (playerStyle) => {
    const tutorial = get().tutorial;
    if (
      tutorial.status !== "active" ||
      (tutorial.phase !== "fight2" && tutorial.phase !== "fight3")
    ) {
      return { ok: false, reason: "No aplica fuera de la pelea 2/3" };
    }
    const rivalId = tutorial.rivalIds[1];
    if (!rivalId) return { ok: false, reason: "Rival de la pelea 2 no encontrado" };
    const style = rivalStyleWeakTo(playerStyle);
    const boxers = get().boxers.map((b) =>
      b.id === rivalId ? { ...b, style } : b,
    );
    if (!commit(set, get, { boxers })) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  payMafia: () => {
    if (get().story.mafiaStatus === "gameover") {
      return { ok: false, reason: "La partida terminó" };
    }
    const res = payMafiaLoan(
      get().story,
      get().gymState,
      get().mailbox,
      get().gameDate,
    );
    if (!res.ok) return res;
    if (
      !commit(set, get, {
        story: res.story,
        gymState: res.gymState,
        mailbox: res.mailbox,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true };
  },

  fightMafia: (boxerId) => {
    if (get().story.mafiaStatus === "gameover") {
      return { ok: false, reason: "La partida terminó" };
    }
    const boxer = get().boxers.find((b) => b.id === boxerId && !b.isRival);
    if (!boxer) return { ok: false, reason: "Boxeador no encontrado" };
    if (injuryBlocksTraining(boxer.injury, get().gameDate)) {
      return { ok: false, reason: "Ese boxeador está lesionado" };
    }
    const rest = fightRestBlock(boxer, get().gameDate);
    if (rest) return { ok: false, reason: rest };
    const res = fightMafiaLoan(get().story, get().gymState, get().mailbox, {
      date: get().gameDate,
      gymId: gymIdOf(get().gym),
      boxerId: boxer.id,
      boxerName: boxer.name,
      vitalidad: boxer.vitalidad,
    });
    if (!res.ok) return res;
    const boxers = get().boxers.map((b) =>
      b.id === boxer.id
        ? { ...b, injury: res.injury, losses: b.losses + 1, lastBoutDate: get().gameDate }
        : b,
    );
    if (
      !commit(set, get, {
        story: res.story,
        gymState: res.gymState,
        mailbox: res.mailbox,
        boxers,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, summary: res.summary, rounds: res.rounds };
  },

  renewContract: (contractId) => {
    const mail = openOffers(get().mailbox, gymIdOf(get().gym)).find(
      (m) => m.offer.contractId === contractId,
    );
    if (!mail) return { ok: false, reason: "La renovación aún no está disponible" };
    return get().answerOffer(mail.id, true);
  },

  trainingSponsorToday: () =>
    trainingSponsor(get().sponsorship, gymIdOf(get().gym), get().gameDate),

  sponsorStaffToday: () =>
    sponsorStaff(get().sponsorship, gymIdOf(get().gym), get().gameDate),

  trainBoxer: (boxerId, days) => {
    if (get().story.mafiaStatus === "gameover") {
      return { ok: false, reason: "La partida terminó" };
    }
    const boxer = get().boxers.find((b) => b.id === boxerId);
    if (!boxer || boxer.isRival) {
      return { ok: false, reason: "Boxeador no encontrado" };
    }
    const fromDate = get().gameDate;
    if (injuryBlocksTraining(boxer.injury, fromDate)) {
      return {
        ok: false,
        reason: `${boxer.name} está lesionado hasta el ${boxer.injury!.untilDate}`,
      };
    }
    if (days.length === 0) {
      return { ok: false, reason: "Agenda vacía" };
    }
    const already = get().dayLog.find((d) => d.date === fromDate);
    const tutorialTrain2 =
      get().tutorial.status === "active" && get().tutorial.phase === "train2";
    if (
      !tutorialTrain2 &&
      already?.training.some(
        (t) => t.boxerId === boxerId && (t.status ?? "trained") === "trained",
      )
    ) {
      return {
        ok: false,
        reason: "Hay entrenamiento en curso para hoy",
      };
    }
    const fightDates = get().upcomingFightDates(boxerId);
    const horizon = trainingHorizon(fromDate, fightDates);
    if (horizon !== null && days.length > horizon) {
      return { ok: false, reason: "La agenda pasa de la fecha de la pelea" };
    }
    if (days.length > TRAINING_LOOKAHEAD_DAYS + 1) {
      return {
        ok: false,
        reason: `Solo puedes programar hasta ${TRAINING_LOOKAHEAD_DAYS} días hacia adelante`,
      };
    }
    for (let i = 0; i < days.length; i++) {
      const dayError = validateDay(days[i]!.sessions, {
        preFight: isPreFightDay(addDays(fromDate, i), fightDates),
      });
      if (dayError) return { ok: false, reason: `Día ${i + 1}: ${dayError}` };
      if (
        i > 0 &&
        days[i]!.sessions.length > 0 &&
        scheduledOn(get().trainingSchedule, boxerId, addDays(fromDate, i))
      ) {
        return {
          ok: false,
          reason: `Día ${i + 1}: ya tiene entrenamiento programado`,
        };
      }
    }
    const sponsor = get().trainingSponsorToday();
    const discount = sponsor
      ? { pct: sponsor.pct, label: sponsor.brandName }
      : null;
    const freeSessions = freeSessionsFromFacilities(get().gymState.facilities);
    const costBreakdown = planCostBreakdown(days, discount, freeSessions);
    if (costBreakdown.net > Math.max(0, get().gymState.cash)) {
      return {
        ok: false,
        reason: `Dinero insuficiente: la agenda cuesta ${costBreakdown.net} y tienes ${Math.max(0, Math.floor(get().gymState.cash))}`,
      };
    }

    // Apply only today; remaining days wait for Dev / pass day.
    const todayPlan = [days[0]!];
    const res = runTrainingPlan(toProfile(boxer), todayPlan, {
      startDate: fromDate,
      fightDates,
      bonuses: [
        ...trainingBonusSources(get().gymState),
        ...storyBonusSources(get().story, fromDate),
      ],
      discount,
      freeSessions,
      fatigue: trainingFatigueOptions(boxer),
    });
    if (!res.ok) return res;

    // Charge the full multi-day plan up front.
    const covered = costBreakdown.discount;
    const paid = spendCash(get().gymState, {
      kind: "entrenamiento",
      label: covered
        ? `Entrenamiento de ${boxer.name} (${covered.label} cubre ${Math.round(covered.pct * 100)}%)`
        : `Entrenamiento de ${boxer.name}`,
      amount: costBreakdown.net,
      date: fromDate,
      boxerId,
    });
    if (!paid.ok) return paid;

    const report: TrainingRunReport = {
      ...res.report,
      cost: costBreakdown.net,
      costBreakdown,
      ...(days.length > 1
        ? { endDate: addDays(fromDate, days.length) }
        : {}),
    };

    const boxers = get().boxers.map((b) =>
      b.id === boxerId ? withTrainingResult(b, res.profile, res.report) : b,
    );
    const trained = trainedDayEntry(boxer, res.report);
    const dayLog = mergeDayLog(get().dayLog, [
      { date: fromDate, training: [trained] },
    ]);
    // Each future day keeps what it cost so it can be refunded; today takes
    // the rest of the plan's net so the total charged stays the plan's net.
    let trainingSchedule = get().trainingSchedule;
    let futurePaid = 0;
    days.slice(1).forEach((day, i) => {
      if (day.sessions.length === 0) return;
      const left = Math.max(0, costBreakdown.net - futurePaid);
      const paidDay = Math.min(
        left,
        planCostBreakdown([day], discount, freeSessions).net,
      );
      futurePaid += paidDay;
      trainingSchedule = withScheduled(trainingSchedule, {
        boxerId,
        gameDate: addDays(fromDate, i + 1),
        sessions: day.sessions,
        paid: paidDay,
      });
    });
    const scheduledDays = days
      .slice(1)
      .filter((d) => d.sessions.length > 0).length;
    const reportLine = trainBoxerReportFromDayLog(trained);
    const localDate = localDateInTimezone(new Date(), get().playerTimezone);
    const pendingTrainMail = reportLine
      ? queueTrainReports(
          get().pendingTrainMail,
          [reportLine],
          localDate,
          fromDate,
        )
      : get().pendingTrainMail;

    if (
      !commit(set, get, {
        boxers,
        dayLog,
        trainingSchedule,
        gymState: paid.state,
        pendingTrainMail,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    get().flushDailyTrainMail();
    return {
      ok: true,
      report,
      fromDate,
      toDate: fromDate,
      weeklyReports: [],
      departed: [],
      food: [],
      scheduledDays,
    };
  },

  scheduleTraining: (boxerId, date, sessions) => {
    if (get().story.mafiaStatus === "gameover") {
      return { ok: false, reason: "La partida terminó" };
    }
    const boxer = get().boxers.find((b) => b.id === boxerId);
    if (!boxer || boxer.isRival) {
      return { ok: false, reason: "Boxeador no encontrado" };
    }
    const today = get().gameDate;
    if (date <= today) {
      return { ok: false, reason: "Solo se programan días futuros" };
    }
    const fightDates = get().upcomingFightDates(boxerId);
    const block = trainingDateBlock(today, date, fightDates);
    if (block) return { ok: false, reason: block };
    if (injuryBlocksTraining(boxer.injury, date)) {
      return {
        ok: false,
        reason: `${boxer.name} está lesionado hasta el ${boxer.injury!.untilDate}`,
      };
    }
    if (sessions.length === 0) return { ok: false, reason: "Agenda vacía" };
    if (scheduledOn(get().trainingSchedule, boxerId, date)) {
      return { ok: false, reason: "Ese día ya tiene entrenamiento programado" };
    }
    const dayError = validateDay(sessions, {
      preFight: isPreFightDay(date, fightDates),
    });
    if (dayError) return { ok: false, reason: dayError };
    const sponsor = get().trainingSponsorToday();
    const discount = sponsor
      ? { pct: sponsor.pct, label: sponsor.brandName }
      : null;
    const freeSessions = freeSessionsFromFacilities(get().gymState.facilities);
    const costBreakdown = planCostBreakdown([{ sessions }], discount, freeSessions);
    const paid = spendCash(get().gymState, {
      kind: "entrenamiento",
      label: `Entrenamiento programado de ${boxer.name} (${date})`,
      amount: costBreakdown.net,
      date: today,
      boxerId,
    });
    if (!paid.ok) {
      return {
        ok: false,
        reason: `Dinero insuficiente: el día cuesta ${costBreakdown.net} y tienes ${Math.max(0, Math.floor(get().gymState.cash))}`,
      };
    }
    const entry: ScheduledTraining = {
      boxerId,
      gameDate: date,
      sessions,
      paid: costBreakdown.net,
    };
    if (
      !commit(set, get, {
        trainingSchedule: withScheduled(get().trainingSchedule, entry),
        gymState: paid.state,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, entry, costBreakdown };
  },

  cancelScheduledTraining: (boxerId, date) => {
    const entry = scheduledOn(get().trainingSchedule, boxerId, date);
    if (!entry) return { ok: false, reason: "No hay entrenamiento programado ese día" };
    if (date <= get().gameDate) {
      return { ok: false, reason: "Solo se cancelan días futuros" };
    }
    const boxer = get().boxers.find((b) => b.id === boxerId);
    const gymState = refundScheduled(
      get().gymState,
      entry,
      boxer?.name ?? "boxeador",
      get().gameDate,
      "cancelado",
    );
    if (
      !commit(set, get, {
        trainingSchedule: withoutScheduled(get().trainingSchedule, boxerId, date),
        gymState,
      })
    ) {
      return { ok: false, reason: "Sin sesión activa" };
    }
    return { ok: true, refunded: entry.paid };
  },

  getBoxer: (id) => get().boxers.find((b) => b.id === id),
  getEvent: (id) => get().events.find((e) => e.id === id),
  roster: () => get().boxers.filter((b) => !b.isRival && !b.isOnboardingDemo),
  rivals: () =>
    get().boxers.filter((b) => b.isRival && !b.isOnboardingDemo),
}));
