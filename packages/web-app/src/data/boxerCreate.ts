/**
 * Catalog + helpers for novice boxer creation (web-app).
 * Create grants fixed starter skills (no pickers); fight-1 prep visibility
 * still reads tutorial.chosenMoves / basicMoves.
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
 * Defensive catalog ids historically offered at create (labels → real ids).
 * Create no longer picks among these; starter defense is always `esquiva`.
 * Kept for scout/copy helpers and older tests.
 * - Evasión → `juegoPies`
 * - Juego de pies → `footwork_out`
 * - Esquivar → `esquiva` (create default)
 * - Clinch → `clinch`
 */
export const CREATE_DEFENSES = [
  { id: "juegoPies", label: "Evasión" },
  { id: "footwork_out", label: "Juego de pies" },
  { id: "esquiva", label: "Esquivar" },
  { id: "clinch", label: "Clinch" },
] as const;

export type CreateDefenseId = (typeof CREATE_DEFENSES)[number]["id"];

/** Defensive root granted at create (skill tree: esquiva / evadir). */
export const CREATE_DEFAULT_DEFENSE: CreateDefenseId = "esquiva";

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

/** @deprecated Pickers removed; create always grants all 4 basics. */
export const CREATE_MOVE_COUNT = 4;
/** @deprecated Pickers removed; create always grants esquiva. */
export const CREATE_DEFENSE_COUNT = 1;
/** Guards are no longer picked at create; tutorial unlocks the curated 4. */
export const CREATE_GUARD_COUNT = 0;

/** Primary attrs start here; pool is spent on top (max one attr = base+pool). */
export const PRIMARY_BASE = 35;
export const PRIMARY_POOL = 30;
/** Absolute ceiling for one primary at create (base + full pool). */
export const PRIMARY_MAX = PRIMARY_BASE + PRIMARY_POOL;

/** Tutorial first boxer: low base, bigger pool to spend. */
export const TUTORIAL_PRIMARY_BASE = 15;
export const TUTORIAL_PRIMARY_POOL = 60;
/** Same per-stat ceiling as any other created boxer. */
export const TUTORIAL_PRIMARY_MAX = PRIMARY_MAX;

export type CreateStatRules = { base: number; pool: number; max: number };

export const DEFAULT_CREATE_STAT_RULES: CreateStatRules = {
  base: PRIMARY_BASE,
  pool: PRIMARY_POOL,
  max: PRIMARY_MAX,
};

export const TUTORIAL_CREATE_STAT_RULES: CreateStatRules = {
  base: TUTORIAL_PRIMARY_BASE,
  pool: TUTORIAL_PRIMARY_POOL,
  max: TUTORIAL_PRIMARY_MAX,
};

export function createStatRules(isTutorialFirst: boolean): CreateStatRules {
  return isTutorialFirst ? TUTORIAL_CREATE_STAT_RULES : DEFAULT_CREATE_STAT_RULES;
}

export type CreatePrimaryStats = {
  fuerza: number;
  agilidad: number;
  vitalidad: number;
};

export function createPointsRemaining(
  stats: CreatePrimaryStats,
  rules: CreateStatRules,
): number {
  const spent =
    stats.fuerza + stats.agilidad + stats.vitalidad - rules.base * 3;
  return rules.pool - spent;
}

/** Clamp one primary to [base, max] and to what the pool still allows. */
export function clampCreateStat(
  next: number,
  others: [number, number],
  rules: CreateStatRules,
): number {
  const otherSpent = others[0] + others[1] - rules.base * 2;
  const poolCap = rules.base + Math.max(0, rules.pool - otherSpent);
  return Math.max(
    rules.base,
    Math.min(Math.round(next), poolCap, rules.max),
  );
}

/** Spanish error for an invalid create spread, or null when valid. */
export function validateCreateStats(
  stats: CreatePrimaryStats,
  rules: CreateStatRules,
): string | null {
  for (const v of [stats.fuerza, stats.agilidad, stats.vitalidad]) {
    if (!Number.isFinite(v) || v < rules.base) {
      return `Cada estadística parte en ${rules.base}.`;
    }
    if (v > rules.max) {
      return `Ninguna estadística puede pasar de ${rules.max}.`;
    }
  }
  if (createPointsRemaining(stats, rules) < 0) {
    return `Te pasaste del pool de ${rules.pool} puntos.`;
  }
  return null;
}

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

/**
 * Legacy fallback when an old save omits the `style` field entirely.
 * New boxers start without a style (`NO_BOXER_STYLE`); assignment comes later.
 */
export const DEFAULT_BOXER_STYLE = "estilista";

/** Explicit empty style: no action/secondary mods until the boxer learns one. */
export const NO_BOXER_STYLE = "";

const STYLE_DISPLAY: Record<string, string> = {
  estilista: "Estilista",
  fajador: "Fajador",
  contragolpeador: "Contragolpeador",
  presionador: "Presionador",
  movil: "Móvil",
};

/** True when the boxer has a concrete fighting style id. */
export function hasBoxingStyle(style: string | undefined | null): boolean {
  return Boolean((style ?? "").trim());
}

/**
 * Resolve style from storage: keep "" (no style); only invent a default when
 * the field is missing (pre-optional-style saves).
 */
export function resolveStoredStyle(style: string | undefined | null): string {
  return typeof style === "string" ? style : DEFAULT_BOXER_STYLE;
}

/** Styles the fighter can activate in prep; empty when none defined yet. */
export function availableStylesFor(style: string | undefined | null): string[] {
  const s = (style ?? "").trim();
  return s ? [s] : [];
}

/** UI label; empty / unknown blank → "Sin estilo definido". */
export function styleDisplayLabel(style: string | undefined | null): string {
  const s = (style ?? "").trim();
  if (!s) return "Sin estilo definido";
  return STYLE_DISPLAY[s] ?? s;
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

/**
 * Fixed starter skills at create: 4 offensive basics + esquiva (evadir) at 20.
 * Other catalog skills stay absent (= 0 / locked until trained).
 */
export function defaultCreateSkills(
  level = NOVICE_MOVE_SKILL,
): Record<string, number> {
  return skillsFromMoves(
    [...CREATE_MOVES.map((m) => m.id), CREATE_DEFAULT_DEFENSE],
    level,
  );
}

/**
 * First tutorial boxer: 4 offensive basics only.
 * Esquivar unlocks on the first tutorial training, then fight 2 can use it.
 */
export function tutorialCreateSkills(
  level = NOVICE_MOVE_SKILL,
): Record<string, number> {
  return skillsFromMoves(
    CREATE_MOVES.map((m) => m.id),
    level,
  );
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
