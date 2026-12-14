import { describe, expect, it } from "vitest";
import { PLAYABLE_WEIGHT_CLASS } from "../src/playableWeight.js";
import { tutorialConfig } from "../src/tutorial.js";
import { getWeightClass } from "../src/body.js";

describe("PLAYABLE_WEIGHT_CLASS", () => {
  it("matches the tutorial starter class and exists in body config", () => {
    expect(PLAYABLE_WEIGHT_CLASS).toBe(tutorialConfig.firstBoxer.weightClass);
    expect(PLAYABLE_WEIGHT_CLASS).toBe("welter");
    expect(getWeightClass(PLAYABLE_WEIGHT_CLASS)).toBeDefined();
  });
});
