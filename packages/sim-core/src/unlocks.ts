/**
 * Skill unlock system (ÉPICA 9 + distancia/blancos catalog).
 * Distinguishes learned / notLearned / locked for combat actions.
 */

import { actionsCatalog } from "./catalog.js";
import { starterCombos } from "./combos.js";
import { ritmoCombosConfig } from "./ritmo.js";
import { isSkillTreeRoot } from "./skillTrees.js";
import type { FighterProfile, SkillMap } from "./types.js";

export type { FighterProfile, SkillMap };

export type UnlockRequirements = {
  /** Min skill on another action (e.g. cross: 70). */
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
  /** Parent move id; variants unlock via parent skill, not a separate skill entry. */
  variantOf?: string;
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

/** Build skill defs from actions.json tiers + unlockRequirements. */
function skillDefsFromCatalog(): Record<string, SkillActionDef> {
  const out: Record<string, SkillActionDef> = {};
  for (const [id, entry] of Object.entries(actionsCatalog.actions)) {
    if (entry.type !== "offensive" && entry.tier === undefined) continue;
    if (!entry.tier) continue;
    out[id] = {
      id,
      tier: entry.tier,
      ...(entry.variantOf ? { variantOf: entry.variantOf } : {}),
      ...(entry.unlockRequirements
        ? {
            unlockRequirements: entry.unlockRequirements as UnlockRequirements,
          }
        : {}),
    };
  }
  return out;
}

/** Default skill actions for unlock tests / scaffolding. */
export const DEFAULT_SKILL_ACTIONS: Record<string, SkillActionDef> = {
  jab: { id: "jab", tier: "basic" },
  cross: { id: "cross", tier: "basic" },
  hook: { id: "hook", tier: "basic" },
  uppercut: { id: "uppercut", tier: "basic" },
  jab_body: { id: "jab_body", tier: "basic" },
  hook_body: { id: "hook_body", tier: "basic" },
  overhand: {
    id: "overhand",
    tier: "intermediate",
    unlockRequirements: {
      cross: 100,
      stat_fuerza: 60,
    },
  },
  long_guard_play: {
    id: "long_guard_play",
    tier: "intermediate",
    unlockRequirements: { jab: 100 },
  },
  peek_pressure: {
    id: "peek_pressure",
    tier: "intermediate",
    unlockRequirements: { hook: 100 },
  },
  clinch_work: {
    id: "clinch_work",
    tier: "intermediate",
    unlockRequirements: { clinch: 100 },
  },
  /** Learnable; unlocks from esquiva tree at parent 100. */
  esquiva_adelante: {
    id: "esquiva_adelante",
    tier: "intermediate",
    unlockRequirements: { esquiva: 100 },
  },
  check_hook: {
    id: "check_hook",
    tier: "advanced",
    unlockRequirements: { hook: 100 },
  },
  liver_shot: {
    id: "liver_shot",
    tier: "advanced",
    unlockRequirements: {
      hook_body: 100,
      stat_fuerza: 65,
    },
  },
  ...skillDefsFromCatalog(),
};

export const DEFAULT_SKILL_CONFIG: SkillSystemConfig = {
  actions: DEFAULT_SKILL_ACTIONS,
  basicActions: [...DEFAULT_BASICS],
};

export const ALL_STANCE_IDS = ["orthodox", "southpaw", "peekaboo"] as const;

/** Six create-time primary guards + media/flexible for legacy sims. */
export const PRIMARY_GUARD_IDS = [
  "alta",
  "philly_shell",
  "peek_a_boo",
  "baja",
  "cruzada",
  "larga",
] as const;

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
  "presionador",
  "movil",
] as const;

/** Stance skill keys stored in FighterProfile.skills. */
export const STANCE_SKILL_KEYS = [
  "stance_orthodox",
  "stance_southpaw",
  "stance_peekaboo",
] as const;

/** Postura fija del modelo (ya no es elección del jugador). */
export const DEFAULT_LEARNED_STANCES = ["orthodox"] as const;

/**
 * Create a FighterProfile. Guards default to the full catalog for sims/tests;
 * stances default to orthodox only (E1 — postura congelada).
 * New boxers start with a low combos skill and the combos made only of their
 * starting moves (e.g. jab+cross → Uno-dos) whose requirements they meet.
 */
export function createFighterProfile(
  partial: Partial<FighterProfile> & {
    baseStats?: Partial<FighterProfile["baseStats"]>;
  } = {},
): FighterProfile {
  // Empty = no fighting style yet (no style mods); callers that need a
  // concrete style must pass it explicitly.
  const style = partial.style ?? "";
  const combosSkill =
    partial.combosSkill ?? ritmoCombosConfig.combos.starterCombosSkill;
  const availableStyles =
    partial.availableStyles ?? (style ? [style] : ([] as string[]));
  return {
    baseStats: {
      fuerza: partial.baseStats?.fuerza ?? 50,
      agilidad: partial.baseStats?.agilidad ?? 50,
      vitalidad: partial.baseStats?.vitalidad ?? 50,
    },
    age: partial.age ?? 22,
    careerDays: partial.careerDays ?? 0,
    learnedStances: partial.learnedStances ?? [...DEFAULT_LEARNED_STANCES],
    learnedGuards: partial.learnedGuards ?? [...ALL_GUARD_IDS],
    skills: partial.skills ?? {},
    style,
    combosSkill,
    learnedCombos:
      partial.learnedCombos ?? starterCombos(partial.skills ?? {}, combosSkill, style),
    aptitudes: partial.aptitudes ?? {},
    learningProgress: partial.learningProgress ?? {},
    ...(partial.fatigue !== undefined ? { fatigue: partial.fatigue } : {}),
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

  // Tree variants / gated variants: unlockRequirements already passed above.
  // They need their own skill entry for independent 0–100 progress.
  if (action.variantOf || action.unlockRequirements) {
    if (action.variantOf) {
      const parentCatalog = actionsCatalog.actions[action.variantOf];
      const parentOffensive = parentCatalog?.type === "offensive";
      if (parentOffensive && !(action.variantOf in fighter.skills)) {
        return {
          unlocked: false,
          reason: `Requiere aprender ${action.variantOf}`,
          status: "locked",
        };
      }
    }
    return {
      unlocked: false,
      reason: "Golpe no aprendido",
      status: "notLearned",
    };
  }

  // Skill-tree roots (offense + create defenses): learnable until in skills.
  if (isSkillTreeRoot(actionId)) {
    return {
      unlocked: false,
      reason: "Golpe no aprendido",
      status: "notLearned",
    };
  }

  // Non-tree defensive / movement basics stay plan-eligible without training.
  const catalog = actionsCatalog.actions[actionId];
  if (
    catalog &&
    (catalog.type === "defensive" || catalog.type === "movement") &&
    !catalog.unlockRequirements
  ) {
    return {
      unlocked: true,
      reason: null,
      status: "learned",
      currentSkill: 0,
    };
  }

  // Other basics without skill.
  if (action.tier === "basic") {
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
