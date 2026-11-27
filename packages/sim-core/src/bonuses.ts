/**
 * Training bonuses from trainers and facilities.
 *
 * A bonus is a fraction added to the gain of a training session (0.1 = +10%).
 * It is scaled by a curve over the current skill: skills above 60 get a bigger
 * share than skills in the 40–60 stretch, which compensates the decreasing
 * returns of `skillGainAmount` / `statGainAmount`. Totals are capped.
 *
 * Pure and deterministic; every number lives in data/bonuses.json, the
 * sources in data/trainers.json and data/facilities.json.
 */

import { z } from "zod";
import bonusesJson from "../data/bonuses.json" with { type: "json" };

export const BONUS_CHANNELS = [
  "move",
  "combo",
  "stance",
  "guard",
  "defense",
  "stat",
] as const;
export type BonusChannel = (typeof BONUS_CHANNELS)[number];

/** Channels that can be learned (defense and stats cannot). */
export type LearnChannel = Exclude<BonusChannel, "defense" | "stat">;
const LEARN_CHANNELS: readonly BonusChannel[] = [
  "move",
  "combo",
  "stance",
  "guard",
];

export const BonusRuleSchema = z.object({
  /** Session types it applies to; omitted = every session. */
  sessions: z.array(z.string()).optional(),
  /** What it improves; omitted = every channel. */
  channels: z.array(z.enum(BONUS_CHANNELS)).optional(),
  /** Extra gain per session (0.1 = +10%). */
  gain: z.number().nonnegative().default(0),
  /** Extra learning progress per session (0.1 = +10%). */
  learn: z.number().nonnegative().default(0),
});
export type BonusRule = z.infer<typeof BonusRuleSchema>;

const BonusesConfigSchema = z
  .object({
    version: z.string(),
    curve: z
      .array(
        z.object({
          skill: z.number().nonnegative(),
          weight: z.number().nonnegative(),
        }),
      )
      .min(1),
    caps: z.object({
      gain: z.number().nonnegative(),
      learn: z.number().nonnegative(),
    }),
  })
  .superRefine((cfg, ctx) => {
    cfg.curve.forEach((p, i) => {
      if (i > 0 && p.skill <= cfg.curve[i - 1]!.skill) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "curve debe estar ordenada por skill creciente",
        });
      }
    });
  });

export type BonusesConfig = z.infer<typeof BonusesConfigSchema>;
export const bonusesConfig: BonusesConfig =
  BonusesConfigSchema.parse(bonusesJson);

/** A trainer or facility seen as a bonus provider. */
export type BonusSource = {
  id: string;
  label: string;
  rules: readonly BonusRule[];
};

/** Bonuses that apply to one session type, already summed and capped. */
export type SessionBonus = {
  gain: Partial<Record<BonusChannel, number>>;
  learn: Partial<Record<BonusChannel, number>>;
  /** Sources that contribute something to this session. */
  sources: { id: string; label: string }[];
};

export const NO_BONUS: SessionBonus = { gain: {}, learn: {}, sources: [] };

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/**
 * Share of a bonus that applies at `skill`: lower in the early stretch and
 * higher from 60 up, interpolated between the curve points.
 */
export function bonusWeight(skill: number): number {
  const { curve } = bonusesConfig;
  const first = curve[0]!;
  if (skill <= first.skill) return first.weight;
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]!;
    const b = curve[i]!;
    if (skill <= b.skill) {
      const t = (skill - a.skill) / (b.skill - a.skill);
      return a.weight + (b.weight - a.weight) * t;
    }
  }
  return curve[curve.length - 1]!.weight;
}

/**
 * Sum and cap what `sources` give to a session type. Each channel is capped
 * on its own, so a physical trainer never boosts striking.
 */
export function resolveSessionBonus(
  sources: readonly BonusSource[],
  sessionType: string,
): SessionBonus {
  const gain: Partial<Record<BonusChannel, number>> = {};
  const learn: Partial<Record<BonusChannel, number>> = {};
  const used: { id: string; label: string }[] = [];
  for (const source of sources) {
    let contributes = false;
    for (const rule of source.rules) {
      if (rule.sessions && !rule.sessions.includes(sessionType)) continue;
      const channels = rule.channels ?? BONUS_CHANNELS;
      for (const ch of channels) {
        if (rule.gain > 0) {
          gain[ch] = (gain[ch] ?? 0) + rule.gain;
          contributes = true;
        }
        if (rule.learn > 0 && LEARN_CHANNELS.includes(ch)) {
          learn[ch] = (learn[ch] ?? 0) + rule.learn;
          contributes = true;
        }
      }
    }
    if (contributes) used.push({ id: source.id, label: source.label });
  }
  const { caps } = bonusesConfig;
  for (const ch of BONUS_CHANNELS) {
    if (gain[ch] !== undefined) gain[ch] = round4(Math.min(caps.gain, gain[ch]!));
    if (learn[ch] !== undefined) {
      learn[ch] = round4(Math.min(caps.learn, learn[ch]!));
    }
  }
  return { gain, learn, sources: used };
}

/** Gain multiplier for `channel` when the current skill/stat is `current`. */
export function bonusGainMult(
  bonus: SessionBonus,
  channel: BonusChannel,
  current: number,
): number {
  const g = bonus.gain[channel] ?? 0;
  return g > 0 ? 1 + g * bonusWeight(current) : 1;
}

/** Learning-progress multiplier for a learnable target kind. */
export function bonusLearnMult(
  bonus: SessionBonus,
  channel: LearnChannel,
): number {
  return 1 + (bonus.learn[channel] ?? 0);
}

export function hasBonus(bonus: SessionBonus): boolean {
  return bonus.sources.length > 0;
}
