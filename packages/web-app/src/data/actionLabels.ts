/** Spanish names of sim-core punches (data/actions.json ids) for narration. */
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
  return typeof actionId === "string" ? (PUNCH_LABELS[actionId] ?? actionId) : "golpe";
}
