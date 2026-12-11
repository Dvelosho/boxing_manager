import { describe, expect, it } from "vitest";
import {
  canFight,
  FIGHT_COOLDOWN_DAYS,
  fightAvailableDate,
  fightRestBlock,
  fightRestDaysLeft,
  fightRestMessage,
  fightSpacingConflict,
} from "../src/fightCooldown.js";

describe("fight cooldown", () => {
  it("rests 3 game days", () => {
    expect(FIGHT_COOLDOWN_DAYS).toBe(3);
  });

  it("never fought → no cooldown", () => {
    expect(canFight({}, "2026-06-01")).toBe(true);
    expect(canFight({ lastBoutDate: null }, "2026-06-01")).toBe(true);
    expect(fightAvailableDate({})).toBeNull();
    expect(fightRestBlock({}, "2026-06-01")).toBeNull();
  });

  it("counts days left until lastBout + 3", () => {
    const b = { lastBoutDate: "2026-06-01" };
    expect(fightAvailableDate(b)).toBe("2026-06-04");
    expect(fightRestDaysLeft(b, "2026-06-01")).toBe(3);
    expect(fightRestDaysLeft(b, "2026-06-03")).toBe(1);
    expect(canFight(b, "2026-06-03")).toBe(false);
    expect(canFight(b, "2026-06-04")).toBe(true);
    expect(canFight(b, "2026-06-10")).toBe(true);
  });

  it("is configurable for a future server", () => {
    expect(canFight({ lastBoutDate: "2026-06-01" }, "2026-06-02", 1)).toBe(true);
  });

  it("messages in neutral Spanish", () => {
    expect(fightRestMessage(1)).toBe("Descansa 1 día más");
    expect(fightRestMessage(2)).toBe("Descansa 2 días más");
    expect(fightRestBlock({ lastBoutDate: "2026-06-01" }, "2026-06-02")).toBe(
      "Descansa 2 días más (disponible el 2026-06-04).",
    );
  });

  it("detects fights closer than the cooldown", () => {
    expect(fightSpacingConflict("2026-06-10", ["2026-06-08"])).toBe("2026-06-08");
    expect(fightSpacingConflict("2026-06-10", ["2026-06-12"])).toBe("2026-06-12");
    expect(fightSpacingConflict("2026-06-10", ["2026-06-07", "2026-06-13"])).toBeNull();
  });
});
