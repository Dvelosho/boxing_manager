import { describe, expect, it } from "vitest";
import { EventLog } from "../src/eventLog.js";
import { Phase } from "../src/phase.js";
import type { GameEvent } from "../src/types.js";

function ev(partial: Partial<GameEvent> & Pick<GameEvent, "type" | "tick" | "target">): GameEvent {
  return {
    highlight: "none",
    category: "combat",
    data: {},
    ...partial,
  };
}

describe("EventLog", () => {
  it("filters by highlight, category, phase and critical moments", () => {
    const log = new EventLog();
    log.push(
      ev({
        type: "phase_event",
        tick: 10,
        target: "a",
        highlight: "phase",
        category: "phase",
        phase: Phase.INITIAL,
        data: { eventId: "JAB_TANTEO" },
      }),
    );
    log.push(
      ev({
        type: "KNOCKDOWN",
        tick: 100,
        target: "b",
        highlight: "critical",
        category: "knockdown",
        phase: Phase.MIDDLE,
        data: { eventId: "KNOCKDOWN_HARD" },
      }),
    );
    log.push(
      ev({
        type: "getup",
        tick: 110,
        target: "b",
        highlight: "epic",
        category: "getup",
        phase: Phase.MIDDLE,
        data: { eventId: "GETUP_HEROIC" },
      }),
    );
    log.push(
      ev({
        type: "punch_landed",
        tick: 50,
        target: "b",
        phase: Phase.MIDDLE,
      }),
    );

    expect(log.getByHighlight("phase")).toHaveLength(1);
    expect(log.getByHighlight("critical")).toHaveLength(1);
    expect(log.getByCategory("knockdown")).toHaveLength(1);
    expect(log.getByCategory("getup")).toHaveLength(1);
    expect(log.getByPhase(Phase.INITIAL)).toHaveLength(1);
    expect(log.getByPhase(Phase.MIDDLE)).toHaveLength(3);

    const critical = log.getCriticalMoments();
    expect(critical.map((e) => e.type).sort()).toEqual(
      ["KNOCKDOWN", "getup"].sort(),
    );

    const json = log.toJSON();
    expect(json).toHaveLength(4);
    expect(json[1]?.data.eventId).toBe("KNOCKDOWN_HARD");
  });
});
