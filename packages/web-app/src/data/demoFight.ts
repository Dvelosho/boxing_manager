import type { GameEvent } from "@boxing-manager/sim-core/types";
import { DEMO_TICKS_PER_ROUND } from "../config/fightTiming";

function demoRound(round: number, tickBase: number): GameEvent[] {
  const t = (offset: number) => tickBase + offset;
  return [
    {
      type: "round_start",
      tick: t(0),
      target: "match",
      data: { round },
      highlight: "phase",
      category: "phase",
    },
    {
      type: "punch_landed",
      tick: t(40),
      target: "fighter2",
      data: { action: "Jab", damage: 8 },
      highlight: "none",
      category: "combat",
    },
    {
      type: "punch_blocked",
      tick: t(80),
      target: "fighter1",
      data: {},
      highlight: "none",
      category: "combat",
    },
    {
      type: "punch_landed",
      tick: t(120),
      target: "fighter2",
      data: { action: "Cross", damage: 18 },
      highlight: "major",
      category: "combat",
    },
    {
      type: "COUNTER_HIT",
      tick: t(160),
      target: "fighter1",
      data: {},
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
