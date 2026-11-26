import type { GameEvent } from "@boxing-manager/sim-core/types";
import { DEMO_TICKS_PER_ROUND } from "../config/fightTiming";

/** `data.ritmo` snapshot after the event (sim-core shape: id → ritmo). */
const r = (fighter1: number, fighter2: number) => ({ fighter1, fighter2 });

/**
 * Ritmo below follows sim-core rules (data/ritmoCombos.json): hit +1, evade +1,
 * guard hit +2, streak +1/+2/+3; receiving face −3, guard −1; combo costs ritmo.
 */
function demoRound(round: number, tickBase: number): GameEvent[] {
  const t = (offset: number) => tickBase + offset;
  return [
    {
      type: "round_start",
      tick: t(0),
      target: "match",
      data: { round, ritmoMax: 12 },
      highlight: "phase",
      category: "phase",
    },
    {
      type: "punch_landed",
      tick: t(40),
      target: "fighter2",
      data: { action: "Jab", damage: 8, attackerId: "fighter1", ritmo: r(1, 0) },
      highlight: "none",
      category: "combat",
    },
    {
      type: "punch_missed",
      tick: t(60),
      target: "fighter1",
      data: { attackerId: "fighter2", evaded: true, ritmo: r(3, 0) },
      highlight: "none",
      category: "combat",
    },
    {
      type: "punch_blocked",
      tick: t(80),
      target: "fighter1",
      data: { attackerId: "fighter2", ritmo: r(2, 2) },
      highlight: "none",
      category: "combat",
    },
    {
      type: "punch_landed",
      tick: t(100),
      target: "fighter2",
      data: { action: "Jab", damage: 7, attackerId: "fighter1", ritmo: r(3, 0) },
      highlight: "none",
      category: "combat",
    },
    {
      type: "punch_landed",
      tick: t(110),
      target: "fighter2",
      data: { action: "Cross", damage: 12, attackerId: "fighter1", ritmo: r(5, 0) },
      highlight: "none",
      category: "combat",
    },
    {
      type: "combo",
      tick: t(120),
      target: "fighter1",
      data: {
        comboId: "jab_cross",
        name: "Uno-dos",
        punches: ["jab", "cross"],
        ritmoCost: 4,
        attackerId: "fighter1",
        defenderId: "fighter2",
        ritmo: r(1, 0),
      },
      highlight: "major",
      category: "combat",
    },
    {
      type: "punch_landed",
      tick: t(121),
      target: "fighter2",
      data: {
        action: "Jab",
        damage: 9,
        attackerId: "fighter1",
        comboId: "jab_cross",
        comboStep: 0,
        ritmo: r(4, 0),
      },
      highlight: "none",
      category: "combat",
    },
    {
      type: "punch_landed",
      tick: t(135),
      target: "fighter2",
      data: {
        action: "Cross",
        damage: 18,
        attackerId: "fighter1",
        comboId: "jab_cross",
        comboStep: 1,
        ritmo: r(7, 0),
      },
      highlight: "major",
      category: "combat",
    },
    {
      type: "COUNTER_HIT",
      tick: t(160),
      target: "fighter1",
      data: { attackerId: "fighter2", ritmo: r(4, 1) },
      highlight: "critical",
      category: "combat",
    },
    ...(round === 1
      ? ([
          {
            type: "KNOCKDOWN",
            tick: t(200),
            target: "fighter2",
            data: {},
            highlight: "knockdown",
            category: "knockdown",
          },
          {
            type: "getup",
            tick: t(240),
            target: "fighter2",
            data: { success: true },
            highlight: "getup",
            category: "getup",
          },
        ] as GameEvent[])
      : []),
    {
      type: "round_end",
      tick: t(DEMO_TICKS_PER_ROUND),
      target: "match",
      data: { round },
      highlight: "phase",
      category: "phase",
    },
  ];
}

/** Demo event log until live sim wiring lands: one block per event round. */
export function buildDemoEvents(rounds: number): GameEvent[] {
  const total = Math.max(1, Math.floor(rounds));
  const events: GameEvent[] = [];
  for (let r = 1; r <= total; r++) {
    events.push(...demoRound(r, (r - 1) * (DEMO_TICKS_PER_ROUND + 1)));
  }
  events.push({
    type: "match_end",
    tick: total * (DEMO_TICKS_PER_ROUND + 1),
    target: "match",
    data: {},
    highlight: "phase",
    category: "phase",
  });
  return events;
}
