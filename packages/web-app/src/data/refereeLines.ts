/**
 * Narrator and crowd lines around a knockdown. Several variants per moment so
 * the fight does not repeat itself; the choice is a pure function of a numeric
 * seed (event tick, count), so a replay of the same fight reads the same.
 */

export type LineKind = "narrator" | "crowd";

export type Line = { kind: LineKind; text: string };

/** Placeholder replaced by the count the boxer got up (or failed) at. */
const N = "{n}";

const FALL: readonly string[] = [
  "¡¡CAÍDA!! El árbitro empieza la cuenta.",
  "¡¡CAÍDA!! Está en la lona y el árbitro cuenta.",
  "¡¡CAÍDA!! Eso fue demoledor… ¡cuenta!",
  "¡¡CAÍDA!! Toca la lona. Empieza la cuenta.",
];

const FALL_CROWD: readonly string[] = [
  "El público contiene el aliento.",
  "¡Uuuuh! La arena se pone de pie.",
  "Un rugido recorre las gradas.",
];

const COUNTING_NARRATOR: readonly string[] = [
  "El árbitro sigue con la cuenta…",
  "Trata de apoyar la rodilla…",
  "Cada segundo pesa en la lona.",
];

const COUNTING_CROWD: readonly string[] = [
  "¡Cuenta, árbitro, cuenta!",
  "¡Levántate! ¡Levántate!",
  "Las gradas aplauden la cuenta.",
];

const STANDS: readonly string[] = [
  `¡El público lo alienta! Se levanta en el ${N}.`,
  `¡Arriba! Se pone de pie en el ${N}.`,
  `¡Qué coraje! Se levanta en el ${N}.`,
  `¡Se incorpora en el ${N}! Sigue en pelea.`,
];

const STANDS_CROWD: readonly string[] = [
  "¡Ovación de pie para él!",
  "¡Esto no ha terminado!",
  "¡Vamos, vamos, vamos!",
];

const STAYS: readonly string[] = [
  `Intenta levantarse en el ${N}… ¡y cae!`,
  `Sigue en la lona… ¡${N}!`,
  `Se tambalea… ¡${N} y sigue abajo!`,
];

const STAYS_CROWD: readonly string[] = [
  "Un murmullo de angustia.",
  "¡Arriba, arriba! No se resigna.",
  "El silencio se apodera del estadio.",
];

const OUT: readonly string[] = [
  "…¡9 y 10! No se levanta. ¡KNOCKOUT!",
  "¡Diez! El árbitro cruza los brazos. ¡KNOCKOUT!",
  "Sin respuesta desde la lona. ¡KNOCKOUT!",
];

function pick<T>(list: readonly T[], seed: number): T {
  const i = Math.abs(Math.trunc(seed)) % list.length;
  return list[i]!;
}

const fill = (text: string, count: number | string): string =>
  text.replaceAll(N, String(count));

/** Narrator line for the knockdown itself (the crowd reacts at count 1). */
export function fallLines(seed: number): Line[] {
  return [{ kind: "narrator", text: pick(FALL, seed) }];
}

/** Narrator + crowd when the boxer gets up at `count`. */
export function standLines(seed: number, count: number): Line[] {
  return [
    { kind: "narrator", text: fill(pick(STANDS, seed), count) },
    { kind: "crowd", text: pick(STANDS_CROWD, seed + 1) },
  ];
}

/** Narrator + crowd when an attempt to get up fails at `count`. */
export function staysLines(seed: number, count: number | string): Line[] {
  return [
    { kind: "narrator", text: fill(pick(STAYS, seed), count) },
    { kind: "crowd", text: pick(STAYS_CROWD, seed + 1) },
  ];
}

export function outLine(seed: number): Line {
  return { kind: "narrator", text: pick(OUT, seed) };
}

/** Counts at which a line is spoken while the referee counts. */
export const COUNT_CUE_AT: readonly number[] = [1, 3, 5, 7, 9];

/**
 * Line spoken when the referee reaches `count`; the narrator and the crowd
 * take turns. Null when nothing is said at that number.
 */
export function countCue(count: number, seed: number): Line | null {
  if (!COUNT_CUE_AT.includes(count)) return null;
  if (count === 1) return { kind: "crowd", text: pick(FALL_CROWD, seed + 1) };
  const crowd = COUNT_CUE_AT.indexOf(count) % 2 === 0;
  return {
    kind: crowd ? "crowd" : "narrator",
    text: pick(crowd ? COUNTING_CROWD : COUNTING_NARRATOR, seed + count),
  };
}

/** Stable numeric seed from an event (tick and boxer), no randomness. */
export function lineSeed(tick: number, target: string): number {
  let h = Math.trunc(tick) * 31;
  for (let i = 0; i < target.length; i++) h = (h + target.charCodeAt(i) * (i + 7)) | 0;
  return Math.abs(h);
}
