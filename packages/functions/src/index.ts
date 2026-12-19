/**
 * Cloud Functions entry (Firebase codebase `default`).
 * PR1–5 + PR8: clock, likes, velada MP, reportes / validación de nombres.
 * Settle uses authoritative simulateBout (covers mp-5 anti-trampa for velada).
 */
import { ensureAdminApp } from "./lib/admin.js";

ensureAdminApp();

export { ping } from "./callables/ping.js";
export { getServerNow } from "./callables/getServerNow.js";
export { likeGym } from "./callables/likeGym.js";
export { enrollDailyEvent } from "./callables/enrollDailyEvent.js";
export { claimDailyReward } from "./callables/claimDailyReward.js";
export { reportGym } from "./callables/reportGym.js";
export { validateGymNameCallable } from "./callables/validateGymName.js";
export { closeDailyRegistration } from "./scheduled/closeDailyRegistration.js";
export { resolveDailyEvents } from "./scheduled/resolveDailyEvents.js";
export {
  quickBattleJoin,
  quickBattleLeave,
  quickBattleChallenge,
  quickBattleHeartbeat,
  quickBattleTick,
  quickBattleDraft,
  quickBattleReady,
  quickBattleCancel,
  quickBattleClear,
} from "./callables/quickBattle.js";
export {
  cloudEngineVersion,
  ensureMetaServer,
  META_SERVER_PATH,
} from "./lib/engineMeta.js";
