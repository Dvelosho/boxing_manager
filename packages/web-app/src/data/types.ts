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

export type ManagerBoxer = {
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
