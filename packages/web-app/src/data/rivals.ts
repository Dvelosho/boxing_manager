/**
 * Circuit NPC rivals seeded into local manager persistence per uid.
 *
 * Five basic-level (facil / tutorial-coherent) rivals with fixed identity:
 * name, face (`face`: BoxerFaceSpec), style/stats, and own gym
 * (`gymName` + `gymLogo`: ManagerGymLogo). Other UI (result screen, etc.)
 * can render face via BoxerFacePortrait and the gym shield via gymLogo.
 */
import { createRng } from "@boxing-manager/sim-core";
import { rivalSeed } from "@boxing-manager/sim-core/rivals";
import { NOVICE_MOVE_SKILL } from "./boxerCreate";
import { faceFromTemplate, type BoxerFaceSpec } from "./boxerFaces";
import { withTrainingDefaults } from "./boxerTraining";
import { LOGO_PALETTES, type GymLogoSpec } from "./gymLogo";
import type { LegacyBoxer, ManagerBoxer, ManagerGymLogo } from "./types";

/** Stable ids of the circuit set (keep forever for save remaps). */
export const CIRCUIT_RIVAL_IDS = [
  "rival-relampago",
  "rival-roca",
  "rival-esquina",
  "rival-halcon",
  "rival-muro",
] as const;

export type CircuitRivalId = (typeof CIRCUIT_RIVAL_IDS)[number];

/** Old default rivals removed from data; remapped on load. */
export const LEGACY_DEFAULT_RIVAL_IDS = [
  "rival-el-martillo",
  "rival-la-cobra",
] as const;

type CircuitRivalDef = Omit<LegacyBoxer, "createdAt"> & {
  face: BoxerFaceSpec;
  gymName: string;
  gymLogo: ManagerGymLogo;
  isRival: true;
};

function paletteColors(id: string): [string, string, string] {
  const p = LOGO_PALETTES.find((x) => x.id === id);
  return p?.colors ?? LOGO_PALETTES[0]!.colors;
}

/** Distinct shield using the existing gym logo layer model. */
function circuitGymLogo(
  paletteId: string,
  shapeId: string,
  emblemId: string,
  accentId = "gloves",
): ManagerGymLogo {
  const [c1, c2, c3] = paletteColors(paletteId);
  const spec: GymLogoSpec = {
    layers: [
      {
        sourceId: shapeId,
        imageUrl: null,
        scale: 1,
        color: c1,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
      },
      {
        sourceId: emblemId,
        imageUrl: null,
        scale: 0.85,
        color: c2,
        offsetX: 0,
        offsetY: 0,
        rotation: 0,
      },
      {
        sourceId: accentId,
        imageUrl: null,
        scale: 0.7,
        color: c3,
        offsetX: 0,
        offsetY: 18,
        rotation: 0,
      },
    ],
  };
  return spec;
}

/**
 * Basic / tutorial-coherent sheet: primaries ≈ facil total (~130),
 * move skills near novice, short record, low fame.
 */
export const DEFAULT_RIVALS: CircuitRivalDef[] = [
  {
    id: "rival-relampago",
    name: "Mateo Vargas",
    nickname: "Relámpago",
    weightClass: "welter",
    fuerza: 40,
    agilidad: 48,
    vitalidad: 40,
    style: "estilista",
    learnedGuards: ["alta", "larga"],
    skills: {
      jab: 32,
      cross: 30,
      hook: NOVICE_MOVE_SKILL,
    },
    wins: 2,
    losses: 2,
    draws: 0,
    popularity: 6,
    isRival: true,
    age: 21,
    face: faceFromTemplate("t-flequillo"),
    gymName: "Gimnasio Rayo Norte",
    gymLogo: circuitGymLogo("azul-nocturno", "shield", "lightning"),
  },
  {
    id: "rival-roca",
    name: "Camila Soto",
    nickname: "La Roca",
    weightClass: "welter",
    fuerza: 48,
    agilidad: 38,
    vitalidad: 44,
    style: "fajador",
    learnedGuards: ["philly_shell", "baja"],
    skills: {
      jab: 28,
      cross: 30,
      hook: 34,
    },
    wins: 3,
    losses: 1,
    draws: 0,
    popularity: 8,
    isRival: true,
    age: 22,
    face: faceFromTemplate("t-callejero"),
    gymName: "Club Puño Firme",
    gymLogo: circuitGymLogo("rojo-ring", "rounded-shield", "fist"),
  },
  {
    id: "rival-esquina",
    name: "Diego Herrera",
    nickname: "Esquina",
    weightClass: "welter",
    fuerza: 38,
    agilidad: 46,
    vitalidad: 42,
    style: "contragolpeador",
    learnedGuards: ["baja", "cruzada"],
    skills: {
      jab: 34,
      cross: 28,
      uppercut: NOVICE_MOVE_SKILL,
    },
    wins: 1,
    losses: 3,
    draws: 1,
    popularity: 4,
    isRival: true,
    age: 20,
    face: faceFromTemplate("t-contragolpe"),
    gymName: "Academia Esquina Libre",
    gymLogo: circuitGymLogo("verde-ring", "hex", "chevron"),
  },
  {
    id: "rival-halcon",
    name: "Andrés Peña",
    nickname: "Halcón",
    weightClass: "welter",
    fuerza: 42,
    agilidad: 44,
    vitalidad: 40,
    style: "estilista",
    learnedGuards: ["alta", "peek_a_boo"],
    skills: {
      jab: 30,
      cross: 32,
      hook: NOVICE_MOVE_SKILL,
    },
    wins: 2,
    losses: 2,
    draws: 0,
    popularity: 5,
    isRival: true,
    age: 23,
    face: faceFromTemplate("t-promesa"),
    gymName: "Gimnasio Halcón",
    gymLogo: circuitGymLogo("oro", "crest", "wings"),
  },
  {
    id: "rival-muro",
    name: "Bruno Castillo",
    nickname: "El Muro",
    weightClass: "welter",
    fuerza: 46,
    agilidad: 36,
    vitalidad: 48,
    style: "fajador",
    learnedGuards: ["alta", "philly_shell"],
    skills: {
      jab: 28,
      cross: 34,
      hook: 30,
    },
    wins: 4,
    losses: 2,
    draws: 0,
    popularity: 7,
    isRival: true,
    age: 24,
    face: faceFromTemplate("t-fajador"),
    gymName: "Club El Muro",
    gymLogo: circuitGymLogo("negro-oro", "circle", "cross-bars", "belt"),
  },
];

