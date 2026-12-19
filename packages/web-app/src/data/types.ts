import type { MatchEventType, RoundPlan } from "@boxing-manager/sim-core/types";
import type { BoutInput } from "@boxing-manager/sim-core/bout";
import type { FightEconomyReport } from "@boxing-manager/sim-core/career";
import type { GymFightReport, GymState } from "@boxing-manager/sim-core/gym";
import type { Mailbox } from "@boxing-manager/sim-core/mail";
import type { WeighInResult, WeightLimit } from "@boxing-manager/sim-core/weighIn";
import type { Nutrition } from "@boxing-manager/sim-core/nutrition";
import type { Potential, ScoutingState } from "@boxing-manager/sim-core/scouting";
import type {
  LegacyBoxerSponsorship,
  SponsorshipState,
} from "@boxing-manager/sim-core/sponsors";
import type {
  BoxerInjury,
  StoryState,
} from "@boxing-manager/sim-core/storyEvents";
import type {
  TrainingDay,
  TrainingSession,
} from "@boxing-manager/sim-core/training";
import type { TutorialState } from "@boxing-manager/sim-core/tutorial";
import type { TournamentInstance } from "@boxing-manager/sim-core/events";
import type { SocialState } from "@boxing-manager/sim-core/social";
import type { BoxerFaceSpec } from "./boxerFaces";

/** 3-layer gym logo (silhouette / upload + size/color; layers 2–3 also transform). */
export type ManagerGymLogoLayer = {
  sourceId: string;
  imageUrl: string | null;
  scale: number;
  color: string;
  /** % of preview box; omitted in legacy saves → 0. */
  offsetX?: number;
  /** % of preview box; omitted in legacy saves → 0. */
  offsetY?: number;
  /** Degrees; omitted in legacy saves → 0. */
  rotation?: number;
};

export type ManagerGymLogo = {
  layers: [ManagerGymLogoLayer, ManagerGymLogoLayer, ManagerGymLogoLayer];
};

export type ManagerGym = {
  id: string;
  name: string;
  city: string;
  country: string;
  /** Country catalog id when created via dropdowns. */
  countryId?: string | null;
  /** City catalog id when created via dropdowns. */
  cityId?: string | null;
  /** Region label (official list or free text); null in saves without region. */
  region?: string | null;
  /** Region catalog id when the country has official region data. */
  regionId?: string | null;
  /** Placeholder path, remote URL, or flattened preview; optional. */
  logoUrl: string | null;
  /** Layered logo composer state. */
  logo?: ManagerGymLogo | null;
  createdAt: string;
};

/** Career/training state; backfilled on load for boxers saved before training. */
export type BoxerTrainingFields = {
  /** Current age (18–40 at creation; +1 every 30 career days). */
  age: number;
  careerDays: number;
  learnedStances: string[];
  /** stance_* / guard_* / defense_* levels (sim-core data/training.json). */
  aptitudes: Record<string, number>;
  /** Sessions invested learning something new ("move:hook" → n). */
  learningProgress: Record<string, number>;
  /**
   * Training fatigue 0–100 (sim-core data/fatigue.json) as of `fatigueDate`,
   * today's sessions included. Missing in older saves → fresh.
   */
  fatigue?: number;
  /** Game date `fatigue` is for. */
  fatigueDate?: string;
  /** Game date whose first session is rested (+bonus) after a rest day. */
  restedOn?: string | null;
};

/**
 * Fame per boxer; backfilled on load for boxers saved before it. The money
 * belongs to the manager (`ManagerSnapshot.gymState.cash`) and the sponsor
 * contracts to the gym (`ManagerSnapshot.sponsorship`).
 */
export type BoxerEconomyFields = {
  /** 0–1000; drives prizes, sponsor offers and the fight salary. */
  popularity: number;
  /** Game date of the last fight (or of creation); popularity decays from it. */
  lastFightDate: string;
  /**
   * Game date of the last real fight (tutorial excluded); drives the rest
   * between fights. Absent in older saves → no cooldown.
   */
  lastBoutDate?: string;
};

/**
 * Body of the boxer (sim-core data/body.json). Backfilled on load for boxers
 * saved before it, with values coherent with their weight class and age.
 */
