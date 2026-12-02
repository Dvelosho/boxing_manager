import { describe, expect, it } from "vitest";
import {
  canPlaceActionInSlot,
  duplicateSlotActionIds,
  planHasUniqueSlots,
} from "../src/preparation.js";
import type { RoundPlan } from "../src/types.js";

const base: RoundPlan = {
  postura: "orthodox",
  guardia: "alta",
  slot1: "jab",
  slot2: "jab_fuerte",
  slot3: "esquiva",
  slot4: null,
  slot5: null,
  slot6: null,
  slot7: null,
};

describe("plan slot uniqueness", () => {
  it("allows jab and jab_fuerte together", () => {
    expect(planHasUniqueSlots(base)).toBe(true);
    expect(duplicateSlotActionIds(base)).toEqual([]);
  });

  it("detects duplicate action ids", () => {
    const dup = { ...base, slot4: "jab" };
    expect(planHasUniqueSlots(dup)).toBe(false);
    expect(duplicateSlotActionIds(dup)).toEqual(["jab"]);
  });

  it("canPlaceActionInSlot blocks duplicates but allows empty", () => {
    expect(canPlaceActionInSlot(base, "slot4", "jab")).toBe(false);
    expect(canPlaceActionInSlot(base, "slot1", "jab")).toBe(true);
    expect(canPlaceActionInSlot(base, "slot4", null)).toBe(true);
    expect(canPlaceActionInSlot(base, "slot4", "hook")).toBe(true);
  });
});
