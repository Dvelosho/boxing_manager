/**
 * Cloud Functions entry (Firebase codebase `default`).
 * PR1 foundation: engineVersion in cloud, clock callable, scheduled stubs.
 * No UX / saves sync / social / velada logic yet.
 */
import { ensureAdminApp } from "./lib/admin.js";

ensureAdminApp();

export { ping } from "./callables/ping.js";
export { getServerNow } from "./callables/getServerNow.js";
export { closeDailyRegistration } from "./scheduled/closeDailyRegistration.js";
export { resolveDailyEvents } from "./scheduled/resolveDailyEvents.js";
export {
  cloudEngineVersion,
  ensureMetaServer,
  META_SERVER_PATH,
} from "./lib/engineMeta.js";
