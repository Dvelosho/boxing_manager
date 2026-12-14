/**
 * Web-app helpers for inscription tournaments: NPC pool from circuit rivals
 * (face + gym logo) and linking closed brackets to ManagerEvents.
 */
import { computeValor } from "@boxing-manager/sim-core/career";
import type { TournamentNpcCandidate } from "@boxing-manager/sim-core/events";
import { DEFAULT_RIVALS } from "./rivals";
import { boxerValor } from "./boxerTraining";
import type { ManagerBoxer } from "./types";

/** Basic circuit rivals as NPC fill candidates (similar level by Valor). */
export function circuitNpcPool(
  boxers: readonly ManagerBoxer[] = [],
): TournamentNpcCandidate[] {
  const fromRoster = boxers
    .filter((b) => b.isRival)
    .map((b) => ({
      id: b.id,
      levelScore: b.valor ?? boxerValor(b),
      levelId: "novato",
    }));
  if (fromRoster.length > 0) return fromRoster;
  return DEFAULT_RIVALS.map((r) => ({
    id: r.id,
    levelScore: computeValor({
      baseStats: {
        fuerza: r.fuerza,
        agilidad: r.agilidad,
        vitalidad: r.vitalidad,
      },
      skills: r.skills ?? { jab: 25, cross: 25 },
      learnedGuards: r.learnedGuards,
      aptitudes: r.aptitudes ?? {},
    }),
    levelId: "novato",
  }));
}

export function playerLevelScore(
  boxer: Pick<
    ManagerBoxer,
    | "id"
    | "popularity"
    | "valor"
    | "fuerza"
    | "agilidad"
    | "vitalidad"
    | "skills"
    | "learnedGuards"
    | "aptitudes"
  >,
): { id: string; levelScore: number } {
  const valor =
    typeof boxer.valor === "number"
      ? boxer.valor
      : "fuerza" in boxer && typeof boxer.fuerza === "number"
        ? boxerValor(
            boxer as Pick<
              ManagerBoxer,
              | "fuerza"
              | "agilidad"
              | "vitalidad"
              | "skills"
              | "learnedGuards"
              | "aptitudes"
            >,
          )
        : boxer.popularity;
  return { id: boxer.id, levelScore: valor };
}
