/**
 * Fixed cartoon face pool for novice create (simple 2D, few details).
 * Persist `BoxerFaceId` on the boxer save.
 */

export const BOXER_FACES = [
  {
    id: "cara-01",
    label: "Corto oscuro",
    skin: "#e8b989",
    hair: "#2a1a12",
    eyes: "#2c1810",
    hairPath:
      "M22 38 C24 18 40 10 50 10 C60 10 76 18 78 38 L72 34 C62 22 38 22 28 34 Z",
  },
  {
    id: "cara-02",
    label: "Rubio peinado",
    skin: "#f0c9a0",
    hair: "#c9a227",
    eyes: "#3d5a80",
    hairPath:
      "M20 40 C22 16 38 8 50 8 C62 8 78 16 80 40 L74 36 C64 20 36 20 26 36 Z",
  },
  {
    id: "cara-03",
    label: "Afro claro",
    skin: "#c68642",
    hair: "#1a120c",
    eyes: "#1a120c",
    hairPath:
      "M18 42 C16 18 32 6 50 6 C68 6 84 18 82 42 C78 28 64 20 50 20 C36 20 22 28 18 42 Z",
  },
  {
    id: "cara-04",
    label: "Rapado medio",
    skin: "#d4a574",
    hair: "#3b2a1a",
    eyes: "#2c1810",
    hairPath: "M28 34 C32 22 42 16 50 16 C58 16 68 22 72 34 L68 32 C60 24 40 24 32 32 Z",
  },
  {
    id: "cara-05",
    label: "Castaño ondulado",
    skin: "#e0ac69",
    hair: "#5c3a21",
    eyes: "#4a3728",
    hairPath:
      "M18 36 C20 14 36 6 50 6 C64 6 80 14 82 36 L78 40 C70 24 30 24 22 40 Z",
  },
  {
    id: "cara-06",
    label: "Moreno corto",
    skin: "#8d5524",
    hair: "#0d0a08",
    eyes: "#0d0a08",
    hairPath:
      "M24 36 C26 18 40 12 50 12 C60 12 74 18 76 36 L70 34 C62 24 38 24 30 34 Z",
  },
] as const;

export type BoxerFaceId = (typeof BOXER_FACES)[number]["id"];

export function isBoxerFaceId(id: string | null | undefined): id is BoxerFaceId {
  return BOXER_FACES.some((f) => f.id === id);
}

export function faceById(id: string | null | undefined) {
  return BOXER_FACES.find((f) => f.id === id) ?? BOXER_FACES[0]!;
}

export function randomFaceId(exclude?: string): BoxerFaceId {
  const pool = BOXER_FACES.map((f) => f.id);
  if (pool.length === 1) return pool[0]!;
  let pick = pool[Math.floor(Math.random() * pool.length)]!;
  if (exclude !== undefined) {
    let guard = 0;
    while (pick === exclude && guard < 8) {
      pick = pool[Math.floor(Math.random() * pool.length)]!;
      guard += 1;
    }
  }
  return pick;
}
