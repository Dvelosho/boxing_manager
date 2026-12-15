import { onSchedule } from "firebase-functions/v2/scheduler";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";
import { getDb } from "../lib/admin.js";
import { ensureMetaServer } from "../lib/engineMeta.js";

/**
 * 20:00 America/Santiago — foundation stub.
 * PR5 will close inscriptions, fill NPC, and seed brackets here.
 */
export const closeDailyRegistration = onSchedule(
  {
    schedule: "0 20 * * *",
    timeZone: SERVER_TIMEZONE,
    region: "us-central1",
  },
  async () => {
    const meta = await ensureMetaServer(getDb());
    console.info("closeDailyRegistration stub", {
      engineVersion: ENGINE_VERSION,
      engineVersionMin: meta.engineVersionMin,
      tz: SERVER_TIMEZONE,
    });
  },
);
