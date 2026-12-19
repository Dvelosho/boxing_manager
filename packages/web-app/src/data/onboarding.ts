/**
 * First-run flow after the gym is named: a prepared demo fight, then the
 * intro video, then an optional gym logo, then the first boxer.
 */
import { withTrainingDefaults } from "./boxerTraining";
import { DAY_START_TIME } from "./fightClock";
import type { ManagerBoxer, ManagerEvent } from "./types";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import { withResolvedPercents } from "@boxing-manager/sim-core/slotPercents";

export const ONBOARDING_EVENT_ID = "onboarding-demo-fight";
export const ONBOARDING_PLAYER_ID = "onboarding-demo-player";
export const ONBOARDING_RIVAL_ID = "onboarding-demo-rival";

export type OnboardingState = {
  demoFightDone: boolean;
  logoDone: boolean;
};

export const EMPTY_ONBOARDING: OnboardingState = {
  demoFightDone: false,
  logoDone: false,
};

export function normalizeOnboarding(
  raw: OnboardingState | undefined,
  hasRosterBoxer: boolean,
): OnboardingState {
  if (hasRosterBoxer) return { demoFightDone: true, logoDone: true };
  if (!raw) return { ...EMPTY_ONBOARDING };
  return {
    demoFightDone: Boolean(raw.demoFightDone),
    logoDone: Boolean(raw.logoDone),
  };
}

export function isOnboardingEvent(id: string | undefined): boolean {
  return id === ONBOARDING_EVENT_ID;
}

const DEMO_SKILLS: Record<string, number> = {
  jab: 62,
  cross: 60,
  hook: 58,
  uppercut: 55,
  esquiva: 54,
  footwork_out: 52,
  jab_body: 48,
  hook_body: 46,
  clinch: 44,
};

function demoBoxer(input: {
  id: string;
  name: string;
  nickname: string;
  isRival: boolean;
  gameDate: string;
}): ManagerBoxer {
  return withTrainingDefaults(
    {
      id: input.id,
      name: input.name,
      nickname: input.nickname,
      weightClass: "welter",
      heightCm: 178,
      reachCm: 180,
      weightKg: 66,
      complexion: "media",
      age: 24,
      fuerza: 72,
      agilidad: 70,
      vitalidad: 71,
      style: "estilista",
      learnedGuards: ["alta", "baja", "philly_shell", "peek_a_boo", "cruzada"],
      learnedStances: ["orthodox"],
      skills: { ...DEMO_SKILLS },
      combosSkill: 40,
      learnedCombos: ["jab_cross"],
      wins: 8,
      losses: 2,
      draws: 0,
      isRival: input.isRival,
      isOnboardingDemo: true,
      createdAt: new Date().toISOString(),
    },
    input.gameDate,
  );
}

export function buildOnboardingFighters(gameDate: string): {
  player: ManagerBoxer;
  rival: ManagerBoxer;
} {
  return {
    player: demoBoxer({
      id: ONBOARDING_PLAYER_ID,
      name: "Alex",
      nickname: "Demo",
      isRival: false,
      gameDate,
    }),
    rival: demoBoxer({
      id: ONBOARDING_RIVAL_ID,
      name: "Iván",
      nickname: "Contrario",
      isRival: true,
      gameDate,
    }),
  };
}

function demoPlan(
  guardia: string,
  tactica: RoundPlan["tactica"],
  offense: [string, string, string, string],
  defense: [string, string],
  offensePct: [number, number, number, number],
): RoundPlan {
  return withResolvedPercents({
    postura: "orthodox",
    guardia,
    tactica,
    slot1: offense[0],
    slot2: offense[1],
    slot3: offense[2],
    slot4: offense[3],
    slot5: defense[0],
    slot6: defense[1],
    slot7: null,
    combo: null,
    pct1: offensePct[0],
    pct2: offensePct[1],
    pct3: offensePct[2],
    pct4: offensePct[3],
    pct5: 50,
    pct6: 50,
  });
}

/** Moves already filled. Guard starts high and tactic starts normal so Listo stays off. */
export function onboardingPlayerPlans(rounds: number): Record<string, RoundPlan> {
  const plan = demoPlan(
    "alta",
    "normal",
    ["jab", "cross", "hook", "uppercut"],
    ["esquiva", "footwork_out"],
    [25, 25, 25, 25],
  );
  const out: Record<string, RoundPlan> = {};
  for (let r = 1; r <= rounds; r++) out[String(r)] = { ...plan };
  return out;
}

/** Rival counters the required offensive + low guard with defensive + high guard. */
export function onboardingRivalPlans(rounds: number): Record<string, RoundPlan> {
  const plan = demoPlan(
    "alta",
    "defensiva",
    ["uppercut", "hook", "cross", "jab"],
    ["footwork_out", "esquiva"],
    [40, 30, 20, 10],
  );
  const out: Record<string, RoundPlan> = {};
  for (let r = 1; r <= rounds; r++) out[String(r)] = { ...plan };
  return out;
}

export function buildOnboardingEvent(gameDate: string): ManagerEvent {
  return {
    id: ONBOARDING_EVENT_ID,
    date: gameDate,
    time: DAY_START_TIME,
    eventType: "friendly",
    rounds: 3,
    boxerId: ONBOARDING_PLAYER_ID,
    rivalId: ONBOARDING_RIVAL_ID,
    status: "prep",
    tutorialRivalPlans: onboardingRivalPlans(3),
    createdAt: new Date().toISOString(),
  };
}

export const ONBOARDING_REQUIRED_PLAN = {
  tactica: "ofensiva" as const,
  guardia: "baja",
};

export function onboardingPlanReady(
  plansByRound: Record<string, RoundPlan>,
  rounds: number,
): boolean {
  for (let r = 1; r <= rounds; r++) {
    const plan = plansByRound[String(r)];
    if (!plan) return false;
    if (plan.tactica !== ONBOARDING_REQUIRED_PLAN.tactica) return false;
    if (plan.guardia !== ONBOARDING_REQUIRED_PLAN.guardia) return false;
  }
  return true;
}
