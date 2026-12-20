import { describe, expect, it } from "vitest";
import { eventNeedsWeighIn, fightEntryPath } from "../src/data/eventFlow";
import type { ManagerEvent } from "../src/data/types";

function event(extra: Partial<ManagerEvent>): ManagerEvent {
  return {
    id: "ev-1",
    date: "2026-03-02",
    time: "21:00",
    eventType: "ranking",
    rounds: 5,
    boxerId: "b1",
    rivalId: "r1",
    status: "scheduled",
    createdAt: "2026-03-02T00:00:00.000Z",
    weightLimit: { classId: "welter", rule: "fine" },
    ...extra,
  };
}

describe("pesaje según el tipo de pelea", () => {
  it("la velada diaria entra a la pelea aunque quede un límite viejo", () => {
    const daily = event({
      specialEventId: "evento_diario",
      eventType: "friendly",
      rounds: 3,
    });
    expect(eventNeedsWeighIn(daily)).toBe(false);
    expect(fightEntryPath(daily)).toBe("/evento/ev-1/pelea");
  });

  it("ranking y torneos siguen pidiendo el pesaje", () => {
    const ranking = event({});
    expect(eventNeedsWeighIn(ranking)).toBe(true);
    expect(fightEntryPath(ranking)).toBe("/evento/ev-1/pesaje");

    const tournament = event({
      eventType: "friendly",
      specialEventId: "torneo_novatos",
      weightLimit: { classId: "ligero", rule: "strict" },
    });
    expect(fightEntryPath(tournament)).toBe("/evento/ev-1/pesaje");
  });
});
