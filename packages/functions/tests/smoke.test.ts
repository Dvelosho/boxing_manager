import { describe, expect, it } from "vitest";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";
import { cloudEngineVersion, META_SERVER_PATH } from "../src/lib/engineMeta.js";
import * as entry from "../src/index.js";

describe("functions foundation smoke", () => {
  it("exposes the same ENGINE_VERSION as sim-core", () => {
    expect(cloudEngineVersion()).toBe(ENGINE_VERSION);
    expect(ENGINE_VERSION).toBeGreaterThanOrEqual(1);
  });

  it("uses America/Santiago for scheduled stubs", () => {
    expect(SERVER_TIMEZONE).toBe("America/Santiago");
  });

  it("exports callables and scheduled stubs from the entrypoint", () => {
    // firebase-functions v2 handlers are callable function objects
    for (const fn of [
      entry.ping,
      entry.getServerNow,
      entry.likeGym,
      entry.enrollDailyEvent,
      entry.claimDailyReward,
      entry.reportGym,
      entry.validateGymNameCallable,
      entry.closeDailyRegistration,
      entry.resolveDailyEvents,
    ]) {
      expect(fn).toBeTruthy();
      expect(["function", "object"]).toContain(typeof fn);
    }
    expect(entry.META_SERVER_PATH).toBe(META_SERVER_PATH);
    expect(META_SERVER_PATH).toBe("meta/server");
  });
});
