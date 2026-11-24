import { describe, expect, it } from "vitest";
import { formatTime, formatRoundClock } from "../src/utils/formatTime";
import { formatNumber, formatPercent } from "../src/utils/formatNumber";

describe("format utils", () => {
  it("formatTime ticks → mm:ss", () => {
    expect(formatTime(0)).toBe("0:00");
    expect(formatTime(300, 100)).toBe("0:30");
    expect(formatRoundClock(600, 100)).toBe("1:00");
  });

  it("formatNumber / percent", () => {
    expect(formatNumber(12)).toBe("12");
    expect(formatPercent(0.5)).toBe("50%");
  });
});
