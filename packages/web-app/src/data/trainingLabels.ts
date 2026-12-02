import { getCombo } from "@boxing-manager/sim-core/combos";
import type { TrainingTarget } from "@boxing-manager/sim-core/training";

export const MOVE_LABELS: Record<string, string> = {
  jab: "Jab",
  jab_fuerte: "Jab fuerte",
  cross: "Cross (recto)",
  cross_fuerte: "Cross fuerte",
  hook: "Hook (gancho)",
  hook_fuerte: "Hook fuerte",
  uppercut: "Uppercut",
  uppercut_fuerte: "Uppercut fuerte",
  jab_body: "Jab al cuerpo",
  hook_body: "Gancho al cuerpo",
  overhand: "Overhand",
  long_guard_play: "Juego de guardia larga",
  peek_pressure: "Presión peek-a-boo",
  clinch_work: "Trabajo de clinch",
  check_hook: "Gancho de contra",
  liver_shot: "Golpe al hígado",
  esquiva_adelante: "Esquiva adelante",
  juegoPies_atras: "Juego de pies atrás",
};

export const STANCE_LABELS: Record<string, string> = {
  orthodox: "Orthodox",
  southpaw: "Southpaw",
  peekaboo: "Peek-a-boo",
};

export const GUARD_LABELS: Record<string, string> = {
  alta: "Guardia alta",
  media: "Guardia media",
  baja: "Guardia baja",
  flexible: "Guardia flexible",
  philly_shell: "Philly Shell",
  peek_a_boo: "Peek-a-Boo",
  cruzada: "Guardia cruzada",
  larga: "Guardia larga",
};

export const STAT_LABELS: Record<string, string> = {
  fuerza: "Fuerza",
  agilidad: "Agilidad",
  vitalidad: "Vitalidad",
};

export const KIND_LABELS: Record<string, string> = {
  move: "Golpe",
  combo: "Combo",
  stance: "Postura",
  guard: "Guardia",
};

const DEFENSE_LABELS: Record<string, string> = {
  defense_esquiva: "Esquiva",
  defense_bloqueo: "Bloqueo",
  defense_juego_pies: "Juego de pies",
};

function humanize(id: string): string {
  const s = id.replace(/_/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function targetLabel(target: { kind: string; id: string }): string {
  switch (target.kind) {
    case "move":
      return MOVE_LABELS[target.id] ?? humanize(target.id);
    case "combo":
      return getCombo(target.id)?.name ?? humanize(target.id);
    case "stance":
      return STANCE_LABELS[target.id] ?? humanize(target.id);
    case "guard":
      return GUARD_LABELS[target.id] ?? humanize(target.id);
    default:
      return humanize(target.id);
  }
}

/** Label for any skill/aptitude/stat key shown in the training summary. */
export function aptitudeLabel(key: string): string {
  if (DEFENSE_LABELS[key]) return DEFENSE_LABELS[key]!;
  if (key.startsWith("stance_")) {
    const id = key.slice("stance_".length);
    return `Postura ${STANCE_LABELS[id] ?? humanize(id)}`;
  }
  if (key.startsWith("guard_")) {
    const id = key.slice("guard_".length);
    return GUARD_LABELS[id] ?? humanize(id);
  }
  return humanize(key);
}

export function targetSummary(target: TrainingTarget | undefined): string {
  return target ? targetLabel(target) : "";
}

const MONTHS = [
  "ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic",
];
const WEEKDAYS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];

/** "jue 26 nov" from an ISO date (timezone independent). */
export function formatGameDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[wd]} ${d} ${MONTHS[m - 1]}`;
}

export function formatLevel(n: number): string {
  return String(Math.floor(n + 1e-9));
}
