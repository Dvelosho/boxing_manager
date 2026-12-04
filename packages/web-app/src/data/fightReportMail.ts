/**
 * Build the detailed post-fight correo payload from a finished event result.
 */
import type {
  FightMoveDamage,
  FightReportPayload,
} from "@boxing-manager/sim-core/mail";
import type { ManagerEvent } from "./types";

function linesFromMap(map: Record<string, number> | undefined): FightMoveDamage[] {
  if (!map) return [];
  return Object.entries(map)
    .filter(([, damage]) => damage > 0)
    .map(([moveId, damage]) => ({ moveId, damage }))
    .sort((a, b) => b.damage - a.damage || a.moveId.localeCompare(b.moveId));
}

export function fightReportPayload(
  event: Pick<ManagerEvent, "id" | "boxerId" | "result">,
  names: { boxerName: string; rivalName: string },
): FightReportPayload | null {
  const result = event.result;
  if (!result) return null;
  return {
    eventId: event.id,
    boxerId: event.boxerId,
    boxerName: names.boxerName,
    rivalName: names.rivalName,
    summary: result.summary,
    dealt: linesFromMap(result.damageByMove?.player),
    taken: linesFromMap(result.damageByMove?.rival),
  };
}
