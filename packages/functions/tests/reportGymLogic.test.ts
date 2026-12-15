import { describe, expect, it } from "vitest";
import {
  dayKeyForReports,
  maxReportsPerDay,
  reportDocId,
  reportRateLimitPath,
  validateReportGymRequest,
} from "../src/lib/reportGymLogic.js";

describe("reportGymLogic", () => {
  it("valida payload y bloquea NPC / motivos raros", () => {
    expect(
      validateReportGymRequest(
        { targetGymId: "gym-1", reason: "spam" },
        "uid-a",
      ),
    ).toBeNull();
    expect(
      validateReportGymRequest(
        { targetGymId: "npc-social-01", reason: "spam" },
        "uid-a",
      ),
    ).toMatch(/relleno/);
    expect(
      validateReportGymRequest(
        { targetGymId: "gym-1", reason: "xyz" },
        "uid-a",
      ),
    ).toMatch(/Motivo/);
  });

  it("arma ids idempotentes por día Santiago", () => {
    const dayKey = dayKeyForReports(new Date("2026-12-15T06:30:00.000Z"));
    expect(dayKey).toBe("2026-12-15");
    expect(
      reportDocId({
        dayKey,
        reporterUid: "u1",
        targetGymId: "g2",
      }),
    ).toBe("2026-12-15_u1_g2");
    expect(reportRateLimitPath("u1", dayKey)).toBe(
      "rateLimits/u1/reports/2026-12-15",
    );
    expect(maxReportsPerDay()).toBeGreaterThanOrEqual(1);
  });
});
