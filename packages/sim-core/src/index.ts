export {
  createRng,
  type RNG,
} from "./rng.js";

export {
  deriveSecondaries,
  getStyleSecondaryMods,
  initFighterState,
  type SecondaryStats,
  type SecondaryMods,
  type SecondaryModKey,
} from "./stats.js";

export {
  resolveHit,
  resolveCounter,
  type ResolveHitOptions,
  type ResolveHitResult,
} from "./resolve.js";

export {
  checkKnockdown,
  checkKO,
  checkCut,
  type CheckKnockdownResult,
  type CheckKoResult,
  type CheckCutResult,
} from "./critical.js";

export {
  DecisionEngine,
  listCatalogActionIds,
  type CombatContext,
  type RoundPhase,
} from "./ai.js";

export {
  simulateRound,
  simulateRest,
  simulateMatch,
  calculateRoundStats,
  scoreRound,
  type SimulateRoundResult,
  type SimulateRoundOptions,
  type RestResult,
  type MatchRoundPlans,
  type SimulateMatchOptions,
  type SimulateMatchResult,
  type RoundStats,
  type FighterRoundStats,
  type FighterSide,
} from "./match.js";

export {
  getStyleActionMods,
  getCounterDamageBonus,
  getStyleEntry,
  getCatalogAction,
  normalizeStyleId,
} from "./catalog.js";

export {
  PrimaryStatsSchema,
  FighterStatsSchema,
  FighterStateSchema,
  ActionTypeSchema,
  ActionSchema,
  GameEventTypeSchema,
  GameEventSchema,
  MatchConfigSchema,
  RoundPlanSchema,
  parseMatchConfig,
  parseRoundPlan,
  parseFighterState,
  parseAction,
  parseGameEvent,
  safeParseMatchConfig,
  safeParseRoundPlan,
  type CatalogId,
  type StanceId,
  type GuardId,
  type ActionId,
  type StyleId,
  type PrimaryStats,
  type FighterStats,
  type FighterState,
  type ActionType,
  type Action,
  type GameEventType,
  type GameEvent,
  type MatchConfig,
  type RoundPlan,
} from "./types.js";
