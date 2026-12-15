import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dailyFightsStarted,
  dailyRegistrationOpen,
  dailyVeladaPhase,
} from "@boxing-manager/sim-core/serverTime";
import {
  authoritativeServerHm,
  canUseServerClockForGates,
  getServerClockStatus,
  resetServerClockForTests,
  serverClockEnforced,
  setServerClockOffsetForTests,
  syncServerClock,
} from "../src/lib/serverClock";

describe("dailyVeladaPhase (sim-core)", () => {
  it("marca registration / closed / live según HH:MM", () => {
    expect(dailyVeladaPhase("19:59")).toBe("registration");
    expect(dailyVeladaPhase("20:00")).toBe("closed");
    expect(dailyVeladaPhase("21:59")).toBe("closed");
    expect(dailyVeladaPhase("22:00")).toBe("live");
    expect(dailyRegistrationOpen("19:59")).toBe(true);
    expect(dailyRegistrationOpen("20:00")).toBe(false);
    expect(dailyFightsStarted("21:59")).toBe(false);
    expect(dailyFightsStarted("22:00")).toBe(true);
  });
});

describe("serverClock client", () => {
  afterEach(() => {
    resetServerClockForTests();
    vi.unstubAllEnvs();
  });

  it("sin Firebase no exige sync y deja gates listos en modo local", async () => {
    expect(serverClockEnforced()).toBe(false);
    expect(await syncServerClock()).toBe(true);
    expect(canUseServerClockForGates()).toBe(true);
    expect(getServerClockStatus()).toBe("local");
    expect(authoritativeServerHm()).toMatch(/^\d{2}:\d{2}$/);
  });

  it("con offset inyectado ajusta la HH:MM mostrada", () => {
    // +3h from UTC client → still a valid HH:MM string
    setServerClockOffsetForTests(3 * 60 * 60 * 1000);
    expect(canUseServerClockForGates()).toBe(true);
    expect(authoritativeServerHm()).toMatch(/^\d{2}:\d{2}$/);
  });
});
