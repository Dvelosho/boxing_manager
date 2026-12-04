/**
 * Catalog + helpers for novice boxer creation (web-app).
 * Moves chosen here become the only unlocked options in fight-1 prep.
 * Tutorial UX exposes 4 guards + 2 stances from sim-core tutorial config.
 */

import {
  TUTORIAL_GUARDS,
  tutorialConfig,
} from "@boxing-manager/sim-core/tutorial";

export const CREATE_MOVES = [
  { id: "jab", label: "Jab" },
  { id: "cross", label: "Cross (recto)" },
  { id: "hook", label: "Hook (gancho)" },
  { id: "uppercut", label: "Uppercut" },
] as const;

export type CreateMoveId = (typeof CREATE_MOVES)[number]["id"];

/**
 * Defensive picks at create — 4 UI labels → real catalog ids (no invented ids).
 * - Evasión → `juegoPies` (defensive; description “Evasión con juego de pies”;
 *   no bare `evasion` action exists)
 * - Juego de pies → `footwork_out` (basic movement; narrator “juego de pies afuera”)
 * - Esquivar → `esquiva`
 * - Clinch → `clinch`
 */
export const CREATE_DEFENSES = [
  { id: "juegoPies", label: "Evasión" },
  { id: "footwork_out", label: "Juego de pies" },
  { id: "esquiva", label: "Esquivar" },
  { id: "clinch", label: "Clinch" },
] as const;

export type CreateDefenseId = (typeof CREATE_DEFENSES)[number]["id"];

/** Create-time / tutorial UI guards (4). */
export const CREATE_GUARDS = [
  { id: "alta", label: "Guardia alta" },
  { id: "philly_shell", label: "Philly Shell" },
  { id: "peek_a_boo", label: "Peek-a-Boo" },
  { id: "cruzada", label: "Guardia cruzada" },
] as const;

export type CreateGuardId = (typeof CREATE_GUARDS)[number]["id"];

/**
 * Stances known at create / early prep.
 * Southpaw stays in the catalog for prep when unlocked (talento zurdo),
 * but create UI only offers ortodoxa until that talent exists (JUE-124).
 */
export const CREATE_STANCES = [
  { id: "orthodox", label: "Ortodoxa", lockedAtCreate: false },
  {
    id: "southpaw",
    label: "Zurda",
    lockedAtCreate: true,
    unlockHint: "Se desbloquea con el talento Zurdo",
  },
] as const;

export type CreateStanceId = (typeof CREATE_STANCES)[number]["id"];

export const CREATE_MOVE_COUNT = 2;
/** Exactly one defensive move at create. */
export const CREATE_DEFENSE_COUNT = 1;
/** Guards are no longer picked at create; tutorial unlocks the curated 4. */
export const CREATE_GUARD_COUNT = 0;

/** Primary attrs start here; pool is spent on top (max one attr = base+pool). */
export const PRIMARY_BASE = 35;
export const PRIMARY_POOL = 30;
/** Absolute ceiling for one primary at create (base + full pool). */
export const PRIMARY_MAX = PRIMARY_BASE + PRIMARY_POOL;

/**
 * Stub for talento “zurdo” (scout / traits backlog JUE-124).
 * Create never unlocks southpaw until this returns true.
 */
export function canSelectSouthpaw(opts?: {
  hasZurdoTalent?: boolean;
}): boolean {
  return Boolean(opts?.hasZurdoTalent);
}

/** Stances selectable on the create form (ortodoxa only until zurdo talent). */
export function createSelectableStances(opts?: {
  hasZurdoTalent?: boolean;
}): CreateStanceId[] {
  return CREATE_STANCES.filter((s) => {
    if (!s.lockedAtCreate) return true;
    if (s.id === "southpaw") return canSelectSouthpaw(opts);
    return false;
  }).map((s) => s.id);
}

/** Novice skill level when a move is unlocked at creation. */
export const NOVICE_MOVE_SKILL = 20;

/** Fixed age for non-tutorial manual creation. */
export const MANUAL_CREATE_AGE = 18;

/** Tutorial first boxer: fixed novice body. */
export const TUTORIAL_FIRST_BOXER = {
  age: tutorialConfig.firstBoxer.age,
  heightCm: tutorialConfig.firstBoxer.heightCm,
  weightClass: tutorialConfig.firstBoxer.weightClass,
} as const;

/** Default learned guards for tutorial / create boxers. */
export const TUTORIAL_LEARNED_GUARDS = [...TUTORIAL_GUARDS];

/**
 * Default learned stances at create: ortodoxa only.
 * Southpaw (from TUTORIAL_STANCES) is gated behind talento zurdo — not granted here.
 */
export const CREATE_DEFAULT_STANCES: CreateStanceId[] = ["orthodox"];
/** @deprecated Prefer CREATE_DEFAULT_STANCES; kept as alias for create/tutorial. */
export const TUTORIAL_LEARNED_STANCES = [...CREATE_DEFAULT_STANCES];

/** Default internal style (UI picker removed for novices). */
export const DEFAULT_BOXER_STYLE = "estilista";

/** Masculine first+last name pool for Random. */
export const RANDOM_MALE_NAMES = [
  "Tomás Ríos",
  "Mateo Vargas",
  "Diego Morales",
  "Andrés Peña",
  "Héctor Blanco",
  "Ramiro Castillo",
  "Nicolás Herrera",
  "Esteban Vidal",
  "Óscar Delgado",
  "Bruno Salazar",
  "Julián Cordero",
  "Felipe Araya",
  "Ignacio Paredes",
  "Sebastián Muñoz",
  "Martín Quinteros",
] as const;

/** Independent nickname pool for Random. */
export const RANDOM_NICKNAMES = [
  "El Martillo",
  "El Relámpago",
  "Puño de Hierro",
  "El Toro",
  "El Canelo",
  "El Gallo",
  "El Espectro",
  "El Cascabel",
  "El Muro",
  "El Tornado",
  "El Rayo",
  "La Mole",
  "El Fantasma",
  "El Capo",
  "El Titán",
] as const;

export function pickRandom<T>(list: readonly T[], exclude?: T): T {
  if (list.length === 0) {
    throw new Error("pickRandom: empty list");
  }
  if (list.length === 1) return list[0]!;
  let pick = list[Math.floor(Math.random() * list.length)]!;
  if (exclude !== undefined) {
    let guard = 0;
    while (pick === exclude && guard < 8) {
      pick = list[Math.floor(Math.random() * list.length)]!;
      guard += 1;
    }
  }
  return pick;
}

export const STAT_INFO: Record<string, string> = {
  Fuerza: "Potencia de golpe y daño. Influye en nocauts y clinch.",
  Agilidad: "Velocidad, esquiva y precisión. Ayuda a entrar y salir.",
  Vitalidad: "Resistencia y recuperación. Aguante de rounds largos.",
};

export function skillsFromMoves(
  moves: readonly string[],
  level = NOVICE_MOVE_SKILL,
): Record<string, number> {
  const skills: Record<string, number> = {};
  for (const id of moves) {
    skills[id] = level;
  }
  return skills;
}

export function togglePick<T extends string>(
  current: readonly T[],
  id: T,
  max: number,
): T[] {
  if (current.includes(id)) {
    return current.filter((x) => x !== id);
  }
  if (current.length >= max) return [...current];
  return [...current, id];
}
