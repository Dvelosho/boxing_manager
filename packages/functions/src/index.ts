/**
 * Cloud Functions entry (Firebase codebase `default`).
 * PR1–4: engineVersion, clock, cloud saves client-side, social likes.
 * No velada MP / authoritative fight sim yet.
 */
import { ensureAdminApp } from "./lib/admin.js";

ensureAdminApp();

export { ping } from "./callables/ping.js";
export { getServerNow } from "./callables/getServerNow.js";
export { likeGym } from "./callables/likeGym.js";
export { closeDailyRegistration } from "./scheduled/closeDailyRegistration.js";
export { resolveDailyEvents } from "./scheduled/resolveDailyEvents.js";
export {
  cloudEngineVersion,
  ensureMetaServer,
  META_SERVER_PATH,
} from "./lib/engineMeta.js";
