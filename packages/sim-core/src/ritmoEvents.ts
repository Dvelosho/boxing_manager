import { z } from "zod";
import { loadJson } from "./catalog.js";
import type { RNG } from "./rng.js";
import { GameEventHighlightSchema, type FighterState, type GameEvent } from "./types.js";

const RitmoEventDefSchema = z.object({
  id: z.string().min(1),
  highlight: GameEventHighlightSchema,
  condition: z.string().min(1),
  weight: z.number().nonnegative(),
  cooldownTicks: z.number().int().nonnegative(),
  templates: z.array(z.string().min(1)).min(1),
});
export type RitmoEventDef = z.infer<typeof RitmoEventDefSchema>;

export const RitmoEventsFileSchema = z.object({
  version: z.string(),
  events: z.record(z.string(), RitmoEventDefSchema),
});
export type RitmoEventsConfig = z.infer<typeof RitmoEventsFileSchema>;

const defaultConfig: RitmoEventsConfig = RitmoEventsFileSchema.parse(
  loadJson("../data/ritmoEvents.json", import.meta.url),
);

export type RitmoEventContext = {
  tick: number;
  fighter: FighterState;
  consecutiveHits?: number;
  knockdownReceived?: boolean;
};

export type AppliedRitmoEvent = {
  event: RitmoEventDef;
  message: string;
  gameEvent: GameEvent;
};

function cmp(left: number, op: string, right: number): boolean {
  switch (op) {
    case "<":
      return left < right;
    case ">":
      return left > right;
    case "<=":
      return left <= right;
    case ">=":
      return left >= right;
    case "==":
      return Math.abs(left - right) < 1e-9;
    default:
      return false;
  }
}

/**
 * Evaluate a ritmo event condition string.
 * Supports: ritmo / consecutiveHits comparisons, knockdownReceived, && / ||.
 */
export function evaluateRitmoCondition(
  condition: string,
  ctx: RitmoEventContext,
): boolean {
  const c = condition.trim();
  if (c === "true") return true;
  if (c === "false" || c === "never") return false;

  if (c.includes("||")) {
    return c.split("||").some((part) => evaluateRitmoCondition(part.trim(), ctx));
  }
  if (c.includes("&&")) {
    return c
      .split("&&")
      .every((part) => evaluateRitmoCondition(part.trim(), ctx));
  }

  const e = c.trim();
  if (e === "knockdownReceived") return Boolean(ctx.knockdownReceived);
  if (e === "!knockdownReceived") return !ctx.knockdownReceived;

  let m = e.match(/^(ritmo|consecutiveHits)\s*(<|>|<=|>=|==)\s*([0-9.]+)$/);
  if (m) {
    const left =
      m[1] === "ritmo" ? ctx.fighter.ritmo : (ctx.consecutiveHits ?? 0);
    return cmp(left, m[2]!, Number(m[3]));
  }

  return false;
}

function pickTemplate(templates: string[], rng: RNG): string {
  const idx = Math.floor(rng.next() * templates.length);
  return templates[Math.min(idx, templates.length - 1)]!;
}

/**
 * Ritmo narrative pool — evaluated every tick, independent of round phase.
 */
export class RitmoEventEngine {
  readonly rng: RNG;
  readonly config: RitmoEventsConfig;
  /** eventId → last fired tick */
  private readonly lastFired = new Map<string, number>();

  constructor(rng: RNG, config: RitmoEventsConfig = defaultConfig) {
    this.rng = rng;
    this.config = RitmoEventsFileSchema.parse(config);
  }

  listEvents(): RitmoEventDef[] {
    return Object.values(this.config.events);
  }

  /**
   * Roll a weighted ritmo event for this fighter/tick.
   * Returns null when nothing eligible fires.
   */
  rollRitmoEvent(context: RitmoEventContext): AppliedRitmoEvent | null {
    const eligible: RitmoEventDef[] = [];
    for (const ev of this.listEvents()) {
      const last = this.lastFired.get(ev.id);
      if (
        last !== undefined &&
        ev.cooldownTicks > 0 &&
        context.tick - last < ev.cooldownTicks
      ) {
        continue;
      }
      if (evaluateRitmoCondition(ev.condition, context)) {
        eligible.push(ev);
      }
    }
    if (eligible.length === 0) return null;

    const totalWeight = eligible.reduce((s, e) => s + e.weight, 0);
    if (totalWeight <= 0) return null;

    // Weight gate: each tick only fires if rng < totalWeight (caps spam when weight < 1)
    if (this.rng.next() >= Math.min(1, totalWeight)) {
      return null;
    }

    let roll = this.rng.next() * totalWeight;
    let chosen = eligible[eligible.length - 1]!;
    for (const ev of eligible) {
      roll -= ev.weight;
      if (roll <= 0) {
        chosen = ev;
        break;
      }
    }

    this.lastFired.set(chosen.id, context.tick);
    const template = pickTemplate(chosen.templates, this.rng);
    const message = template.replaceAll("{fighter}", context.fighter.id);
    const gameEvent: GameEvent = {
      type: "ritmo_event",
      tick: context.tick,
      target: context.fighter.id,
      highlight: chosen.highlight,
      category: "combat",
      data: {
        eventId: chosen.id,
        message,
      },
    };

    return { event: chosen, message, gameEvent };
  }
}
