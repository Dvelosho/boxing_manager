import {
  FightScheduleSchema,
  PreparationSessionSchema,
  ROUND_PLAN_SLOT_KEYS,
  RoundPlanSchema,
  type FightSchedule,
  type PreparationSession,
  type RoundPlan,
  type RoundPlanSlotKey,
} from "./types.js";

/**
 * Slot values in priority order. Uniqueness is a prep UI / plan rule only:
 * DecisionEngine still accepts duplicates (they would bias scoring). Enforcing
 * 1× per action id in the plan does not change fight determinism for a given
 * RoundPlan — same slots → same choices — so ENGINE_VERSION stays put.
 */
export function roundPlanSlotValues(plan: RoundPlan): Array<string | null> {
  return ROUND_PLAN_SLOT_KEYS.map((k) => plan[k] ?? null);
}

/** Action ids that appear more than once among filled slots. */
export function duplicateSlotActionIds(plan: RoundPlan): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const id of roundPlanSlotValues(plan)) {
    if (!id) continue;
    if (seen.has(id)) dupes.add(id);
    else seen.add(id);
  }
  return [...dupes];
}

export function planHasUniqueSlots(plan: RoundPlan): boolean {
  return duplicateSlotActionIds(plan).length === 0;
}

/** True when `actionId` can go in `slot` without duplicating another filled slot. */
export function canPlaceActionInSlot(
  plan: RoundPlan,
  slot: RoundPlanSlotKey,
  actionId: string | null,
): boolean {
  if (actionId === null) return true;
  for (const key of ROUND_PLAN_SLOT_KEYS) {
    if (key === slot) continue;
    if (plan[key] === actionId) return false;
  }
  return true;
}

export type PreparationStorage = {
  get(matchId: string, fighterId: string): PreparationSession | null;
  set(session: PreparationSession): void;
  delete(matchId: string, fighterId: string): void;
};

export class InMemoryPreparationStorage implements PreparationStorage {
  private readonly store = new Map<string, PreparationSession>();

  private key(matchId: string, fighterId: string): string {
    return `${matchId}::${fighterId}`;
  }

  get(matchId: string, fighterId: string): PreparationSession | null {
    return this.store.get(this.key(matchId, fighterId)) ?? null;
  }

  set(session: PreparationSession): void {
    const parsed = PreparationSessionSchema.parse(session);
    this.store.set(this.key(parsed.matchId, parsed.fighterId), parsed);
  }

  delete(matchId: string, fighterId: string): void {
    this.store.delete(this.key(matchId, fighterId));
  }
}

function toDateOnly(iso: string): string {
  // Accept full ISO datetime or YYYY-MM-DD; compare by calendar day.
  return iso.slice(0, 10);
}

function dayMs(iso: string): number {
  const d = toDateOnly(iso);
  // Deterministic parse without Date.now — Date constructor from ISO date is fine.
  return Date.parse(`${d}T00:00:00.000Z`);
}

/**
 * Preparation window: from schedule fijación date through fight day (inclusive).
 * `now` must be provided as an ISO string (no Date.now inside sim-core).
 */
export class PreparationService {
  readonly storage: PreparationStorage;

  constructor(storage: PreparationStorage = new InMemoryPreparationStorage()) {
    this.storage = storage;
  }

  canAccessPreparation(schedule: FightSchedule, nowIso: string): boolean {
    const scheduleParsed = FightScheduleSchema.parse(schedule);
    const now = dayMs(nowIso);
    const start = dayMs(scheduleParsed.scheduledAt);
    const end = dayMs(scheduleParsed.fightDate);
    if (Number.isNaN(now) || Number.isNaN(start) || Number.isNaN(end)) {
      return false;
    }
    return now >= start && now <= end;
  }

  canModifyPlan(session: PreparationSession, nowIso: string): boolean {
    const parsed = PreparationSessionSchema.parse(session);
    if (parsed.locked) return false;
    return this.canAccessPreparation(parsed.schedule, nowIso);
  }

  validatePlan(plan: RoundPlan): RoundPlan {
    return RoundPlanSchema.parse(plan);
  }

  getPreparationSession(
    matchId: string,
    fighterId: string,
  ): PreparationSession | null {
    return this.storage.get(matchId, fighterId);
  }

  ensureSession(
    schedule: FightSchedule,
    fighterId: string,
  ): PreparationSession {
    const scheduleParsed = FightScheduleSchema.parse(schedule);
    const existing = this.storage.get(scheduleParsed.matchId, fighterId);
    if (existing) return existing;
    const session = PreparationSessionSchema.parse({
      matchId: scheduleParsed.matchId,
      fighterId,
      schedule: scheduleParsed,
      plansByRound: {},
      locked: false,
      lockedAt: null,
      updatedAt: null,
    });
    this.storage.set(session);
    return session;
  }

  savePlan(
    session: PreparationSession,
    round: number,
    plan: RoundPlan,
    nowIso: string,
  ): PreparationSession {
    if (!this.canModifyPlan(session, nowIso)) {
      throw new Error("Preparation plan cannot be modified");
    }
    if (!Number.isInteger(round) || round < 1) {
      throw new Error("round must be a positive integer");
    }
    const validated = this.validatePlan(plan);
    const next: PreparationSession = PreparationSessionSchema.parse({
      ...session,
      plansByRound: {
        ...session.plansByRound,
        [String(round)]: validated,
      },
      updatedAt: nowIso,
    });
    this.storage.set(next);
    return next;
  }

  lockPreparation(
    session: PreparationSession,
    nowIso: string,
  ): PreparationSession {
    if (!this.canAccessPreparation(session.schedule, nowIso)) {
      throw new Error("Preparation is outside the access window");
    }
    const next = PreparationSessionSchema.parse({
      ...session,
      locked: true,
      lockedAt: nowIso,
      updatedAt: nowIso,
    });
    this.storage.set(next);
    return next;
  }

  /** Build ordered RoundPlan[] for simulateMatch from a preparation session. */
  plansForRounds(
    session: PreparationSession,
    rounds: number,
    fallback: RoundPlan,
  ): RoundPlan[] {
    const out: RoundPlan[] = [];
    const safeFallback = this.validatePlan(fallback);
    for (let r = 1; r <= rounds; r++) {
      const plan = session.plansByRound[String(r)];
      out.push(plan ? this.validatePlan(plan) : safeFallback);
    }
    return out;
  }
}
