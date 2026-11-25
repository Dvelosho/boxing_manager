/**
 * Default NPC rivals (mirrors Django boxers/default_rivals.py names/styles).
 * Seeded into local manager persistence per uid — no Django API.
 */
import type { ManagerBoxer } from "./types";

export const DEFAULT_RIVALS: Omit<ManagerBoxer, "createdAt">[] = [
  {
    id: "rival-el-martillo",
    name: "Tomás Ríos",
    nickname: "El Martillo",
    weightClass: "Medio",
    fuerza: 72,
    agilidad: 52,
    vitalidad: 60,
    style: "fajador",
    wins: 8,
    losses: 2,
    draws: 0,
    isRival: true,
  },
  {
    id: "rival-la-cobra",
    name: "Lucía Navarro",
    nickname: "La Cobra",
    weightClass: "Ligero",
    fuerza: 52,
    agilidad: 72,
    vitalidad: 60,
    style: "contragolpeador",
    wins: 7,
    losses: 3,
    draws: 1,
    isRival: true,
  },
];

export function seedRivals(now = new Date().toISOString()): ManagerBoxer[] {
  return DEFAULT_RIVALS.map((r) => ({ ...r, createdAt: now }));
}
