import type { MatchEventType } from "@boxing-manager/sim-core/types";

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

export type ManagerBoxer = BoxerTrainingFields & {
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

/** Boxer as stored by older versions: training fields may be missing. */
export type LegacyBoxer = Omit<ManagerBoxer, keyof BoxerTrainingFields> &
  Partial<BoxerTrainingFields>;

export type EventStatus = "scheduled" | "prep" | "fight" | "done";

export type ManagerEvent = {
  id: string;
  date: string;
  eventType: MatchEventType;
  rounds: number;
  boxerId: string;
  rivalId: string;
  status: EventStatus;
  result?: {
    outcome: "win" | "loss" | "draw";
    summary: string;
    finishedAt: string;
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
