/**
 * Skill unlock system (ÉPICA 9).
 * Distinguishes learned / notLearned / locked for combat actions.
 */

import type { FighterProfile, SkillMap } from "./types.js";

export type { FighterProfile, SkillMap };

export type UnlockRequirements = {
  /** Min skill on another action (e.g. cross: 60). */
  [actionOrKey: string]: number | string | undefined;
  style?: string;
  basicCount?: number;
  basicMinSkill?: number;
  stat_fuerza?: number;
  stat_agilidad?: number;
};

export type SkillActionDef = {
  id: string;
  tier: "basic" | "intermediate" | "advanced";
  unlockRequirements?: UnlockRequirements;
};

export type SkillSystemConfig = {
  /** Action definitions keyed by id (skill catalog). */
  actions: Record<string, SkillActionDef>;
  /** Basic punches counted toward basicCount gates. */
  basicActions?: string[];
};

export type UnlockStatus = "learned" | "notLearned" | "locked";

export type UnlockResult = {
  unlocked: boolean;
  reason: string | null;
  status: UnlockStatus;
  currentSkill?: number;
};

const DEFAULT_BASICS = ["jab", "cross", "hook", "uppercut"] as const;

/** Default skill actions for unlock tests / scaffolding. */
export const DEFAULT_SKILL_ACTIONS: Record<string, SkillActionDef> = {
  jab: { id: "jab", tier: "basic" },
  cross: { id: "cross", tier: "basic" },
  hook: { id: "hook", tier: "basic" },
  uppercut: { id: "uppercut", tier: "basic" },
  overhand: {
    id: "overhand",
    tier: "intermediate",
    unlockRequirements: {
      cross: 60,
      stat_fuerza: 60,
    },
  },
};

export const DEFAULT_SKILL_CONFIG: SkillSystemConfig = {
  actions: DEFAULT_SKILL_ACTIONS,
  basicActions: [...DEFAULT_BASICS],
};

export const ALL_STANCE_IDS = ["orthodox", "southpaw", "peekaboo"] as const;
export const ALL_GUARD_IDS = [
  "alta",
  "media",
  "baja",
  "flexible",
  "philly_shell",
  "peek_a_boo",
  "cruzada",
  "larga",
] as const;
export const ALL_STYLE_IDS = [
  "estilista",
  "fajador",
  "contragolpeador",
] as const;

/** Create a FighterProfile with all stances/guards learned (compat with existing tests). */
export function createFighterProfile(
  partial: Partial<FighterProfile> & {
    baseStats?: Partial<FighterProfile["baseStats"]>;
  } = {},
): FighterProfile {
  const style = partial.style ?? "estilista";
  const availableStyles =
    partial.availableStyles ??
    (style ? [style] : (["estilista"] as string[]));
  return {
    baseStats: {
      fuerza: partial.baseStats?.fuerza ?? 50,
      agilidad: partial.baseStats?.agilidad ?? 50,
      vitalidad: partial.baseStats?.vitalidad ?? 50,
    },
    age: partial.age ?? 22,
    careerDays: partial.careerDays ?? 0,
    learnedStances: partial.learnedStances ?? [...ALL_STANCE_IDS],
    learnedGuards: partial.learnedGuards ?? [...ALL_GUARD_IDS],
    skills: partial.skills ?? {},
    style,
    availableStyles:
      availableStyles.includes(style) || !style
        ? availableStyles
        : [style, ...availableStyles],
  };
}

/**
 * Check whether an action is learned, available to learn, or locked.
 * - learned: present in fighter.skills
 * - notLearned: prerequisites met (or basic) but not yet in SkillMap
 * - locked: unlock requirements not met / unavailable
 */
export function isActionUnlocked(
  actionId: string,
  fighter: FighterProfile,
  config: SkillSystemConfig,
): UnlockResult {
  const action = config.actions[actionId];
  if (!action) {
    return {
      unlocked: false,
      reason: "Acción desconocida",
      status: "locked",
    };
  }

  const hasSkill = actionId in fighter.skills;
  const basics = config.basicActions ?? [...DEFAULT_BASICS];

  if (action.unlockRequirements) {
    const reqs = action.unlockRequirements;

    for (const [reqAction, minSkill] of Object.entries(reqs)) {
      if (reqAction.startsWith("stat_")) continue;

      if (reqAction === "style") {
        if (fighter.style !== reqs.style) {
          return {
            unlocked: false,
            reason: `Requiere estilo ${reqs.style}`,
            status: "locked",
          };
        }
        continue;
      }

      if (reqAction === "basicCount") {
        const basicMin = Number(reqs.basicMinSkill ?? 0);
        const needed = Number(reqs.basicCount ?? 0);
        const count = basics.filter(
          (b) => (fighter.skills[b] ?? 0) >= basicMin,
        ).length;
        if (count < needed) {
          return {
            unlocked: false,
            reason: `Requiere ${needed} básicas a ${basicMin}`,
            status: "locked",
          };
        }
        continue;
      }

      if (reqAction === "basicMinSkill") continue;

      if ((fighter.skills[reqAction] ?? 0) < Number(minSkill)) {
        return {
          unlocked: false,
          reason: `Requiere ${reqAction} a ${minSkill}`,
          status: "locked",
        };
      }
    }

    if (
      reqs.stat_fuerza !== undefined &&
      fighter.baseStats.fuerza < reqs.stat_fuerza
    ) {
      return {
        unlocked: false,
        reason: `Requiere Fuerza ${reqs.stat_fuerza}`,
        status: "locked",
      };
    }
    if (
      reqs.stat_agilidad !== undefined &&
      fighter.baseStats.agilidad < reqs.stat_agilidad
    ) {
      return {
        unlocked: false,
        reason: `Requiere Agilidad ${reqs.stat_agilidad}`,
        status: "locked",
      };
    }
  }

  if (hasSkill) {
    const currentSkill = fighter.skills[actionId] ?? 0;
    return {
      unlocked: true,
      reason: null,
      status: "learned",
      currentSkill,
    };
  }

  // Basics without skill, or gated actions whose requirements already passed.
  if (action.tier === "basic" || action.unlockRequirements) {
    return {
      unlocked: false,
      reason: "Golpe no aprendido",
      status: "notLearned",
    };
  }

  return {
    unlocked: false,
    reason: "No disponible",
    status: "locked",
  };
}
