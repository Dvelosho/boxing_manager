import { describe, expect, it } from "vitest";
import {
  PREP_ROUND_TINT_COUNT,
  prepRoundTintBackground,
  prepRoundTintToken,
} from "../src/data/prepRoundTint";

describe("prepRoundTint", () => {
  it("da un color distinto por round 1–12", () => {
    const colors = new Set<string>();
    for (let r = 1; r <= PREP_ROUND_TINT_COUNT; r++) {
      colors.add(prepRoundTintBackground(r));
      expect(prepRoundTintToken(r)).toBe(`round-${r}`);
    }
    expect(colors.size).toBe(PREP_ROUND_TINT_COUNT);
  });

  it("cicla el token tras el round 12", () => {
    expect(prepRoundTintToken(13)).toBe("round-1");
    expect(prepRoundTintBackground(13)).toBe(prepRoundTintBackground(1));
  });
});
