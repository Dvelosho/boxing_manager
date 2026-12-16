/**
 * Skill trees for training (Lote 2): 4 offensive + 4 defensive roots.
 * Children unlock when the parent skill reaches unlockAt (40 fuerte-line / 50 body-line).
 */

/** Default when a child omits unlockAt (legacy). Prefer explicit per-node values. */
export const TREE_UNLOCK_THRESHOLD = 40;

/** Body-line children need parent at this level. */
export const TREE_UNLOCK_BODY = 50;

export type SkillTreeNodeDef = {
  id: string;
  /** Parent move id; omitted for roots. */
  parent?: string;
  /** Parent skill required to unlock this node (default TREE_UNLOCK_THRESHOLD). */
  unlockAt?: number;
};

export type SkillTreeDef = {
  id: string;
  /** Root action id (same as id for the eight create trees). */
  root: string;
  label: string;
  kind: "offense" | "defense";
  nodes: SkillTreeNodeDef[];
};

/**
 * Canonical trees. Reuses catalog ids when they exist; new ids must also live
 * in actions.json with matching unlockRequirements.
 *
 * Unlock pattern (JUE-193): fuerte / other variants → 40; body / liver / rib → 50.
 */
export const SKILL_TREES: readonly SkillTreeDef[] = [
  {
    id: "jab",
    root: "jab",
    label: "Jab",
    kind: "offense",
    nodes: [
      { id: "jab" },
      { id: "jab_body", parent: "jab", unlockAt: 50 },
      { id: "jab_fuerte", parent: "jab", unlockAt: 40 },
      { id: "jab_doble", parent: "jab", unlockAt: 40 },
      { id: "jab_body_liver", parent: "jab_body", unlockAt: 50 },
      { id: "jab_body_setup", parent: "jab_body", unlockAt: 50 },
      { id: "jab_power_snap", parent: "jab_fuerte", unlockAt: 40 },
    ],
  },
  {
    id: "cross",
    root: "cross",
    label: "Cross",
    kind: "offense",
    nodes: [
      { id: "cross" },
      { id: "cross_body", parent: "cross", unlockAt: 50 },
      { id: "cross_fuerte", parent: "cross", unlockAt: 40 },
      { id: "overhand", parent: "cross", unlockAt: 40 },
      { id: "cross_body_rib", parent: "cross_body", unlockAt: 50 },
      { id: "cross_counter", parent: "cross_fuerte", unlockAt: 40 },
      { id: "cross_power_step", parent: "overhand", unlockAt: 40 },
    ],
  },
  {
    id: "hook",
    root: "hook",
    label: "Hook",
    kind: "offense",
    nodes: [
      { id: "hook" },
      { id: "hook_body", parent: "hook", unlockAt: 50 },
      { id: "hook_fuerte", parent: "hook", unlockAt: 40 },
      { id: "check_hook", parent: "hook", unlockAt: 40 },
      { id: "liver_shot", parent: "hook_body", unlockAt: 50 },
      { id: "hook_lead_setup", parent: "hook_fuerte", unlockAt: 40 },
      { id: "hook_wide", parent: "check_hook", unlockAt: 40 },
    ],
  },
  {
    id: "uppercut",
    root: "uppercut",
    label: "Uppercut",
    kind: "offense",
    nodes: [
      { id: "uppercut" },
      { id: "uppercut_body", parent: "uppercut", unlockAt: 50 },
      { id: "uppercut_fuerte", parent: "uppercut", unlockAt: 40 },
      { id: "uppercut_short", parent: "uppercut", unlockAt: 40 },
      { id: "uppercut_body_lift", parent: "uppercut_body", unlockAt: 50 },
      { id: "uppercut_power", parent: "uppercut_fuerte", unlockAt: 40 },
      { id: "uppercut_clinch", parent: "uppercut_short", unlockAt: 40 },
    ],
  },
  {
    id: "juegoPies",
    root: "juegoPies",
    label: "Evasión",
    kind: "defense",
    nodes: [
      { id: "juegoPies" },
      { id: "juegoPies_atras", parent: "juegoPies", unlockAt: 40 },
      { id: "footwork_in", parent: "juegoPies", unlockAt: 40 },
      { id: "juegoPies_lateral", parent: "juegoPies", unlockAt: 40 },
      { id: "juegoPies_angle", parent: "juegoPies_atras", unlockAt: 40 },
      { id: "footwork_in_pressure", parent: "footwork_in", unlockAt: 40 },
      { id: "juegoPies_circle", parent: "juegoPies_lateral", unlockAt: 40 },
    ],
  },
  {
    id: "footwork_out",
    root: "footwork_out",
    label: "Juego de pies",
    kind: "defense",
    nodes: [
      { id: "footwork_out" },
      { id: "footwork_pivot", parent: "footwork_out", unlockAt: 40 },
      { id: "footwork_circle", parent: "footwork_out", unlockAt: 40 },
      { id: "footwork_reset", parent: "footwork_out", unlockAt: 40 },
      { id: "footwork_pivot_exit", parent: "footwork_pivot", unlockAt: 40 },
      { id: "footwork_circle_wide", parent: "footwork_circle", unlockAt: 40 },
      { id: "footwork_reset_breathe", parent: "footwork_reset", unlockAt: 40 },
    ],
  },
  {
    id: "esquiva",
    root: "esquiva",
    label: "Esquivar",
    kind: "defense",
    nodes: [
      { id: "esquiva" },
      { id: "esquiva_adelante", parent: "esquiva", unlockAt: 40 },
      { id: "esquiva_slip_izq", parent: "esquiva", unlockAt: 40 },
      { id: "esquiva_slip_der", parent: "esquiva", unlockAt: 40 },
      { id: "esquiva_counter_slip", parent: "esquiva_adelante", unlockAt: 40 },
      { id: "esquiva_slip_counter_izq", parent: "esquiva_slip_izq", unlockAt: 40 },
      { id: "esquiva_slip_counter_der", parent: "esquiva_slip_der", unlockAt: 40 },
    ],
  },
  {
    id: "clinch",
    root: "clinch",
    label: "Clinch",
    kind: "defense",
    nodes: [
      { id: "clinch" },
      { id: "clinch_work", parent: "clinch", unlockAt: 40 },
      { id: "clinch_break", parent: "clinch", unlockAt: 40 },
      { id: "clinch_dirty", parent: "clinch", unlockAt: 40 },
      { id: "clinch_control", parent: "clinch_work", unlockAt: 40 },
      { id: "clinch_exit_punch", parent: "clinch_break", unlockAt: 40 },
      { id: "clinch_maul", parent: "clinch_dirty", unlockAt: 40 },
    ],
  },
] as const;

