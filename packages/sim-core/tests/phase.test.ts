import { describe, expect, it } from "vitest";
import {
  getPhase,
  getPhaseModifiers,
  isInClosingSeconds,
  Phase,
} from "../src/phase.js";

describe("getPhase", () => {
  it("maps ticks 0,49 → INITIAL", () => {
    expect(getPhase(0)).toBe(Phase.INITIAL);
    expect(getPhase(49)).toBe(Phase.INITIAL);
  });

  it("maps ticks 50,249 → MIDDLE", () => {
    expect(getPhase(50)).toBe(Phase.MIDDLE);
    expect(getPhase(249)).toBe(Phase.MIDDLE);
  });

  it("maps ticks 250,299 → FINAL", () => {
    expect(getPhase(250)).toBe(Phase.FINAL);
    expect(getPhase(299)).toBe(Phase.FINAL);
  });
});

describe("getPhaseModifiers", () => {
  it("INITIAL has +15% aggression", () => {
    const mods = getPhaseModifiers(Phase.INITIAL);
    expect(mods.aggressionBonus).toBeCloseTo(0.15);
    expect(mods.energyCostMod).toBeCloseTo(1.1);
    expect(mods.preferredActions).toEqual(["jab", "directo", "uppercut"]);
  });

  it("FINAL prefers gancho/uppercut/directo", () => {
    const mods = getPhaseModifiers(Phase.FINAL);
    expect(mods.aggressionBonus).toBeCloseTo(0.2);
    expect(mods.preferredActions).toContain("gancho");
    expect(mods.preferredActions).toContain("uppercut");
  });
});

describe("isInClosingSeconds", () => {
  it("is true for tick >= 250", () => {
    expect(isInClosingSeconds(249)).toBe(false);
    expect(isInClosingSeconds(250)).toBe(true);
    expect(isInClosingSeconds(299)).toBe(true);
  });
});
