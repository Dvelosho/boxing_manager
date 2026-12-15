import { onSchedule } from "firebase-functions/v2/scheduler";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";
import { getDb } from "../lib/admin.js";
import { dayKeyForDaily } from "../lib/dailyEventLogic.js";
import { runCloseForDay } from "../lib/dailyEventOps.js";
import { ensureMetaServer } from "../lib/engineMeta.js";

/**
 * 20:00 America/Santiago — close inscriptions, NPC fill, seed brackets.
 */
export const closeDailyRegistration = onSchedule(
  {
    schedule: "0 20 * * *",
    timeZone: SERVER_TIMEZONE,
    region: "us-central1",
  },
  async () => {
    const db = getDb();
    const meta = await ensureMetaServer(db);
    const dayKey = dayKeyForDaily();
    const result = await runCloseForDay(db, dayKey);
    console.info("closeDailyRegistration", {
      engineVersion: ENGINE_VERSION,
      engineVersionMin: meta.engineVersionMin,
      tz: SERVER_TIMEZONE,
      dayKey: result.dayKey,
      closedBands: result.closed,
    });
  },
);