const NODE_INDEX: Record<
  string,
  { treeId: string; parent?: string; unlockAt: number }
> = (() => {
  const out: Record<
    string,
    { treeId: string; parent?: string; unlockAt: number }
  > = {};
  for (const tree of SKILL_TREES) {
    for (const node of tree.nodes) {
      out[node.id] = {
        treeId: tree.id,
        ...(node.parent ? { parent: node.parent } : {}),
        unlockAt: node.unlockAt ?? TREE_UNLOCK_THRESHOLD,
      };
    }
  }
  return out;
})();

export const SKILL_TREE_ROOT_IDS = SKILL_TREES.map((t) => t.root);

/** Every move id that appears in a skill tree (roots + branches). */
export function skillTreeMoveIds(): string[] {
  return Object.keys(NODE_INDEX);
}

export function isSkillTreeRoot(id: string): boolean {
  return SKILL_TREE_ROOT_IDS.includes(id);
}

export function isSkillTreeNode(id: string): boolean {
  return id in NODE_INDEX;
}

/** Offense / defense kind for a tree move id, or null if not in any tree. */
export function skillTreeKind(
  id: string,
): "offense" | "defense" | null {
  const meta = NODE_INDEX[id];
  if (!meta) return null;
  const tree = SKILL_TREES.find((t) => t.id === meta.treeId);
  return tree?.kind ?? null;
}

/** All move ids in trees of the given kind (roots + branches). */
export function skillTreeMoveIdsByKind(
  kind: "offense" | "defense",
): string[] {
  return SKILL_TREES.filter((t) => t.kind === kind).flatMap((t) =>
    t.nodes.map((n) => n.id),
  );
}

export function skillTreeParent(id: string): string | undefined {
  return NODE_INDEX[id]?.parent;
}

export function skillTreeUnlockAt(id: string): number {
  return NODE_INDEX[id]?.unlockAt ?? TREE_UNLOCK_THRESHOLD;
}

/** Children of a node across all trees (direct only). */
export function skillTreeChildren(parentId: string): string[] {
  return Object.entries(NODE_INDEX)
    .filter(([, meta]) => meta.parent === parentId)
    .map(([id]) => id);
}

export type SkillTreeNodeView = {
  id: string;
  parent?: string;
  unlockAt: number;
  /** Parent skill reached unlockAt (or root). */
  unlocked: boolean;
  /** Present in fighter.skills. */
  learned: boolean;
  /** Current skill 0–100 (0 if not learned). */
  progress: number;
  /** Trainable once unlocked and learned. */
  trainable: boolean;
  reason?: string;
};

export function skillTreeNodeView(
  id: string,
  skills: Record<string, number>,
): SkillTreeNodeView | null {
  const meta = NODE_INDEX[id];
  if (!meta) return null;
  const learned = typeof skills[id] === "number";
  const progress = learned ? Math.min(100, Math.max(0, skills[id]!)) : 0;
  if (!meta.parent) {
    return {
      id,
      unlockAt: meta.unlockAt,
      unlocked: true,
      learned,
      progress,
      trainable: learned,
      ...(learned ? {} : { reason: "Golpe no aprendido" }),
    };
  }
  const parentSkill = skills[meta.parent] ?? 0;
  const parentLearned = typeof skills[meta.parent] === "number";
  const unlocked = parentLearned && parentSkill >= meta.unlockAt;
  if (!unlocked) {
    return {
      id,
      parent: meta.parent,
      unlockAt: meta.unlockAt,
      unlocked: false,
      learned: false,
      progress: 0,
      trainable: false,
      reason: `Requiere ${meta.parent} a ${meta.unlockAt}`,
    };
  }
  return {
    id,
    parent: meta.parent,
    unlockAt: meta.unlockAt,
    unlocked: true,
    learned,
    progress,
    trainable: learned,
    ...(learned ? {} : { reason: "Golpe no aprendido" }),
  };
}

/** Flat id → parent → unlockAt table for docs / PR summary. */
export function skillTreeParentTable(): Array<{
  id: string;
  parent: string | null;
  unlockAt: number | null;
  tree: string;
}> {
  return SKILL_TREES.flatMap((tree) =>
    tree.nodes.map((node) => ({
      id: node.id,
      parent: node.parent ?? null,
      unlockAt: node.parent
        ? (node.unlockAt ?? TREE_UNLOCK_THRESHOLD)
        : null,
      tree: tree.id,
    })),
  );
}
