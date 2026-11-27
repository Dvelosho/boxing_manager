import type { MatchEventType, RoundPlan } from "@boxing-manager/sim-core/types";
import type { FightEconomyReport } from "@boxing-manager/sim-core/career";
import type { GymFightReport, GymState } from "@boxing-manager/sim-core/gym";
import type { Mailbox } from "@boxing-manager/sim-core/mail";
import type {
  LegacyBoxerSponsorship,
  SponsorshipState,
} from "@boxing-manager/sim-core/sponsors";

export type ManagerGym = {
  id: string;
  name: string;
  city: string;
  country: string;
  /** Placeholder path or remote URL; optional. */
  logoUrl: string | null;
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
};

/**
 * Fame per boxer; backfilled on load for boxers saved before it. The money
 * belongs to the manager (`ManagerSnapshot.gymState.cash`) and the sponsor
 * contracts to the gym (`ManagerSnapshot.sponsorship`).
 */
export type BoxerEconomyFields = {
  /** 0–100; drives prizes, sponsor offers and the fight salary. */
  popularity: number;
  /** Game date of the last fight (or of creation); popularity decays from it. */
  lastFightDate: string;
};

export type ManagerBoxer = BoxerTrainingFields & BoxerEconomyFields & {
  id: string;
  name: string;
  nickname: string;
  weightClass: string;
  fuerza: number;
  agilidad: number;
  vitalidad: number;
  /** Internal combat style; create UI no longer picks this for novices. */
  style: string;
  /** Guard ids unlocked for prep (novice: exactly 2). */
  learnedGuards: string[];
  /** Move skill map; keys present = unlocked for prep slots. */
  skills: Record<string, number>;
  /** Combos skill 0–100 (sim-core pivot-20 curve); backfilled on load. */
  combosSkill?: number;
  /** Learned combo ids (sim-core data/ritmoCombos.json); backfilled on load. */
  learnedCombos?: string[];
  wins: number;
  losses: number;
  draws: number;
  /** NPC rivals seeded locally; not editable as roster. */
  isRival: boolean;
  createdAt: string;
};

/** Boxer as stored by older versions: training/economy fields may be missing. */
export type LegacyBoxer = Omit<
  ManagerBoxer,
  keyof BoxerTrainingFields | keyof BoxerEconomyFields
> &
  Partial<BoxerTrainingFields> &
  Partial<BoxerEconomyFields> & {
    /** Per-boxer balance of phase 2; moved to the manager's cash on load. */
    money?: number;
    /** Per-boxer contracts of phase 2; moved to the gym's sponsorship on load. */
    sponsorship?: LegacyBoxerSponsorship["sponsorship"];
  };

export type EventStatus = "scheduled" | "prep" | "fight" | "done";

export type FightResultMethod = "ko" | "tko" | "decision";

/** Plan confirmed in prep; saved on the event so a reload replays the same fight. */
export type EventPreparation = {
  playerStyle: string;
  /** 1-based round → RoundPlan. */
  plansByRound: Record<string, RoundPlan>;
};

/** Thrown / landed punches of one boxer over the whole fight. */
export type PunchTally = { thrown: number; landed: number };

/** Player vs rival figures of a finished fight. */
export type FightTally<T> = { player: T; rival: T };

export type ManagerEvent = {
  id: string;
  date: string;
  eventType: MatchEventType;
  rounds: number;
  boxerId: string;
  rivalId: string;
  /** Special event id from sim-core data/economy.json (fixed prize). */
  specialEventId?: string;
  status: EventStatus;
  preparation?: EventPreparation;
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
    summary: string;
    finishedAt: string;
    /** Prize, sponsors and popularity of the fight (set by finishEvent). */
    economy?: FightEconomyReport;
    /** Manager's cash, boxer salary and gym popularity of the fight. */
    gym?: GymFightReport;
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
  updatedAt: string;
};

export const WEIGHT_CLASSES = [
  "Mosca",
  "Gallo",
  "Pluma",
  "Ligero",
  "Welter",
  "Medio",
  "Semipesado",
  "Pesado",
] as const;

export const BOXER_STYLES = ["estilista", "fajador", "contragolpeador"] as const;