export type BoxerBodyFields = {
  heightCm: number;
  /** Wingspan: favors jab and cross from afar, moderately. */
  reachCm: number;
  /** Usual weight; always inside the weight class. */
  weightKg: number;
  /** Build id (ligera / media / robusta); sets the weight for a given height. */
  complexion: string;
};

/**
 * Daily food plan (sim-core data/nutrition.json). `weightKg` is the weight on
 * `weightDate`: every game day that passes moves it with the plan.
 */
export type BoxerNutritionFields = {
  nutrition: Nutrition;
  /** Game date `weightKg` is for. */
  weightDate: string;
};

/** Named round plan saved on a boxer's profile (max 3; one may be primary). */
export type MovePreset = {
  id: string;
  name: string;
  /** Base / round-1 plan (always present; legacy presets only have this). */
  plan: RoundPlan;
  /**
   * Per-round moves/guards from fight prep (incl. "Igualar al round 1" /
   * "Copiar a todos"). Missing on older saves → treat as `plan` on every round.
   */
  plansByRound?: Record<string, RoundPlan>;
  /** Rounds edited on their own (same meaning as prep `customRounds`). */
  customRounds?: Record<string, boolean>;
};

export type ManagerBoxer = BoxerTrainingFields & BoxerEconomyFields & BoxerBodyFields & BoxerNutritionFields & {
  id: string;
  name: string;
  nickname: string;
  /** Weight class id (sim-core data/body.json), e.g. "ligero". */
  weightClass: string;
  fuerza: number;
  agilidad: number;
  vitalidad: number;
  /**
   * Fighting style catalog id, or "" when undefined yet.
   * New boxers start without a style; existing saves keep theirs.
   */
  style: string;
  /** Guard ids unlocked for prep (novice: exactly 2). */
  learnedGuards: string[];
  /** Move skill map; keys present = unlocked for prep slots. */
  skills: Record<string, number>;
  /**
   * Cached Valor (numeric rating from stats + moves + guards).
   * Recalculated on train/learn; backfilled on load for older saves.
   */
  valor?: number;
  /** Combos skill 0–100 (sim-core pivot-20 curve); backfilled on load. */
  combosSkill?: number;
  /** Learned combo ids (sim-core data/ritmoCombos.json); backfilled on load. */
  learnedCombos?: string[];
  /** Up to 3 named move presets (prep-style plans). */
  movePresets?: MovePreset[];
  /** Id of the primary preset loaded automatically in fight prep. */
  primaryMovePresetId?: string | null;
  wins: number;
  losses: number;
  draws: number;
  /** NPC rivals seeded locally; not editable as roster. */
  isRival: boolean;
  /** Temporary boxers for the first-run demo fight. Not part of the roster. */
  isOnboardingDemo?: boolean;
  /** Difficulty id (sim-core data/rivals.json) of a randomly generated rival. */
  difficulty?: string;
  /** Injury from the mafia special fight (or similar); blocks training until `untilDate`. */
  injury?: BoxerInjury | null;
  /** Scout traits (zurdo, leyenda, …). */
  traits?: string[];
  /** Southpaw / lefty from free search. */
  lefty?: boolean;
  /** Bonus to move-learning sessions (legend). */
  trainMovesBonus?: number;
  /** Growth room of a boxer found in the gym; older saves read it from the age. */
  potential?: Potential;
  /**
   * Legacy whole-face id from the fixed create pool (`cara-01`…`cara-06`).
   * Still read for old saves; new edits prefer `face`.
   */
  faceId?: string | null;
  /** Layered cartoon face (piel, pelo, ojos, …). Circuit rivals always set this. */
  face?: BoxerFaceSpec | null;
  /**
   * Rival's home gym name (circuit NPCs). Player boxers use the manager gym.
   * Result / intro UI can show this next to the rival.
   */
  gymName?: string | null;
  /**
   * Rival gym shield (`ManagerGymLogo` / 3-layer composer spec).
   * Render with the gym logo silhouettes (same model as CreateGym).
   */
  gymLogo?: ManagerGymLogo | null;
  createdAt: string;
};

/** Boxer as stored by older versions: training/economy fields may be missing. */
export type LegacyBoxer = Omit<
  ManagerBoxer,
  keyof BoxerTrainingFields | keyof BoxerEconomyFields | keyof BoxerBodyFields | keyof BoxerNutritionFields
