/**
 * Catalog + helpers for novice boxer creation (web-app).
 * Moves/guards chosen here become the only unlocked options in prep.
 */

export const CREATE_MOVES = [
  { id: "jab", label: "Jab" },
  { id: "cross", label: "Cross (recto)" },
  { id: "hook", label: "Hook (gancho)" },
  { id: "uppercut", label: "Uppercut" },
] as const;

export type CreateMoveId = (typeof CREATE_MOVES)[number]["id"];

/** Six create-time guards (subset / extension of sim-core catalog). */
export const CREATE_GUARDS = [
  { id: "alta", label: "Guardia alta" },
  { id: "philly_shell", label: "Philly Shell" },
  { id: "peek_a_boo", label: "Peek-a-Boo" },
  { id: "baja", label: "Guardia baja" },
  { id: "cruzada", label: "Guardia cruzada" },
  { id: "larga", label: "Guardia larga" },
] as const;

export type CreateGuardId = (typeof CREATE_GUARDS)[number]["id"];

export const CREATE_MOVE_COUNT = 2;
export const CREATE_GUARD_COUNT = 2;

/** Novice skill level when a move is unlocked at creation. */
export const NOVICE_MOVE_SKILL = 30;

/** Default internal style (UI picker removed for novices). */
export const DEFAULT_BOXER_STYLE = "estilista";

export const WEIGHT_CLASS_RANGES: Record<
  string,
  { minKg: number; maxKg: number }
> = {
  Mosca: { minKg: 48, maxKg: 51 },
  Gallo: { minKg: 52, maxKg: 55 },
  Pluma: { minKg: 56, maxKg: 59 },
  Ligero: { minKg: 60, maxKg: 63 },
  Welter: { minKg: 67, maxKg: 69 },
  Medio: { minKg: 70, maxKg: 75 },
  Semipesado: { minKg: 76, maxKg: 81 },
  Pesado: { minKg: 91, maxKg: 110 },
};

export function weightClassRangeLabel(weightClass: string): string | null {
  const range = WEIGHT_CLASS_RANGES[weightClass];
  if (!range) return null;
  return `${range.minKg}–${range.maxKg} kg`;
}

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
