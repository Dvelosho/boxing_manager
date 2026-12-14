/**
 * Web-app helpers for inscription tournaments: NPC pool from circuit rivals
 * (face + gym logo) and linking closed brackets to ManagerEvents.
 */
import type { TournamentNpcCandidate } from "@boxing-manager/sim-core/events";
import { DEFAULT_RIVALS } from "./rivals";
import type { ManagerBoxer } from "./types";

/** Basic circuit rivals as NPC fill candidates (similar level by popularity). */
export function circuitNpcPool(
  boxers: readonly ManagerBoxer[] = [],
): TournamentNpcCandidate[] {
  const fromRoster = boxers
    .filter((b) => b.isRival)
    .map((b) => ({
      id: b.id,
      levelScore: b.popularity,
      levelId: "novato",
    }));
  if (fromRoster.length > 0) return fromRoster;
  return DEFAULT_RIVALS.map((r) => ({
    id: r.id,
    levelScore: r.popularity ?? 0,
    levelId: "novato",
  }));
}

export function playerLevelScore(
  boxer: Pick<ManagerBoxer, "id" | "popularity">,
): { id: string; levelScore: number } {
  return { id: boxer.id, levelScore: boxer.popularity };
}