> &
  Partial<BoxerTrainingFields> &
  Partial<BoxerEconomyFields> &
  Partial<BoxerBodyFields> &
  Partial<BoxerNutritionFields> & {
    /** Per-boxer balance of phase 2; moved to the manager's cash on load. */
    money?: number;
    /** Per-boxer contracts of phase 2; moved to the gym's sponsorship on load. */
    sponsorship?: LegacyBoxerSponsorship["sponsorship"];
  };

/** `withdrawn`: failed a strict weigh-in; he does not fight and loses his entry. */
export type EventStatus = "scheduled" | "prep" | "fight" | "done" | "withdrawn";

export type FightResultMethod = "ko" | "tko" | "decision";

/** Plan confirmed in prep; saved on the event so a reload replays the same fight. */
export type EventPreparation = {
  playerStyle: string;
  /** 1-based round → RoundPlan. */
  plansByRound: Record<string, RoundPlan>;
  /**
   * Preferred combo id from prep (also mirrored on each RoundPlan.combo).
   * DecisionEngine prefers this when the combo is still available in-fight.
   */
  comboSlot?: string | null;
};

/** Thrown / landed punches of one boxer over the whole fight. */
export type PunchTally = { thrown: number; landed: number };

/** Player vs rival figures of a finished fight. */
export type FightTally<T> = { player: T; rival: T };

/**
 * Everything needed to watch a finished fight again: the exact bout input
 * (seed, plan per round, stats and style of both boxers that day) and the
 * engine version that simulated it.
 */
export type FightReplay = {
  /** sim-core `ENGINE_VERSION` of the fight; read it with `engineVersionOf`. */
  engineVersion: number;
  input: BoutInput;
  names: { a: string; b: string };
};

export type StoredWeighIn = WeighInResult & {
  /** Game date of the weigh-in. */
  date: string;
};

/** What a gym boxer did (or did not do) on a calendar day. */
export type DayLogBoxerStatus = "trained" | "idle" | "injured";

export type DayLogDelta = {
  id: string;
  from: number;
  to: number;
};

/** One boxer line inside a day report. */
export type DayLogBoxerEntry = {
  boxerId: string;
  boxerName: string;
  /** Defaults to "trained" when missing in older saves. */
  status?: DayLogBoxerStatus;
  /** Session labels (empty when idle / injured / descanso-only). */
  sessions: string[];
  /** Raw session type ids for nutrition burn (not shown in UI). */
  sessionTypes?: string[];
  skillDeltas?: DayLogDelta[];
  statDeltas?: DayLogDelta[];
  aptitudeDeltas?: DayLogDelta[];
  /** Injury severity while status is injured. */
  injurySeverity?: string;
  /** Days of injury left at the start of this day. */
  injuryDaysLeftBefore?: number;
  /** Days of injury left after this day ends. */
  injuryDaysLeftAfter?: number;
};

/** One calendar day report for the home strip. */
export type DayLogEntry = {
  date: string;
  /** Per-boxer lines (trained / idle / injured). */
  training: DayLogBoxerEntry[];
};

/** Training of one boxer for one future game date (max 2 sessions). */
export type ScheduledTraining = {
  boxerId: string;
  /** Game date (YYYY-MM-DD) the sessions resolve on. */
  gameDate: string;
  sessions: TrainingSession[];
  /** Cash charged when it was scheduled; refunded if it is cancelled or skipped. */
  paid: number;
};

/** Legacy multi-day plan (saves before the per-day calendar); read-only. */
export type PendingTrainingPlan = {
  boxerId: string;
  /** Remaining agenda days; index 0 applies on `nextDate`. */
  days: TrainingDay[];
  nextDate: string;
};

