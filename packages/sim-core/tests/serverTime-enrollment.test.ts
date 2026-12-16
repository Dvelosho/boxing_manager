import { describe, expect, it } from "vitest";
import {
  dailyEnrollmentDayKey,
  dailyRegistrationOpen,
  serverClockHm,
  serverDateIso,
} from "../src/serverTime.js";

describe("dailyEnrollmentDayKey", () => {
  it("antes de 20:00 Chile apunta al día de hoy", () => {
    // 2026-04-10 15:00 UTC = 12:00 America/Santiago (CLT UTC-3 approx)
    const noonish = new Date("2026-04-10T15:00:00.000Z");
    expect(serverClockHm(noonish) < "20:00").toBe(true);
    expect(dailyRegistrationOpen(serverClockHm(noonish))).toBe(true);
    expect(dailyEnrollmentDayKey(noonish)).toBe(serverDateIso(noonish));
  });

  it("desde 20:00 Chile apunta al día siguiente", () => {
    // Pick an instant that is ≥20:00 in America/Santiago.
    const candidates = [
      new Date("2026-04-11T00:00:00.000Z"),
      new Date("2026-04-11T01:00:00.000Z"),
      new Date("2026-04-11T02:00:00.000Z"),
      new Date("2026-04-11T03:00:00.000Z"),
    ];
    const evening = candidates.find((d) => serverClockHm(d) >= "20:00");
    expect(evening).toBeTruthy();
    const today = serverDateIso(evening!);
    expect(dailyRegistrationOpen(serverClockHm(evening!))).toBe(false);
    expect(dailyEnrollmentDayKey(evening!)).not.toBe(today);
    expect(dailyEnrollmentDayKey(evening!) > today).toBe(true);
  });
});
