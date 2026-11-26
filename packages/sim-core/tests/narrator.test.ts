import { describe, expect, it } from "vitest";
import {
  buildNarratorFeed,
  summarizeWindow,
} from "../src/narrator.js";
import type { GameEvent } from "../src/types.js";

function landed(
  tick: number,
  attackerId: string,
  defenderId: string,
  actionId: string,
): GameEvent {
  return {
    type: "punch_landed",
    tick,
    target: defenderId,
    highlight: "none",
    category: "combat",
    data: { attackerId, actionId, damage: 5 },
  };
}

function missed(
  tick: number,
  attackerId: string,
  defenderId: string,
  actionId: string,
): GameEvent {
  return {
    type: "punch_missed",
    tick,
    target: defenderId,
    highlight: "none",
    category: "combat",
    data: { attackerId, actionId },
  };
}

describe("summarizeWindow", () => {
  it("aggregates hits and misses into Spanish narrator copy", () => {
    const events: GameEvent[] = [
      landed(1, "alpha", "bravo", "jab"),
      landed(2, "alpha", "bravo", "jab"),
      landed(3, "alpha", "bravo", "directo"),
      missed(4, "alpha", "bravo", "gancho"),
    ];
    const summary = summarizeWindow(events, 1, 10, {
      names: { alpha: "Ríos", bravo: "Mora" },
    });
    expect(summary).not.toBeNull();
    expect(summary!.immediate).toBe(false);
    expect(summary!.text).toMatch(/Ríos/);
    expect(summary!.text).toMatch(/jab/);
    expect(summary!.text).toMatch(/directo/);
    expect(summary!.text.toLowerCase()).toMatch(/falla|pero/);
  });

  it("mentions a combo by name", () => {
    const combo: GameEvent = {
      type: "combo",
      tick: 1,
      target: "alpha",
      highlight: "major",
      category: "combat",
      data: { attackerId: "alpha", comboId: "jab_cross", name: "Uno-dos" },
    };
    const events = [combo, landed(1, "alpha", "bravo", "jab"), landed(2, "alpha", "bravo", "cross")];
    const s = summarizeWindow(events, 0, 9, { names: { alpha: "Rocky" } });
    expect(s?.text).toContain("Rocky lanza la combinación «Uno-dos»");
    expect(s?.highlight).toBe("major");
    const feed = buildNarratorFeed(events);
    expect(feed.some((f) => f.text.includes("«Uno-dos»"))).toBe(true);
  });

  it("is deterministic for the same inputs", () => {
    const events: GameEvent[] = [
      landed(0, "a", "b", "jab"),
      landed(1, "a", "b", "jab"),
      missed(2, "b", "a", "directo"),
    ];
    const a = summarizeWindow(events, 0, 9, { names: { a: "A", b: "B" } });
    const b = summarizeWindow(events, 0, 9, { names: { a: "A", b: "B" } });
    expect(a).toEqual(b);
  });

  it("surfaces knockdown immediately with highlight", () => {
    const events: GameEvent[] = [
      landed(5, "a", "b", "gancho"),
      {
        type: "KNOCKDOWN",
        tick: 6,
        target: "b",
        highlight: "critical",
        category: "knockdown",
        data: {
          message: "¡Mora cae ante el gancho de Ríos!",
          attackerId: "a",
          eventId: "KNOCKDOWN_CLEAN",
        },
      },
    ];
    const summary = summarizeWindow(events, 0, 10, {
      names: { a: "Ríos", b: "Mora" },
    });
    expect(summary?.immediate).toBe(true);
    expect(summary?.text).toContain("Mora cae");
    expect(summary?.highlight).toBe("critical");
  });
});

describe("buildNarratorFeed", () => {
  it("emits one summary about every 10 ticks and flushes criticals now", () => {
    const events: GameEvent[] = [];
    for (let t = 0; t < 25; t++) {
      events.push(
        t % 3 === 0
          ? missed(t, "a", "b", "jab")
          : landed(t, "a", "b", t % 2 === 0 ? "jab" : "directo"),
      );
    }
    events.push({
      type: "KNOCKDOWN",
      tick: 26,
      target: "b",
      highlight: "major",
      category: "knockdown",
      data: {
        message: "¡Knockdown de B!",
        attackerId: "a",
      },
    });
    events.push(landed(30, "a", "b", "jab"));
    events.push({
      type: "getup",
      tick: 31,
      target: "b",
      highlight: "major",
      category: "getup",
      data: {
        message: "B se levanta con firmeza",
        getupType: "EASY",
        eventId: "GETUP_EASY",
      },
    });

    const feed = buildNarratorFeed(events, {
      windowTicks: 10,
      names: { a: "A", b: "B" },
    });

    expect(feed.length).toBeGreaterThanOrEqual(3);
    const criticals = feed.filter((s) => s.immediate);
    expect(criticals.some((s) => s.text.includes("Knockdown"))).toBe(true);
    expect(criticals.some((s) => s.text.includes("levanta"))).toBe(true);
    // Combat windows should not dump every tick
    const combat = feed.filter((s) => !s.immediate);
    expect(combat.length).toBeLessThan(events.length / 2);
    expect(combat.every((s) => s.text.length > 0)).toBe(true);
  });
});
