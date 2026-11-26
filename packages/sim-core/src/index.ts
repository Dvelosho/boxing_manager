export {
  createRng,
  type RNG,
} from "./rng.js";

export {
  deriveSecondaries,
  getStyleSecondaryMods,
  initFighterState,
  type FighterCombatProfile,
  type SecondaryStats,
  type SecondaryMods,
  type SecondaryModKey,
} from "./stats.js";

export {
  resolveHit,
  type ResolveHitOptions,
  type ResolveHitResult,
} from "./resolve.js";

export {
  checkKO,
  checkCut,
  type CheckKoResult,
  type CheckCutResult,
} from "./critical.js";

export {
  DecisionEngine,
  listCatalogActionIds,
  type CombatContext,
} from "./ai.js";

export {
  Phase,
  getPhase,
  getPhaseModifiers,
  isInClosingSeconds,
  PhaseModifiersSchema,
  type PhaseModifiers,
} from "./phase.js";

export {
  PhaseEventEngine,
  evaluatePhaseCondition,
  type PhaseEventContext,
  type PhaseEventDef,
  type AppliedPhaseEvent,
  type PhaseEventsConfig,
} from "./phaseEvents.js";

export {
  calculateRoundDamageThreshold,
  accumulateRoundDamage,
  checkRoundKnockdown,
  attemptGetup,
  resetRoundAccumulators,
  resolveKnockdownRules,
  getStandingRoom,
  clampFightResidual,
  applyGetupStandingReset,
  type KnockdownResult,
  type GetupResult,
  type StandingRoomSnapshot,
} from "./knockdown.js";

export { GetupSequence, type GetupSequenceResult } from "./getupSequence.js";

export { EventLog } from "./eventLog.js";

export {
  summarizeWindow,
  buildNarratorFeed,
  type NarratorSummary,
  type SummarizeWindowOptions,
  type NarratorFeedOptions,
} from "./narrator.js";

export {
  PreparationService,
  InMemoryPreparationStorage,
  type PreparationStorage,
} from "./preparation.js";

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
  ritmoCombosConfig,
  RitmoCombosFileSchema,
  ComboDefSchema,
  ritmoMax,
  applyRitmoDelta,
  ritmoSuccessGain,
  registerRitmoSuccess,
  registerRitmoReceived,
  spendRitmo,
  resetRitmo,
  type RitmoCombosConfig,
  type RitmoSuccess,
  type RitmoReceived,
  type ComboTrigger,
  ComboWindowSchema,
  type ComboWindow,
} from "./ritmo.js";

export {
  listCombos,
  getCombo,
  comboPunchIds,
  comboRequirementGaps,
  meetsComboRequirements,
  isComboAvailable,
  availableCombos,
  learnableCombos,
  learnCombo,
  starterCombos,
  isComboValidAtDistance,
  isExclusiveCombo,
  isComboAllowedForStyle,
  comboModifiers,
  type ComboDef,
  type ComboSkillSource,
  type ComboModifiers,
  type LearnComboResult,
} from "./combos.js";

export {
  COMBAT_DISTANCES,
  normalizeDistance,
  shiftDistance,
  isDistanceValidForAction,
  footworkDeltaToward,
  distanceIndex,
  type CombatDistance,
  type DistanceInput,
} from "./distance.js";

export { skillMultipliers, type SkillMultipliers } from "./skills.js";

export {
  resolveGuardIntercept,
  guardCoversTarget,
  type PunchTarget,
  type GuardInterceptResult,
} from "./targets.js";

export {
  calculateEnergyCost,
  type EnergyCostOptions,
} from "./economy.js";

export {
  getStyleActionMods,
  getStyleEntry,
  getCatalogAction,
  getGuardEntry,
  getStanceEntry,
  normalizeStyleId,
  initialCombatDistance,
  TuningCatalogSchema,
  type TuningCatalog,
  type GuardEntry,
  type StanceEntry,
} from "./catalog.js";

export {
  isActionUnlocked,
  createFighterProfile,
  DEFAULT_SKILL_ACTIONS,
  DEFAULT_SKILL_CONFIG,
  ALL_STANCE_IDS,
  ALL_GUARD_IDS,
  PRIMARY_GUARD_IDS,
  ALL_STYLE_IDS,
  STANCE_SKILL_KEYS,
  type UnlockRequirements,
  type SkillActionDef,
  type SkillSystemConfig,
  type UnlockStatus,
  type UnlockResult,
} from "./unlocks.js";

export {
  PrimaryStatsSchema,
  FighterStatsSchema,
  FighterStateSchema,
  FighterProfileSchema,
  ActionTypeSchema,
  ActionSchema,
  CombatDistanceSchema,
  PunchTargetSchema,
  GameEventTypeSchema,
  GameEventSchema,
  GameEventHighlightSchema,
  GameEventCategorySchema,
  MatchConfigSchema,
  RoundPlanSchema,
  ROUND_PLAN_SLOT_COUNT,
  ROUND_PLAN_SLOT_KEYS,
  MatchEventTypeSchema,
  MATCH_EVENT_ROUNDS,
  roundsForEventType,
  KnockdownRulesSchema,
  KnockdownTypeSchema,
  GetupTypeSchema,
  FightScheduleSchema,
  PreparationSessionSchema,
  parseMatchConfig,
  parseRoundPlan,
  parseFighterState,
  parseFighterProfile,
  parseAction,
  parseGameEvent,
  parseKnockdownRules,
  parseFightSchedule,
  parsePreparationSession,
  safeParseMatchConfig,
  safeParseRoundPlan,
  safeParsePreparationSession,
  type CatalogId,
  type StanceId,
  type GuardId,
  type ActionId,
  type StyleId,
  type PrimaryStats,
  type FighterStats,
  type FighterState,
  type FighterProfile,
  type SkillMap,
  type ActionType,
  type Action,
  type GameEventType,
  type GameEvent,
  type GameEventHighlight,
  type GameEventCategory,
  type MatchConfig,
  type RoundPlan,
  type RoundPlanSlotKey,
  type MatchEventType,
  type KnockdownRules,
  type KnockdownType,
  type GetupType,
  type FightSchedule,
  type PreparationSession,
} from "./types.js";

// CombatDistance / PunchTarget runtime types come from distance.ts / targets.ts.

export {
  trainingConfig,
  TrainingConfigSchema,
  SESSION_TYPE_IDS,
  listSessionTypes,
  getSessionDef,
  slotsPerDay,
  addDays,
  daysBetween,
  trainingHorizon,
  isPreFightDay,
  ageBracket,
  clampCreateAge,
  advanceCareerDays,
  skillGainAmount,
  statGainAmount,
  stanceAptitudeKey,
  guardAptitudeKey,
  aptitudeKey,
  ensureTrainingFields,
  trainableMoveIds,
  sessionsToLearn,
  learningKey,
  sessionTargetOptions,
  validateSession,
  validateDay,
  applySession,
  runTrainingPlan,
  type TrainingConfig,
  type AgeBracket,
  type SessionDef,
  type SessionTypeId,
  type TrainingTargetKind,
  type TrainingTarget,
  type TrainingSession,
  type TrainingDay,
  type TargetStatus,
  type TargetOption,
  type SessionReport,
  type SessionResult,
  type DayReport,
  type ValueChange,
  type TrainingRunReport,
  type RunPlanOptions,
  type RunPlanResult,
  type CalendarAdvance,
} from "./training.js";
