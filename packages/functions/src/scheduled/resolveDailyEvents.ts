import { onSchedule } from "firebase-functions/v2/scheduler";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";
import { getDb } from "../lib/admin.js";
import { ensureMetaServer } from "../lib/engineMeta.js";

/**
 * 22:00 America/Santiago — foundation stub.
 * PR5/PR6 will simulate bouts with sim-core and enqueue claimable rewards here.
 */
export const resolveDailyEvents = onSchedule(
  {
    schedule: "0 22 * * *",
    timeZone: SERVER_TIMEZONE,
    region: "us-central1",
  },
  async () => {
    const meta = await ensureMetaServer(getDb());
    console.info("resolveDailyEvents stub", {
      engineVersion: ENGINE_VERSION,
      engineVersionMin: meta.engineVersionMin,
      tz: SERVER_TIMEZONE,
    });
  },
);
