import { describe, expect, it } from "vitest";
import { getCatalogAction } from "../src/catalog.js";
import {
  SKILL_TREES,
  TREE_UNLOCK_BODY,
  TREE_UNLOCK_THRESHOLD,
  skillTreeKind,
  skillTreeMoveIds,
  skillTreeMoveIdsByKind,
  skillTreeNodeView,
  skillTreeParent,
  skillTreeParentTable,
  skillTreeUnlockAt,
} from "../src/skillTrees.js";
import {
  createFighterProfile,
  DEFAULT_SKILL_CONFIG,
  isActionUnlocked,
} from "../src/unlocks.js";
import {
  applySession,
  sessionTargetOptions,
  validateSession,
} from "../src/training.js";

describe("skill trees", () => {
  it("defines 4 offense + 4 defense roots", () => {
    expect(SKILL_TREES.filter((t) => t.kind === "offense")).toHaveLength(4);
    expect(SKILL_TREES.filter((t) => t.kind === "defense")).toHaveLength(4);
    expect(SKILL_TREES.map((t) => t.root).sort()).toEqual(
      [
        "clinch",
        "cross",
        "esquiva",
        "footwork_out",
        "hook",
        "jab",
        "juegoPies",
        "uppercut",
      ].sort(),
    );
  });

  it("skillTreeKind / ByKind classify prep O/D lists", () => {
    expect(skillTreeKind("jab")).toBe("offense");
    expect(skillTreeKind("jab_body")).toBe("offense");
    expect(skillTreeKind("esquiva")).toBe("defense");
    expect(skillTreeKind("clinch_break")).toBe("defense");
    expect(skillTreeKind("respiro")).toBeNull();
    expect(skillTreeMoveIdsByKind("offense")).toContain("overhand");
    expect(skillTreeMoveIdsByKind("defense")).toContain("footwork_out");
    expect(skillTreeMoveIdsByKind("offense")).not.toContain("esquiva");
  });

  it("every tree node exists in the actions catalog", () => {
    for (const id of skillTreeMoveIds()) {
      expect(getCatalogAction(id), id).toBeTruthy();
    }
  });

  it("parent table uses 40/50 unlock pattern (fuerte vs body)", () => {
    const rows = skillTreeParentTable().filter((r) => r.parent);
    expect(rows.length).toBeGreaterThan(20);
    expect(skillTreeUnlockAt("jab_fuerte")).toBe(TREE_UNLOCK_THRESHOLD);
    expect(skillTreeUnlockAt("jab_body")).toBe(TREE_UNLOCK_BODY);
    expect(skillTreeUnlockAt("hook_fuerte")).toBe(40);
    expect(skillTreeUnlockAt("hook_body")).toBe(50);
    expect(skillTreeUnlockAt("esquiva_adelante")).toBe(40);
    for (const row of rows) {
      expect([40, 50]).toContain(row.unlockAt);
      expect(skillTreeParent(row.id)).toBe(row.parent);
    }
  });

  it("locks children until parent skill hits unlockAt; then learnable", () => {
    const low = createFighterProfile({ skills: { jab: 39 } });
    expect(isActionUnlocked("jab_body", low, DEFAULT_SKILL_CONFIG).status).toBe(
      "locked",
    );
    expect(isActionUnlocked("jab_doble", low, DEFAULT_SKILL_CONFIG).status).toBe(
      "locked",
    );
    expect(
      isActionUnlocked("jab_fuerte", low, DEFAULT_SKILL_CONFIG).status,
    ).toBe("locked");

    const mid = createFighterProfile({ skills: { jab: 40 } });
    expect(
      isActionUnlocked("jab_fuerte", mid, DEFAULT_SKILL_CONFIG).status,
    ).toBe("notLearned");
    expect(isActionUnlocked("jab_doble", mid, DEFAULT_SKILL_CONFIG).status).toBe(
      "notLearned",
    );
    expect(isActionUnlocked("jab_body", mid, DEFAULT_SKILL_CONFIG).status).toBe(
      "locked",
    );

    const high = createFighterProfile({ skills: { jab: 50 } });
    expect(isActionUnlocked("jab_body", high, DEFAULT_SKILL_CONFIG).status).toBe(
      "notLearned",
    );
    expect(
      isActionUnlocked("jab_fuerte", high, DEFAULT_SKILL_CONFIG).status,
    ).toBe("notLearned");

    const learned = createFighterProfile({
      skills: { jab: 50, jab_fuerte: 10 },
    });
    expect(
      isActionUnlocked("jab_fuerte", learned, DEFAULT_SKILL_CONFIG).status,
    ).toBe("learned");
    expect(
      isActionUnlocked("jab_power_snap", learned, DEFAULT_SKILL_CONFIG).status,
    ).toBe("locked");
  });

  it("defense roots are learnable until present in skills", () => {
    const empty = createFighterProfile({ skills: {} });
    expect(isActionUnlocked("esquiva", empty, DEFAULT_SKILL_CONFIG).status).toBe(
      "notLearned",
    );
    expect(
      isActionUnlocked("juegoPies", empty, DEFAULT_SKILL_CONFIG).status,
    ).toBe("notLearned");
    const known = createFighterProfile({ skills: { esquiva: 20 } });
    expect(isActionUnlocked("esquiva", known, DEFAULT_SKILL_CONFIG).status).toBe(
      "learned",
    );
    expect(
      isActionUnlocked("esquiva_adelante", known, DEFAULT_SKILL_CONFIG).status,
    ).toBe("locked");
    const ready = createFighterProfile({ skills: { esquiva: 40 } });
    expect(
      isActionUnlocked("esquiva_adelante", ready, DEFAULT_SKILL_CONFIG).status,
    ).toBe("notLearned");
  });

  it("locked children are not trainable in sessions", () => {
    const p = createFighterProfile({ skills: { jab: 30 } });
    const locked = sessionTargetOptions(p, "saco").find((o) => o.id === "jab_body");
    expect(locked?.status).toBe("locked");
    expect(
      validateSession(p, {
        type: "saco",
        target: { kind: "move", id: "jab_body" },
      }),
    ).toMatch(/jab/i);

    const unlocked = createFighterProfile({
      skills: { jab: 50, jab_body: 10 },
    });
    expect(
      validateSession(unlocked, {
        type: "saco",
        target: { kind: "move", id: "jab_body" },
      }),
    ).toBeNull();
    const trained = applySession(unlocked, {
      type: "saco",
      target: { kind: "move", id: "jab_body" },
    });
    expect(trained.ok).toBe(true);
    if (trained.ok) {
      expect(trained.profile.skills.jab_body!).toBeGreaterThan(10);
    }
  });

  it("node view reports progress and unlock state", () => {
    const skills = { jab: 50, jab_body: 40 };
    const root = skillTreeNodeView("jab", skills)!;
    expect(root.unlocked).toBe(true);
    expect(root.progress).toBe(50);
    expect(root.trainable).toBe(true);

    const body = skillTreeNodeView("jab_body", skills)!;
    expect(body.unlocked).toBe(true);
    expect(body.progress).toBe(40);

    const liver = skillTreeNodeView("jab_body_liver", skills)!;
    expect(liver.unlocked).toBe(false);
    expect(liver.trainable).toBe(false);
  });
});
