/**
 * Default NPC rivals (mirrors Django boxers/default_rivals.py names/styles).
 * Seeded into local manager persistence per uid — no Django API.
 */
import { NOVICE_MOVE_SKILL } from "./boxerCreate";
import { withTrainingDefaults } from "./boxerTraining";
import type { LegacyBoxer, ManagerBoxer } from "./types";

export const DEFAULT_RIVALS: Omit<LegacyBoxer, "createdAt">[] = [
  {
    id: "rival-el-martillo",
    name: "Tomás Ríos",
    nickname: "El Martillo",
    weightClass: "mediano",
    fuerza: 72,
    agilidad: 52,
    vitalidad: 60,
    style: "fajador",
    learnedGuards: ["alta", "philly_shell", "baja"],
    skills: {
      jab: 55,
      cross: 50,
      hook: 48,
      uppercut: 42,
    },
    wins: 8,
    losses: 2,
    draws: 0,
    popularity: 30,
    isRival: true,
  },
  {
    id: "rival-la-cobra",
    name: "Lucía Navarro",
    nickname: "La Cobra",
    weightClass: "ligero",
    fuerza: 52,
    agilidad: 72,
    vitalidad: 60,
    style: "contragolpeador",
    learnedGuards: ["baja", "larga", "cruzada"],
    skills: {
      jab: 50,
      cross: 48,
      hook: 40,
      uppercut: NOVICE_MOVE_SKILL,
    },
    wins: 7,
    losses: 3,
    draws: 1,
    popularity: 22,
    isRival: true,
  },
];

/** Popularity of a seeded rival (used to backfill rivals saved before it). */
export function rivalDefaultPopularity(id: string): number | undefined {
  return DEFAULT_RIVALS.find((r) => r.id === id)?.popularity;
}

export function seedRivals(
  gameDate: string,
  now = new Date().toISOString(),
): ManagerBoxer[] {
  return DEFAULT_RIVALS.map((r) =>
    withTrainingDefaults({ ...r, createdAt: now }, gameDate),
  );
}