/** Popularity of a seeded rival (used to backfill rivals saved before it). */
export function rivalDefaultPopularity(id: string): number | undefined {
  return DEFAULT_RIVALS.find((r) => r.id === id)?.popularity;
}

export function circuitRivalDef(id: string): CircuitRivalDef | undefined {
  return DEFAULT_RIVALS.find((r) => r.id === id);
}

export function seedRivals(
  gameDate: string,
  now = new Date().toISOString(),
): ManagerBoxer[] {
  return DEFAULT_RIVALS.map((r) =>
    withTrainingDefaults({ ...r, createdAt: now }, gameDate),
  );
}

function isCircuitRivalId(id: string): boolean {
  return (CIRCUIT_RIVAL_IDS as readonly string[]).includes(id);
}

function isLegacyDefaultRivalId(id: string): boolean {
  return (LEGACY_DEFAULT_RIVAL_IDS as readonly string[]).includes(id);
}

/** Tutorial NPCs created by older builds (`rival-tutorial-1-…`). */
function isLegacyTutorialRivalId(id: string): boolean {
  return id.startsWith("rival-tutorial-");
}

/**
 * Remap an old rival id to the circuit set. Unknown / generated ids pass through.
 */
export function mapLegacyRivalId(oldId: string): string {
  if (isCircuitRivalId(oldId)) return oldId;
  const legacyIdx = (LEGACY_DEFAULT_RIVAL_IDS as readonly string[]).indexOf(
    oldId,
  );
  if (legacyIdx >= 0) {
    return DEFAULT_RIVALS[legacyIdx % DEFAULT_RIVALS.length]!.id;
  }
  if (isLegacyTutorialRivalId(oldId)) {
    const rng = createRng(rivalSeed(`legacy-rival:${oldId}`, 0));
    const i = Math.min(
      DEFAULT_RIVALS.length - 1,
      Math.floor(rng.next() * DEFAULT_RIVALS.length),
    );
    return DEFAULT_RIVALS[i]!.id;
  }
  return oldId;
}

/**
 * Deterministic pick from the circuit set (tutorial / events / ranking).
 * Same key+salt → same rival; `excludeIds` skips already used ones in-scope.
 */
export function pickCircuitRivalId(input: {
  key: string;
  salt: number;
  excludeIds?: readonly string[];
}): string {
  const exclude = new Set(input.excludeIds ?? []);
  const pool = DEFAULT_RIVALS.map((r) => r.id).filter((id) => !exclude.has(id));
  const list = pool.length > 0 ? pool : DEFAULT_RIVALS.map((r) => r.id);
  const rng = createRng(rivalSeed(`${input.key}:circuit`, input.salt));
  const i = Math.min(list.length - 1, Math.floor(rng.next() * list.length));
  return list[i]!;
}

/** True when this boxer row should be dropped after remapping to the circuit set. */
export function shouldDropLegacyRivalBoxer(b: Pick<ManagerBoxer, "id" | "isRival" | "difficulty">): boolean {
  if (!b.isRival) return false;
  if (isCircuitRivalId(b.id)) return false;
  // Keep randomly generated rivals (difficulty set by generateRival).
  if (b.difficulty) return false;
  return isLegacyDefaultRivalId(b.id) || isLegacyTutorialRivalId(b.id);
}

/**
 * Fill face / gym identity from the circuit definition when a save is missing them.
 */
export function enrichCircuitRival(b: ManagerBoxer): ManagerBoxer {
  const def = circuitRivalDef(b.id);
  if (!def || !b.isRival) return b;
  return {
    ...b,
    face: b.face ?? def.face,
    gymName: b.gymName ?? def.gymName,
    gymLogo: b.gymLogo ?? def.gymLogo,
  };
}