export type ManagerEvent = {
  id: string;
  date: string;
  /** Local fight clock `HH:MM` (defaults to 21:00 when missing). */
  time?: string;
  eventType: MatchEventType;
  rounds: number;
  boxerId: string;
  rivalId: string;
  /** Special event id from sim-core data/economy.json (fixed prize). */
  specialEventId?: string;
  /** Inscription tournament instance this card belongs to. */
  tournamentId?: string;
  /** Match id inside the tournament bracket / league. */
  tournamentMatchId?: string;
  status: EventStatus;
  /** Weight class limit of the event; none means open weight. */
  weightLimit?: WeightLimit;
  /** Weigh-in made before the fight (only when the event has a limit). */
  weighIn?: StoredWeighIn;
  preparation?: EventPreparation;
  /**
   * Tutorial-only: forced rival round plans (táctica/guardia) so matchup tips
   * actually apply in the sim even before/without rival prep UI.
   */
  tutorialRivalPlans?: Record<string, RoundPlan>;
  result?: {
    outcome: "win" | "loss" | "draw";
    /** Defaults to a decision when missing; economy pays a TKO as a KO. */
    method?: FightResultMethod;
    /** Round the fight ended in. */
    round?: number;
    punches?: FightTally<PunchTally>;
    /** Knockdowns each boxer scored. */
    knockdowns?: FightTally<number>;
    /** Judges' total (10-point must) of the rounds completed. */
    score?: FightTally<number>;
    /** Clean damage by move id (player dealt / rival dealt). */
    damageByMove?: FightTally<Record<string, number>>;
    summary: string;
    finishedAt: string;
    /** Prize, sponsors and popularity of the fight (set by finishEvent). */
    economy?: FightEconomyReport;
    /** Manager's cash, boxer salary and gym popularity of the fight. */
    gym?: GymFightReport;
    /** Rival's name that day; generated rivals can be dropped later. */
    rivalName?: string;
    /** Missing in fights saved before the history: they cannot be replayed. */
    replay?: FightReplay;
  };
  createdAt: string;
};

export type ManagerSnapshot = {
  version: 1;
  uid: string;
  gym: ManagerGym | null;
  boxers: ManagerBoxer[];
  events: ManagerEvent[];
  /** In-game calendar date (YYYY-MM-DD); defaults to today when missing. */
  gameDate?: string;
  /** In-game clock `HH:MM`; defaults to day start when missing. */
  gameTime?: string;
  /** Past-day training reports for the home calendar strip. */
  dayLog?: DayLogEntry[];
  /** Legacy multi-day plans; migrated to `trainingSchedule` on load. */
  pendingTraining?: PendingTrainingPlan[];
  /** Training scheduled per boxer and game date. */
  trainingSchedule?: ScheduledTraining[];
  /**
   * Manager's cash, gym level, slots, popularity and weekly finances. `gym`
   * holds the gym's identity (name, city). Missing in saves made before it:
   * built from the boxers' old balances on load.
   */
  gymState?: GymState;
  /**
   * Sponsor contracts and history of the manager's gyms (each item has its
   * gymId). Missing in saves made while contracts belonged to the boxers.
   */
  sponsorship?: SponsorshipState;
  /** Mail: sponsor offers, weekly reports and warnings. */
  mailbox?: Mailbox;
  /** Scouts away; missing in saves made before the scout. */
  scouting?: ScoutingState;
  /**
   * Mafia loan, popularity story offers and temporary buffs. Missing in saves
   * made before story events.
   */
  story?: StoryState;
  /**
   * Skippable post-onboarding tutorial tournament. Missing in older saves:
   * treated as inactive.
   */
  tutorial?: TutorialState;
  /**
   * Inscription tournaments (EventConfig instances). Missing in older saves:
   * treated as [].
   */
  tournaments?: TournamentInstance[];
  /**
   * Player real-world IANA timezone for daily training mails. Captured from
   * the browser and/or country+city at gym create. Missing in older saves.
   */
  playerTimezone?: string;
  /**
   * Real calendar date (YYYY-MM-DD in playerTimezone) of the last daily
   * training mail. Missing until the first digest is sent.
   */
  lastDailyTrainMailOn?: string | null;
  /**
   * Training lines waiting for the next local midnight before mailing.
   * Missing when nothing is pending.
   */
  pendingTrainMail?: {
    queuedLocalDate: string;
    gameDate?: string;
    boxers: import("@boxing-manager/sim-core/mail").TrainBoxerReport[];
  } | null;
  /**
   * Social likes and NPC counters. Missing in older saves → empty social.
   */
  social?: SocialState;
  /**
   * Last cloud velada enrollment. Missing in older saves.
   */
  cloudDailyEnrollment?: {
    dayKey: string;
    bandKey: string;
    boxerId: string;
    gymId: string;
  } | null;
  /**
   * First-run steps after naming the gym. Missing on older saves: a career
   * with a boxer is treated as finished; a gym with no boxer starts the demo.
   */
  onboarding?: {
    demoFightDone: boolean;
    logoDone: boolean;
  };
  updatedAt: string;
};

export type { TutorialState };
