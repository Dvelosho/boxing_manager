import { onSchedule } from "firebase-functions/v2/scheduler";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";
import { getDb } from "../lib/admin.js";
import { dayKeyForDaily } from "../lib/dailyEventLogic.js";
import { runSettleForDay } from "../lib/dailyEventOps.js";
import { ensureMetaServer } from "../lib/engineMeta.js";

/**
 * 22:00 America/Santiago — authoritative bout sim + claimable rewards.
 */
export const resolveDailyEvents = onSchedule(
  {
    schedule: "0 22 * * *",
    timeZone: SERVER_TIMEZONE,
    region: "us-central1",
  },
  async () => {
    const db = getDb();
    const meta = await ensureMetaServer(db);
    const dayKey = dayKeyForDaily();
    const result = await runSettleForDay(db, dayKey);
    console.info("resolveDailyEvents", {
      engineVersion: ENGINE_VERSION,
      engineVersionMin: meta.engineVersionMin,
      tz: SERVER_TIMEZONE,
      dayKey: result.dayKey,
      settledBands: result.settled,
    });
  },
);
