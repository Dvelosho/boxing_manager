/**
 * Training system (agenda, skill/stat gains, age curve, learning, fatigue).
 *
 * Deterministic: every quantity lives in data/training.json and
 * data/fatigue.json. The only roll is the overtraining injury, seeded by
 * boxer, date and slot (see fatigue.ts). Sessions carry an `intensity` field
 * that has no effect beyond a gain multiplier of 1 ("normal").
 */

import { z } from "zod";
import trainingJson from "../data/training.json" with { type: "json" };
import {
  actionsCatalog,
  guardsCatalog,
  stancesCatalog,
} from "./catalog.js";
import {
  comboRequirementGaps,
  getCombo,
  learnCombo,
  listCombos,
} from "./combos.js";
import {
  SKILL_TREES,
  skillTreeMoveIds,
} from "./skillTrees.js";
import {
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "./unlocks.js";

const DEFENSE_TREE_MOVE_IDS = new Set(
  SKILL_TREES.filter((t) => t.kind === "defense").flatMap((t) =>
    t.nodes.map((n) => n.id),
  ),
);
import {
  bonusGainMult,
  bonusLearnMult,
  NO_BONUS,
  resolveSessionBonus,
  type BonusChannel,
  type BonusSource,
  type SessionBonus,
} from "./bonuses.js";
import {
  clampFatigue,
  closeFatigueDay,
  fatigueConfig,
  fatigueGainMult,
  rollsInjury,
  sessionLoad,
} from "./fatigue.js";
import type { BoxerInjury } from "./storyEvents.js";
import type { FighterProfile } from "./types.js";

const AgeBracketSchema = z.object({
  id: z.string(),
  minAge: z.number().int().nonnegative(),
  maxAge: z.number().int().positive(),
  skillGainMult: z.number().positive(),
  statGainMult: z.number().positive(),
  learnMult: z.number().positive(),
  birthday: z.object({
    fuerza: z.number(),
    agilidad: z.number(),
    vitalidad: z.number(),
  }),
});

const SessionDefSchema = z.object({
  label: z.string(),
  description: z.string(),
  /** Money per session (0 = free); tune in data/training.json. */
  cost: z.number().int().nonnegative().default(0),
  costLabel: z.string().optional(),
  target: z.enum(["none", "optional", "required"]),
  targetKinds: z.array(z.enum(["move", "combo", "stance", "guard"])).default([]),
  learnProgress: z.number().nonnegative().default(0),
  focusMult: z.number().nonnegative().default(1),
  comboPunchMult: z.number().nonnegative().default(0),
  spread: z
    .object({
      moves: z.number().nonnegative().default(0),
      combos: z.number().nonnegative().default(0),
      stances: z.number().nonnegative().default(0),
      guards: z.number().nonnegative().default(0),
    })
    .optional(),
  stats: z.record(z.string(), z.number()).optional(),
  aptitudes: z.record(z.string(), z.number()).optional(),
  guards: z.number().nonnegative().optional(),
});

export const TrainingConfigSchema = z.object({
  version: z.string(),
  calendar: z.object({
    daysPerYear: z.number().int().positive(),
    minAge: z.number().int().positive(),
    maxAge: z.number().int().positive(),
    defaultAge: z.number().int().positive(),
  }),
  schedule: z.object({
    slotsPerDay: z.number().int().positive(),
    preFightRestDays: z.number().int().nonnegative(),
    defaultIntensity: z.string(),
  }),
  intensities: z.record(z.string(), z.object({ gainMult: z.number() })),
  skillGain: z.object({
    baseGain: z.number().positive(),
    ceiling: z.number().positive(),
    exponent: z.number().positive(),
    maxSkill: z.number().positive(),
  }),
  statGain: z.object({
    baseGain: z.number().positive(),
    ceiling: z.number().positive(),
    exponent: z.number().positive(),
    maxStat: z.number().positive(),
    statFloor: z.number().nonnegative(),
  }),
  initial: z.object({
    newMoveSkill: z.number().nonnegative(),
    aptitudes: z.object({
      stance: z.number().nonnegative(),
      guard: z.number().nonnegative(),
      defense: z.number().nonnegative(),
    }),
  }),
  defenseAptitudes: z.array(z.string()),
  ageBrackets: z.array(AgeBracketSchema).min(1),
  learn: z.object({
    sessionsRequired: z.object({
      move: z.record(z.string(), z.number().positive()),
      combo: z.record(z.string(), z.number().positive()),
      stance: z.number().positive(),
      guard: z.number().positive(),
    }),
    requirements: z.object({
      stance: z.record(z.string(), z.record(z.string(), z.number())),
      guard: z.record(z.string(), z.record(z.string(), z.number())),
    }),
  }),
  sessions: z.record(z.string(), SessionDefSchema),
});

export type TrainingConfig = z.infer<typeof TrainingConfigSchema>;
export type AgeBracket = z.infer<typeof AgeBracketSchema>;
export type SessionDef = z.infer<typeof SessionDefSchema>;

export const trainingConfig: TrainingConfig =
  TrainingConfigSchema.parse(trainingJson);

export const SESSION_TYPE_IDS = [
  "saco",
  "sparring",
  "cuerda",
  "defensivo",
  "cardio",
  "pesas",
  "sombra",
  "descanso",
] as const;
export type SessionTypeId = (typeof SESSION_TYPE_IDS)[number];

export type TrainingTargetKind = "move" | "combo" | "stance" | "guard";
export type TrainingTarget = { kind: TrainingTargetKind; id: string };

export type TrainingSession = {
  type: SessionTypeId;
  target?: TrainingTarget;
  /** Prepared for fatigue/injuries; "normal" only, no effect yet. */
  intensity?: string;
};

export type TrainingDay = { sessions: TrainingSession[] };

const STAT_KEYS = ["fuerza", "agilidad", "vitalidad"] as const;
type StatKey = (typeof STAT_KEYS)[number];

const DEFENSE_LABELS: Record<string, string> = {
  defense_esquiva: "esquiva",
  defense_bloqueo: "bloqueo",
  defense_juego_pies: "juego de pies",
};

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function listSessionTypes(): { id: SessionTypeId; def: SessionDef }[] {
  return SESSION_TYPE_IDS.map((id) => ({
    id,
    def: trainingConfig.sessions[id]!,
  }));
}

/**
 * Bonus channels a session type can actually move: where its gains land and
 * what it can teach. Lets a UI show only the bonuses that matter.
 */
export function sessionBonusChannels(type: string): {
  gain: BonusChannel[];
  learn: BonusChannel[];
} {
  const def = getSessionDef(type);
  const gain = new Set<BonusChannel>();
  if (!def) return { gain: [], learn: [] };
  if (def.stats) gain.add("stat");
  if (def.aptitudes) gain.add("defense");
  if (def.guards) gain.add("guard");
  for (const kind of def.targetKinds) gain.add(kind);
  if (def.spread) {
    if (def.spread.moves > 0) gain.add("move");
    if (def.spread.combos > 0) gain.add("combo");
    if (def.spread.stances > 0) gain.add("stance");
    if (def.spread.guards > 0) gain.add("guard");
  }
  return {
    gain: [...gain],
    learn: def.learnProgress > 0 ? [...def.targetKinds] : [],
  };
}

export function getSessionDef(type: string): SessionDef | undefined {
  return trainingConfig.sessions[type];
}

export function slotsPerDay(): number {
  return trainingConfig.schedule.slotsPerDay;
}

/** Money charged for one session (0 for free ones and unknown types). */
export function sessionCost(
  session: Pick<TrainingSession, "type">,
  freeSessions?: ReadonlySet<string> | readonly string[],
): number {
  if (freeSessions) {
    const free =
      freeSessions instanceof Set ? freeSessions : new Set(freeSessions);
    if (free.has(session.type)) return 0;
  }
  return trainingConfig.sessions[session.type]?.cost ?? 0;
}

/** Share of the paid sessions someone else pays (a sponsor), 0–1. */
export type CostDiscount = { pct: number; label: string };

export type PlanCostLine = {
  type: string;
  count: number;
  unitCost: number;
  subtotal: number;
};

export type PlanCostBreakdown = {
  /** Paid session types of the plan, in catalog order. */
  lines: PlanCostLine[];
  gross: number;
  discount: (CostDiscount & { amount: number }) | null;
  /** What the gym pays. */
  net: number;
};

/** Money the discount covers of `gross` (rounded, never more than `gross`). */
export function discountAmount(gross: number, pct: number): number {
  return Math.min(gross, Math.max(0, Math.round(gross * pct)));
}

/** Paid sessions of a plan grouped by type, with the sponsor's share taken off. */
export function planCostBreakdown(
  days: readonly TrainingDay[],
  discount: CostDiscount | null = null,
  freeSessions?: ReadonlySet<string> | readonly string[],
): PlanCostBreakdown {
  const counts = new Map<SessionTypeId, number>();
  for (const day of days) {
    for (const session of day.sessions) {
      if (sessionCost(session, freeSessions) > 0) {
        counts.set(session.type, (counts.get(session.type) ?? 0) + 1);
      }
    }
  }
  const lines = [...counts.keys()]
    .sort(
      (a, b) =>
        Object.keys(trainingConfig.sessions).indexOf(a) -
        Object.keys(trainingConfig.sessions).indexOf(b),
    )
    .map((type) => {
      const count = counts.get(type)!;
      const unitCost = sessionCost({ type }, freeSessions);
      return { type, count, unitCost, subtotal: unitCost * count };
    });
  const gross = lines.reduce((s, l) => s + l.subtotal, 0);
  const amount = discount ? discountAmount(gross, discount.pct) : 0;
  return {
    lines,
    gross,
    discount: discount && amount > 0 ? { ...discount, amount } : null,
    net: gross - amount,
  };
}

/* ------------------------------ calendar ------------------------------ */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

function isoToUtcMs(iso: string): number {
  const m = ISO_DATE.exec(iso);
  if (!m) throw new Error(`Fecha inválida: ${iso}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

const DAY_MS = 86_400_000;

export function addDays(iso: string, days: number): string {
  return new Date(isoToUtcMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((isoToUtcMs(to) - isoToUtcMs(from)) / DAY_MS);
}

/** Days until the nearest fight strictly after `startDate`; null without one. */
export function trainingHorizon(
  startDate: string,
  fightDates: readonly string[],
): number | null {
  let best: number | null = null;
  for (const fight of fightDates) {
    const d = daysBetween(startDate, fight);
    if (d > 0 && (best === null || d < best)) best = d;
  }
  return best;
}

/** True when a fight falls within `preFightRestDays` after `date`. */
export function isPreFightDay(
  date: string,
  fightDates: readonly string[],
): boolean {
  const n = trainingConfig.schedule.preFightRestDays;
  return fightDates.some((f) => {
    const d = daysBetween(date, f);
    return d >= 1 && d <= n;
  });
}

/* ------------------------------ age curve ----------------------------- */

export function ageBracket(age: number): AgeBracket {
  const brackets = trainingConfig.ageBrackets;
  return (
    brackets.find((b) => age >= b.minAge && age <= b.maxAge) ??
    brackets[brackets.length - 1]!
  );
}

export function clampCreateAge(age: number): number {
  const { minAge, maxAge, defaultAge } = trainingConfig.calendar;
  if (!Number.isFinite(age)) return defaultAge;
  return Math.min(maxAge, Math.max(minAge, Math.round(age)));
}

export type CalendarAdvance = {
  profile: FighterProfile;
  /** Ages reached on birthdays crossed (one entry per birthday). */
  birthdays: { day: number; age: number }[];
};

/**
 * Advance career days: every `daysPerYear` days the boxer turns a year older
 * and the new age bracket nudges the base stats.
 */
export function advanceCareerDays(
  profile: FighterProfile,
  days: number,
): CalendarAdvance {
  const dpy = trainingConfig.calendar.daysPerYear;
  const { maxStat, statFloor } = trainingConfig.statGain;
  let p = profile;
  const birthdays: { day: number; age: number }[] = [];
  for (let i = 1; i <= days; i++) {
    const before = p.careerDays;
    const after = before + 1;
    if (Math.floor(after / dpy) > Math.floor(before / dpy)) {
      const age = p.age + 1;
      const bonus = ageBracket(age).birthday;
      const baseStats = { ...p.baseStats };
      for (const key of STAT_KEYS) {
        baseStats[key] = round4(
          Math.min(maxStat, Math.max(statFloor, baseStats[key] + bonus[key])),
        );
      }
      p = { ...p, age, careerDays: after, baseStats };
      birthdays.push({ day: i, age });
    } else {
      p = { ...p, careerDays: after };
    }
  }
  return { profile: p, birthdays };
}

/* ------------------------------ gain rules ---------------------------- */

/** Decreasing returns: gain shrinks as the skill approaches the ceiling. */
export function skillGainAmount(current: number, mult = 1): number {
  const { baseGain, ceiling, exponent, maxSkill } = trainingConfig.skillGain;
  const room = Math.max(0, 1 - current / ceiling);
  const gain = baseGain * Math.pow(room, exponent) * mult;
  return Math.max(0, Math.min(gain, maxSkill - current));
}

export function statGainAmount(current: number, mult = 1): number {
  const { baseGain, ceiling, exponent, maxStat } = trainingConfig.statGain;
  const room = Math.max(0, 1 - current / ceiling);
  const gain = baseGain * Math.pow(room, exponent) * mult;
  return Math.max(0, Math.min(gain, maxStat - current));
}

/* --------------------------- aptitude helpers ------------------------- */

export function stanceAptitudeKey(stanceId: string): string {
  return stancesCatalog.stances[stanceId]?.skillKey ?? `stance_${stanceId}`;
}

export function guardAptitudeKey(guardId: string): string {
  return `guard_${guardId}`;
}

export function aptitudeKey(kind: "stance" | "guard", id: string): string {
  return kind === "stance" ? stanceAptitudeKey(id) : guardAptitudeKey(id);
}

/** Backfill aptitudes for what the boxer already knows (idempotent). */
export function ensureTrainingFields(profile: FighterProfile): FighterProfile {
  const init = trainingConfig.initial.aptitudes;
  const aptitudes = { ...(profile.aptitudes ?? {}) };
  for (const key of trainingConfig.defenseAptitudes) {
    if (aptitudes[key] === undefined) aptitudes[key] = init.defense;
  }
  // Solo aptitud de ortodoxa: la postura ya no se elige ni se entrena.
  {
    const key = stanceAptitudeKey("orthodox");
    if (aptitudes[key] === undefined) aptitudes[key] = init.stance;
  }
  for (const id of profile.learnedGuards) {
    const key = guardAptitudeKey(id);
    if (aptitudes[key] === undefined) aptitudes[key] = init.guard;
  }
  return {
    ...profile,
    aptitudes,
    learningProgress: { ...(profile.learningProgress ?? {}) },
  };
}

/* ----------------------------- learn targets -------------------------- */

const ALIAS_TARGETS = new Set(
  Object.values(actionsCatalog.actions)
    .map((a) => a.aliasOf)
    .filter((x): x is string => !!x),
);

/**
 * Catalog moves a boxer can train / learn: all offensive tiers plus every
 * skill-tree node (defense roots and branches). Aliases excluded.
 */
export function trainableMoveIds(): string[] {
  const offensive = Object.values(actionsCatalog.actions)
    .filter(
      (a) => a.type === "offensive" && !!a.tier && !ALIAS_TARGETS.has(a.id),
    )
    .map((a) => a.id);
  return [...new Set([...offensive, ...skillTreeMoveIds()])].filter(
    (id) => !ALIAS_TARGETS.has(id),
  );
}

function hasMove(profile: FighterProfile, id: string): boolean {
  return typeof profile.skills[id] === "number";
}

function aptitudeGaps(
  kind: "stance" | "guard",
  id: string,
  profile: FighterProfile,
): string[] {
  const reqs = trainingConfig.learn.requirements[kind][id] ?? {};
  const gaps: string[] = [];
  for (const [key, min] of Object.entries(reqs)) {
    if ((profile.aptitudes[key] ?? 0) < min) {
      gaps.push(`Requiere ${DEFENSE_LABELS[key] ?? key} a ${min}`);
    }
  }
  return gaps;
}

/** Sessions needed to learn something (before the age learning multiplier). */
export function sessionsToLearn(target: TrainingTarget): number {
  const l = trainingConfig.learn.sessionsRequired;
  switch (target.kind) {
    case "move": {
      const tier = actionsCatalog.actions[target.id]?.tier ?? "basic";
      return l.move[tier] ?? 3;
    }
    case "combo": {
      const n = getCombo(target.id)?.punches.length ?? 2;
      const keys = Object.keys(l.combo).map(Number);
      const max = Math.max(...keys);
      return l.combo[String(Math.min(n, max))] ?? 3;
    }
    case "stance":
      return l.stance;
    case "guard":
      return l.guard;
  }
}

export function learningKey(target: TrainingTarget): string {
  return `${target.kind}:${target.id}`;
}

export type TargetStatus = "trainable" | "learnable" | "locked";

export type TargetOption = {
  kind: TrainingTargetKind;
  id: string;
  status: TargetStatus;
  /** Current skill / aptitude level for trainable targets. */
  level?: number;
  /** Learning progress in sessions and sessions required (learnable). */
  progress?: number;
  required?: number;
  reason?: string;
};

function moveOption(profile: FighterProfile, id: string): TargetOption {
  if (hasMove(profile, id)) {
    return { kind: "move", id, status: "trainable", level: profile.skills[id]! };
  }
  const unlock = isActionUnlocked(id, profile, DEFAULT_SKILL_CONFIG);
  const target: TrainingTarget = { kind: "move", id };
  if (unlock.status === "notLearned") {
    return {
      kind: "move",
      id,
      status: "learnable",
      progress: profile.learningProgress[learningKey(target)] ?? 0,
      required: sessionsToLearn(target),
    };
  }
  return {
    kind: "move",
    id,
    status: "locked",
    reason: unlock.reason ?? "No disponible",
  };
}

function comboOption(profile: FighterProfile, id: string): TargetOption {
  const target: TrainingTarget = { kind: "combo", id };
  if (profile.learnedCombos.includes(id)) {
    return {
      kind: "combo",
      id,
      status: "trainable",
      level: profile.combosSkill,
    };
  }
  const combo = getCombo(id)!;
  const gaps = comboRequirementGaps(combo, profile);
  if (gaps.length === 0) {
    return {
      kind: "combo",
      id,
      status: "learnable",
      progress: profile.learningProgress[learningKey(target)] ?? 0,
      required: sessionsToLearn(target),
    };
  }
  return { kind: "combo", id, status: "locked", reason: gaps[0]! };
}

function aptitudeOption(
  profile: FighterProfile,
  kind: "stance" | "guard",
  id: string,
): TargetOption {
  const known =
    kind === "stance"
      ? profile.learnedStances.includes(id)
      : profile.learnedGuards.includes(id);
  if (known) {
    return {
      kind,
      id,
      status: "trainable",
      level: profile.aptitudes[aptitudeKey(kind, id)] ?? 0,
    };
  }
  const gaps = aptitudeGaps(kind, id, profile);
  if (gaps.length === 0) {
    const target: TrainingTarget = { kind, id };
    return {
      kind,
      id,
      status: "learnable",
      progress: profile.learningProgress[learningKey(target)] ?? 0,
      required: sessionsToLearn(target),
    };
  }
  return { kind, id, status: "locked", reason: gaps[0]! };
}

/** Every target a session type could aim at, with its state for this boxer. */
export function sessionTargetOptions(
  profile: FighterProfile,
  type: SessionTypeId,
): TargetOption[] {
  const def = trainingConfig.sessions[type];
  if (!def || def.target === "none") return [];
  const out: TargetOption[] = [];
  for (const kind of def.targetKinds) {
    if (kind === "move") {
      const ids =
        type === "defensivo"
          ? trainableMoveIds().filter((id) => DEFENSE_TREE_MOVE_IDS.has(id))
          : type === "saco"
            ? trainableMoveIds().filter((id) => !DEFENSE_TREE_MOVE_IDS.has(id))
            : trainableMoveIds();
      for (const id of ids) out.push(moveOption(profile, id));
    } else if (kind === "combo") {
      for (const c of listCombos()) out.push(comboOption(profile, c.id));
    } else if (kind === "stance") {
      // Postura fija (orthodox): ya no se entrena ni se aprende.
    } else {
      for (const id of Object.keys(guardsCatalog.guards)) {
        out.push(aptitudeOption(profile, "guard", id));
      }
    }
  }
  return out;
}

function findOption(
  profile: FighterProfile,
  type: SessionTypeId,
  target: TrainingTarget,
): TargetOption | undefined {
  return sessionTargetOptions(profile, type).find(
    (o) => o.kind === target.kind && o.id === target.id,
  );
}

/* ----------------------------- session rules -------------------------- */

/**
 * Drop obsolete stance targets and strip targets from legacy `sombra` plans
 * (sombra no longer takes a target). Other sessions keep strict validation.
 */
export function normalizeTrainingSession(
  session: TrainingSession,
): TrainingSession {
  if (session.target?.kind === "stance" || session.type === "sombra") {
    return {
      type: session.type,
      ...(session.intensity ? { intensity: session.intensity } : {}),
    };
  }
  return session;
}

export function validateSession(
  profile: FighterProfile,
  session: TrainingSession,
): string | null {
  session = normalizeTrainingSession(session);
  const def = trainingConfig.sessions[session.type];
  if (!def) return "Tipo de sesión desconocido";
  const intensity = session.intensity ?? trainingConfig.schedule.defaultIntensity;
  if (!trainingConfig.intensities[intensity]) return "Intensidad desconocida";
  if (def.target === "none") {
    return session.target ? "Esta sesión no admite objetivo" : null;
  }
  if (!session.target) {
    return def.target === "required" ? "Elige un objetivo" : null;
  }
  if (!def.targetKinds.includes(session.target.kind)) {
    return "Objetivo no permitido para esta sesión";
  }
  const option = findOption(profile, session.type, session.target);
  if (!option) return "Objetivo desconocido";
  if (option.status === "locked") return option.reason ?? "Objetivo bloqueado";
  return null;
}

/**
 * Per-day rules: at most `slotsPerDay` sessions, and only rest on the
 * pre-fight day.
 */
export function validateDay(
  sessions: readonly TrainingSession[],
  opts: { preFight?: boolean } = {},
): string | null {
  if (sessions.length > trainingConfig.schedule.slotsPerDay) {
    return `Máximo ${trainingConfig.schedule.slotsPerDay} sesiones por día`;
  }
  if (opts.preFight && sessions.some((s) => s.type !== "descanso")) {
    return "El día previo a la pelea es solo descanso";
  }
  return null;
}

export type SessionReport = {
  type: SessionTypeId;
  target?: TrainingTarget;
  mode: "rest" | "train" | "learn" | "general";
  skillGains: Record<string, number>;
  statGains: Record<string, number>;
  aptitudeGains: Record<string, number>;
  comboSkillGain: number;
  learnProgress?: { key: string; value: number; required: number };
  learned?: TrainingTarget;
  /** Skill/stat points gained thanks to trainer and facility bonuses. */
  bonusExtra: number;
  /** Learning progress (in sessions) gained thanks to the bonuses. */
  bonusLearn: number;
  /** Gain multiplier from fatigue and the rested bonus (missing = 1). */
  fatigueMult?: number;
};

export type SessionResult =
  | { ok: true; profile: FighterProfile; report: SessionReport }
  | { ok: false; profile: FighterProfile; reason: string };

function emptyReport(
  type: SessionTypeId,
  target: TrainingTarget | undefined,
): SessionReport {
  return {
    type,
    ...(target ? { target } : {}),
    mode: "general",
    skillGains: {},
    statGains: {},
    aptitudeGains: {},
    comboSkillGain: 0,
    bonusExtra: 0,
    bonusLearn: 0,
  };
}

function aptitudeChannel(key: string): BonusChannel {
  if (trainingConfig.defenseAptitudes.includes(key)) return "defense";
  return key.startsWith("guard_") ? "guard" : "stance";
}

function addTo(map: Record<string, number>, key: string, amount: number) {
  map[key] = round4((map[key] ?? 0) + amount);
}

/**
 * Apply one session to a boxer. Pure: the input is never mutated. `bonus`
 * (see `resolveSessionBonus`) boosts the gains and the learning progress.
 */
export function applySession(
  input: FighterProfile,
  session: TrainingSession,
  bonus: SessionBonus = NO_BONUS,
  opts: { gainMult?: number } = {},
): SessionResult {
  session = normalizeTrainingSession(session);
  const reason = validateSession(input, session);
  if (reason) return { ok: false, profile: input, reason };

  const def = trainingConfig.sessions[session.type]!;
  const intensity = session.intensity ?? trainingConfig.schedule.defaultIntensity;
  const intensityMult = trainingConfig.intensities[intensity]!.gainMult;
  const bracket = ageBracket(input.age);
  const fatigueMult = opts.gainMult ?? 1;
  const skillMult = bracket.skillGainMult * intensityMult * fatigueMult;
  const statMult = bracket.statGainMult * intensityMult * fatigueMult;
  const target = session.target;

  const report = emptyReport(session.type, target);
  if (session.type === "descanso") report.mode = "rest";
  if (fatigueMult !== 1) report.fatigueMult = round4(fatigueMult);

  let profile = ensureTrainingFields(input);
  let skills = { ...profile.skills };
  const aptitudes = { ...profile.aptitudes };
  const baseStats = { ...profile.baseStats };
  let combosSkill = profile.combosSkill;
  const learningProgress = { ...profile.learningProgress };

  const boosted = (
    gain: (current: number, mult: number) => number,
    channel: BonusChannel,
    cur: number,
    mult: number,
  ): number => {
    const amount = gain(cur, mult * bonusGainMult(bonus, channel, cur));
    report.bonusExtra = round4(report.bonusExtra + amount - gain(cur, mult));
    return amount;
  };
  const gainMove = (id: string, weight: number, mult = skillMult) => {
    const cur = skills[id] ?? 0;
    const amount = boosted(skillGainAmount, "move", cur, weight * mult);
    if (amount <= 0) return;
    skills[id] = round4(cur + amount);
    addTo(report.skillGains, id, amount);
  };
  const gainAptitude = (key: string, weight: number) => {
    const cur = aptitudes[key] ?? 0;
    const amount = boosted(skillGainAmount, aptitudeChannel(key), cur, weight * skillMult);
    if (amount <= 0) return;
    aptitudes[key] = round4(cur + amount);
    addTo(report.aptitudeGains, key, amount);
  };
  const gainCombos = (weight: number) => {
    const amount = boosted(skillGainAmount, "combo", combosSkill, weight * skillMult);
    if (amount <= 0) return;
    combosSkill = round4(combosSkill + amount);
    report.comboSkillGain = round4(report.comboSkillGain + amount);
  };

  for (const [stat, weight] of Object.entries(def.stats ?? {})) {
    const key = stat as StatKey;
    const cur = baseStats[key];
    const amount = boosted(statGainAmount, "stat", cur, weight * statMult);
    if (amount <= 0) continue;
    baseStats[key] = round4(cur + amount);
    addTo(report.statGains, key, amount);
  }

  for (const [key, weight] of Object.entries(def.aptitudes ?? {})) {
    gainAptitude(key, weight);
  }
  if (def.guards) {
    for (const id of profile.learnedGuards) {
      gainAptitude(guardAptitudeKey(id), def.guards);
    }
  }

  if (def.spread) {
    for (const id of trainableMoveIds()) {
      if (hasMove(profile, id)) gainMove(id, def.spread.moves);
    }
    gainCombos(def.spread.combos);
    if (def.spread.stances > 0) {
      gainAptitude(stanceAptitudeKey("orthodox"), def.spread.stances);
    }
    for (const id of profile.learnedGuards) {
      gainAptitude(guardAptitudeKey(id), def.spread.guards);
    }
  }

  let learned: TrainingTarget | undefined;
  let learnedCombos = profile.learnedCombos;
  /** Postura congelada: siempre ortodoxa, sin aprendizaje. */
  const learnedStances = ["orthodox"];
  let learnedGuards = profile.learnedGuards;

  if (target) {
    const option = findOption(profile, session.type, target)!;
    if (option.status === "trainable") {
      report.mode = "train";
      const focus = def.focusMult;
      if (target.kind === "move") {
        gainMove(target.id, focus);
      } else if (target.kind === "combo") {
        gainCombos(focus);
        const combo = getCombo(target.id);
        for (const punch of new Set(combo?.punches ?? [])) {
          if (hasMove(profile, punch)) {
            gainMove(punch, focus * def.comboPunchMult);
          }
        }
      } else {
        gainAptitude(aptitudeKey(target.kind, target.id), focus);
      }
    } else {
      report.mode = "learn";
      const key = learningKey(target);
      const required = sessionsToLearn(target);
      const plain = def.learnProgress * bracket.learnMult * fatigueMult;
      const boostedProgress = plain * bonusLearnMult(bonus, target.kind);
      report.bonusLearn = round4(boostedProgress - plain);
      const value = round4((learningProgress[key] ?? 0) + boostedProgress);
      if (value >= required) {
        delete learningProgress[key];
        learned = target;
        report.learned = target;
      } else {
        learningProgress[key] = value;
        report.learnProgress = { key, value, required };
      }
    }
  }

  if (learned) {
    if (learned.kind === "move") {
      skills = {
        ...skills,
        [learned.id]: trainingConfig.initial.newMoveSkill,
      };
    } else if (learned.kind === "stance") {
      // Ignorado: postura congelada en orthodox (E1).
    } else if (learned.kind === "guard") {
      learnedGuards = [...learnedGuards, learned.id];
      aptitudes[guardAptitudeKey(learned.id)] =
        trainingConfig.initial.aptitudes.guard;
    }
  }

  profile = {
    ...profile,
    skills,
    aptitudes,
    baseStats,
    combosSkill,
    learningProgress,
    learnedStances,
    learnedGuards,
    learnedCombos,
  };

  if (learned?.kind === "combo") {
    const res = learnCombo(profile, learned.id);
    if (res.ok) {
      profile = res.profile;
      learnedCombos = profile.learnedCombos;
    } else {
      // Requirements slipped between validation and learning; keep progress.
      const key = learningKey(learned);
      profile = {
        ...profile,
        learningProgress: {
          ...profile.learningProgress,
          [key]: sessionsToLearn(learned),
        },
      };
      delete report.learned;
    }
  }

  return { ok: true, profile, report };
}

/* ------------------------------ run a plan ---------------------------- */

export type DayReport = {
  /** 1-based day index within the plan. */
  day: number;
  date?: string;
  preFight: boolean;
  sessions: SessionReport[];
  birthday?: number;
  /** Fatigue after the day's sessions, before the night's recovery. */
  fatigueAfterSessions?: number;
  /** True when the boxer got hurt this day (the rest of the plan is lost). */
  injured?: boolean;
};

/** Overtraining injury suffered during a plan. */
export type TrainingInjury = BoxerInjury & {
  /** Game date of the session that hurt him. */
  date: string;
  /** Session type that hurt him. */
  sessionType: string;
};

export type ValueChange = { from: number; to: number };

export type TrainingRunReport = {
  startDate?: string;
  endDate?: string;
  days: DayReport[];
  sessionsDone: number;
  skills: Record<string, ValueChange>;
  stats: Record<string, ValueChange>;
  aptitudes: Record<string, ValueChange>;
  combosSkill: ValueChange | null;
  learned: TrainingTarget[];
  /** Learning still in progress at the end of the plan. */
  inProgress: { key: string; value: number; required: number }[];
  birthdays: { day: number; age: number }[];
  ageBefore: number;
  ageAfter: number;
  /** Money the gym paid for the sessions (after any sponsor discount). */
  cost: number;
  costBreakdown: PlanCostBreakdown;
  bonus: RunBonusReport;
  /** Fatigue at the start and at the end of the plan. */
  fatigue?: ValueChange;
  /** Overtraining injury, if the plan caused one. */
  injury?: TrainingInjury;
  /** True when the day after the plan starts rested (+bonus on its 1st session). */
  rested?: boolean;
};

/** What trainer and facility bonuses added to a plan. */
export type RunBonusReport = {
  /** Sessions that had at least one bonus. */
  sessions: number;
  /** Skill/stat points gained thanks to the bonuses. */
  extraPoints: number;
  /** Learning progress (in sessions) gained thanks to the bonuses. */
  extraLearn: number;
  /** Labels of the trainers and facilities that contributed. */
  sources: string[];
};

export type RunPlanOptions = {
  /** ISO start date; required to resolve the pre-fight rest day. */
  startDate?: string;
  /** Dates of the boxer's scheduled fights. */
  fightDates?: readonly string[];
  /** Money available; paid sessions beyond it reject the plan. Omit = no limit. */
  budget?: number;
  /** Share of the paid sessions a sponsor covers. */
  discount?: CostDiscount | null;
  /** Trainers and facilities that boost the sessions (see `trainingBonusSources`). */
  bonuses?: readonly BonusSource[];
  /** Session types made free by owned implementos / facilities. */
  freeSessions?: ReadonlySet<string> | readonly string[];
  fatigue?: PlanFatigueOptions;
};

export type PlanFatigueOptions = {
  /** Seeds the overtraining injury roll; without it (or a start date) no roll. */
  boxerId?: string;
  /** Game date whose first training session gets the rested bonus. */
  restedOn?: string | null;
  /**
   * Recover at the end of the last day too (default true). The game store
   * passes false: it closes every boxer's day itself when the clock moves.
   */
  closeLastDay?: boolean;
};

export type RunPlanResult =
  | { ok: true; profile: FighterProfile; report: TrainingRunReport }
  | { ok: false; reason: string };

function diffMap(
  before: Record<string, number>,
  after: Record<string, number>,
): Record<string, ValueChange> {
  const out: Record<string, ValueChange> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const from = before[key] ?? 0;
    const to = after[key] ?? 0;
    if (Math.abs(to - from) > 1e-9) out[key] = { from, to };
  }
  return out;
}

/**
 * Run a multi-day agenda: sessions of each day are applied, then the day
 * passes (calendar: birthdays and age effects). All-or-nothing validation.
 */
export function runTrainingPlan(
  input: FighterProfile,
  days: readonly TrainingDay[],
  opts: RunPlanOptions = {},
): RunPlanResult {
  const fightDates = opts.fightDates ?? [];
  const start = opts.startDate;

  if (start && fightDates.length > 0) {
    const horizon = trainingHorizon(start, fightDates);
    if (horizon !== null && days.length > horizon) {
      return { ok: false, reason: "La agenda pasa de la fecha de la pelea" };
    }
  }

  const costBreakdown = planCostBreakdown(
    days,
    opts.discount ?? null,
    opts.freeSessions,
  );
  const cost = costBreakdown.net;
  if (opts.budget !== undefined && cost > opts.budget) {
    return {
      ok: false,
      reason: `Dinero insuficiente: la agenda cuesta ${cost} y tienes ${Math.max(0, Math.floor(opts.budget))}`,
    };
  }

  const preFlags = days.map((_, i) =>
    start ? isPreFightDay(addDays(start, i), fightDates) : false,
  );

  // Dry run on a scratch copy so nothing is returned on a late failure.
  let profile = ensureTrainingFields(input);
  const before = profile;
  const fatigueOpts = opts.fatigue ?? {};
  const closeLastDay = fatigueOpts.closeLastDay ?? true;
  let fatigue = clampFatigue(profile.fatigue);
  const fatigueStart = fatigue;
  let restedToday = false;
  let injury: TrainingInjury | undefined;
  let rested = false;
  const dayReports: DayReport[] = [];
  const learned: TrainingTarget[] = [];
  const birthdays: { day: number; age: number }[] = [];
  let sessionsDone = 0;
  const bonusSources = opts.bonuses ?? [];
  const bonusByType = new Map<string, SessionBonus>();
  const bonusFor = (type: string): SessionBonus => {
    let b = bonusByType.get(type);
    if (!b) {
      b = resolveSessionBonus(bonusSources, type);
      bonusByType.set(type, b);
    }
    return b;
  };
  const bonusReport: RunBonusReport = {
    sessions: 0,
    extraPoints: 0,
    extraLearn: 0,
    sources: [],
  };

  for (let i = 0; i < days.length; i++) {
    const day = days[i]!;
    const dayError = validateDay(day.sessions, { preFight: preFlags[i]! });
    if (dayError) return { ok: false, reason: `Día ${i + 1}: ${dayError}` };
    const reports: SessionReport[] = [];
    const date = start ? addDays(start, i) : undefined;
    if (i === 0 && date && fatigueOpts.restedOn === date) restedToday = true;
    let trainedIndex = 0;
    const doneTypes: string[] = [];
    let injuredToday = false;
    for (const [slot, session] of day.sessions.entries()) {
      if (injury) {
        // Validate the rest of the plan, but a hurt boxer no longer trains.
        const reason = validateSession(profile, normalizeTrainingSession(session));
        if (reason) return { ok: false, reason: `Día ${i + 1}: ${reason}` };
        continue;
      }
      const training = session.type !== "descanso";
      const gainMult = training
        ? fatigueGainMult(fatigue) *
          (restedToday && trainedIndex === 0 ? fatigueConfig.gain.restedBonus : 1)
        : 1;
      const sessionBonus = bonusFor(session.type);
      const res = applySession(profile, session, sessionBonus, { gainMult });
      if (!res.ok) return { ok: false, reason: `Día ${i + 1}: ${res.reason}` };
      profile = res.profile;
      doneTypes.push(session.type);
      if (training) {
        const hurt =
          !!date &&
          !!fatigueOpts.boxerId &&
          rollsInjury(fatigue, session.type, {
            boxerId: fatigueOpts.boxerId,
            date,
            slot,
          });
        fatigue = clampFatigue(fatigue + sessionLoad(session.type, trainedIndex));
        trainedIndex += 1;
        if (hurt && date) {
          const inj = fatigueConfig.injury;
          injury = {
            severity: inj.severity,
            untilDate: addDays(date, inj.days),
            source: inj.source,
            date,
            sessionType: session.type,
          };
          injuredToday = true;
        }
      }
      if (sessionBonus.sources.length > 0 && session.type !== "descanso") {
        bonusReport.sessions += 1;
        bonusReport.extraPoints += res.report.bonusExtra;
        bonusReport.extraLearn += res.report.bonusLearn;
        for (const src of sessionBonus.sources) {
          if (!bonusReport.sources.includes(src.label)) {
            bonusReport.sources.push(src.label);
          }
        }
      }
      reports.push(res.report);
      if (session.type !== "descanso") sessionsDone += 1;
      if (res.report.learned) learned.push(res.report.learned);
    }
    const fatigueAfterSessions = fatigue;
    if (i < days.length - 1 || closeLastDay) {
      const closed = closeFatigueDay(fatigue, doneTypes, {
        vitalidad: profile.baseStats.vitalidad,
        ageBracketId: ageBracket(profile.age).id,
      });
      fatigue = closed.fatigue;
      rested = closed.rested;
    } else {
      rested = false;
    }
    restedToday = rested;
    const adv = advanceCareerDays(profile, 1);
    profile = adv.profile;
    const birthday = adv.birthdays[0];
    if (birthday) birthdays.push({ day: i + 1, age: birthday.age });
    dayReports.push({
      day: i + 1,
      ...(date ? { date } : {}),
      preFight: preFlags[i]!,
      sessions: reports,
      ...(birthday ? { birthday: birthday.age } : {}),
      fatigueAfterSessions,
      ...(injuredToday ? { injured: true } : {}),
    });
  }
  profile = { ...profile, fatigue };

  const inProgress = Object.entries(profile.learningProgress)
    .map(([key, value]) => {
      const [kind, id] = key.split(":") as [TrainingTargetKind, string];
      return { key, value, required: sessionsToLearn({ kind, id }) };
    })
    .filter((p) => p.value > (before.learningProgress[p.key] ?? 0));

  const report: TrainingRunReport = {
    ...(start ? { startDate: start, endDate: addDays(start, days.length) } : {}),
    days: dayReports,
    sessionsDone,
    skills: diffMap(before.skills, profile.skills),
    stats: diffMap(
      before.baseStats as unknown as Record<string, number>,
      profile.baseStats as unknown as Record<string, number>,
    ),
    aptitudes: diffMap(before.aptitudes, profile.aptitudes),
    combosSkill:
      Math.abs(profile.combosSkill - before.combosSkill) > 1e-9
        ? { from: before.combosSkill, to: profile.combosSkill }
        : null,
    learned,
    inProgress,
    birthdays,
    ageBefore: before.age,
    ageAfter: profile.age,
    cost,
    costBreakdown,
    bonus: {
      ...bonusReport,
      extraPoints: round4(bonusReport.extraPoints),
      extraLearn: round4(bonusReport.extraLearn),
    },
    fatigue: { from: fatigueStart, to: fatigue },
    ...(injury ? { injury } : {}),
    ...(rested ? { rested } : {}),
  };
  return { ok: true, profile, report };
}
