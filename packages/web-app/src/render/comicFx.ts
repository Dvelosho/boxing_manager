/**
 * Comic stick-fight presentation helpers (PR1). Pure math — no Pixi, no sim.
 * Intensities modulate FX only; they never invent punches or change the log.
 */

/** Real ms for shake to fall from 1 → 0 (plan: 100–200 ms). */
export const SHAKE_DECAY_MS = 150;

/** Base hit-stop freeze on a clean impact (real ms at ×1). */
export const HIT_STOP_BASE_MS = 45;

/** Extra hit-stop at max intensity. */
export const HIT_STOP_EXTRA_MS = 35;

/** White flash on KO/TKO (real ms). */
export const KO_WHITEOUT_MS = 320;

/** Soft ceiling used to map absolute HP damage → 0..1. */
export const DAMAGE_SOFT_CAP = 36;

export type ImpactFxInput = {
  damage: unknown;
  counter: boolean;
  /** Cue shake already set by eventCues (0–1). */
  cueShake: number;
  highlight?: string | null;
};

/**
 * Visual intensity 0.35–1.35 from damage / counter / highlight.
 * Used for flash size, shake boost, hit-stop and smear length.
 */
export function impactIntensity(input: ImpactFxInput): number {
  const raw = typeof input.damage === "number" && Number.isFinite(input.damage) ? input.damage : 0;
  const fromDamage = Math.min(1, Math.max(0, raw / DAMAGE_SOFT_CAP));
  let intensity = 0.4 + fromDamage * 0.7;
  if (input.counter) intensity += 0.2;
  if (input.highlight === "critical" || input.highlight === "epic") intensity += 0.15;
  else if (input.highlight === "major" || input.highlight === "knockdown") intensity += 0.08;
  intensity = Math.max(intensity, input.cueShake * 0.85);
  return Math.min(1.35, intensity);
}

/** Real ms of hit-stop for a given intensity (0 when reduced motion). */
export function hitStopMsFor(intensity: number, reducedMotion: boolean): number {
  if (reducedMotion || intensity <= 0) return 0;
  return Math.round(HIT_STOP_BASE_MS + HIT_STOP_EXTRA_MS * Math.min(1, intensity));
}

/** Shake amount to apply on impact (may exceed cue.shake for normal punches). */
export function shakeFromImpact(intensity: number, cueShake: number): number {
  return Math.min(1, Math.max(cueShake, intensity * 0.55));
}

export type PolyBurst = {
  /** Vertices relative to impact centre. */
  points: Array<{ x: number; y: number }>;
  radius: number;
};

/** Yellow polygonal star/burst scaled by intensity. */
export function polygonBurst(intensity: number, seed = 0): PolyBurst {
  const spikes = intensity >= 1 ? 8 : intensity >= 0.7 ? 7 : 6;
  const radius = 10 + intensity * 18;
  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i / (spikes * 2)) * Math.PI * 2 + seed * 0.17;
    const r = i % 2 === 0 ? radius : radius * 0.42;
    points.push({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  }
  return { points, radius };
}

export type ActionLine = { x1: number; y1: number; x2: number; y2: number; width: number };

/** Radial action lines around an impact (comic speed lines). */
export function actionLines(
  intensity: number,
  facing: 1 | -1,
  seed = 0,
): ActionLine[] {
  const count = Math.min(10, 4 + Math.round(intensity * 4));
  const lines: ActionLine[] = [];
  const inner = 14 + intensity * 6;
  const outer = 28 + intensity * 28;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    // Bias lines opposite the punch direction (away from attacker).
    const angle = -Math.PI / 2 + (t - 0.5) * Math.PI * 0.95 + seed * 0.05;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    lines.push({
      x1: c * inner * facing,
      y1: s * inner,
      x2: c * outer * facing,
      y2: s * outer,
      width: 1.2 + intensity * 1.8,
    });
  }
  return lines;
}

export type SmearSpec = {
  /** How far the smear trails behind the glove (px at procedural scale). */
  length: number;
  /** Glove height above feet (procedural space). */
  gloveY: number;
  life: number;
};

/** Arm smear length for a punch family at impact intensity. */
export function smearForPunch(anim: string, intensity: number): SmearSpec | null {
  const reach: Record<string, number> = {
    jab: 28,
    cross: 36,
    hook: 24,
    uppercut: 20,
  };
  const base = reach[anim];
  if (base === undefined) return null;
  const gloveY = anim === "uppercut" ? 58 : anim === "hook" ? 74 : 68;
  return {
    length: base * (0.7 + intensity * 0.5),
    gloveY,
    life: 1,
  };
}

export type ComicFxParticle = {
  kind: "poly" | "dot";
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  size: number;
  /** Polygon vertices in local space (poly only). */
  points?: Array<{ x: number; y: number }>;
  rotation: number;
};

/** Spawn a short-lived polygonal flash + a few dots at impact. */
export function spawnImpactParticles(
  x: number,
  y: number,
  intensity: number,
  counter: boolean,
  unit: number,
  seed: number,
): ComicFxParticle[] {
  const burst = polygonBurst(intensity, seed);
  const out: ComicFxParticle[] = [
    {
      kind: "poly",
      x,
      y,
      vx: 0,
      vy: 0,
      life: 1,
      size: burst.radius * unit,
      points: burst.points.map((p) => ({ x: p.x * unit, y: p.y * unit })),
      rotation: seed * 0.4,
    },
  ];
  const dots = counter ? 4 : 2;
  for (let i = 0; i < dots; i++) {
    const angle = -Math.PI / 2 + (i - (dots - 1) / 2) * 0.55 + seed * 0.1;
    const speed = (0.18 + intensity * 0.12) * unit;
    out.push({
      kind: "dot",
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      size: (3 + intensity * 2) * unit,
      rotation: 0,
    });
  }
  return out;
}

export type ComicSmear = {
  side: "a" | "b";
  facing: 1 | -1;
  length: number;
  gloveY: number;
  life: number;
};

export type ComicActionBurst = {
  x: number;
  y: number;
  facing: 1 | -1;
  lines: ActionLine[];
  life: number;
  unit: number;
};
