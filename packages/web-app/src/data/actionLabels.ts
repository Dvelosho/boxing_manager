import { MOVE_LABELS } from "./trainingLabels";

/**
 * Spanish names of sim-core punches for fight narration.
 * Prefers the shared training/prep labels so log text matches what the player
 * saw when picking moves; falls back to short fight aliases, then the raw id.
 */
const PUNCH_LABELS: Record<string, string> = {
  jab: "jab",
  jab_body: "jab al cuerpo",
  cross: "cross",
  directo: "directo",
  hook: "gancho",
  gancho: "gancho de izquierda",
  hook_body: "gancho al cuerpo",
  uppercut: "uppercut",
  overhand: "overhand",
  long_guard_play: "golpe desde la guardia larga",
  peek_pressure: "golpe en presión",
  clinch_work: "golpe en el clinch",
  check_hook: "check hook",
  liver_shot: "golpe al hígado",
};

export function punchLabel(actionId: unknown): string {
  if (typeof actionId !== "string" || actionId.length === 0) return "golpe";
  const fromMoves = MOVE_LABELS[actionId];
  if (fromMoves) return fromMoves;
  return PUNCH_LABELS[actionId] ?? actionId;
}
