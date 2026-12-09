import { describe, expect, it } from "vitest";
import {
  ACTION_ID_ALIASES,
  actionIdFamily,
  canonicalActionId,
  canonicalizeSkills,
} from "../src/actionAliases.js";
import { parseRoundPlan } from "../src/types.js";

describe("action aliases (Lote E)", () => {
  it("maps legacy plan ids to cross/hook", () => {
    expect(canonicalActionId("directo")).toBe("cross");
    expect(canonicalActionId("gancho")).toBe("hook");
    expect(canonicalActionId("jab")).toBe("jab");
    expect(ACTION_ID_ALIASES.directo).toBe("cross");
  });

  it("RoundPlanSchema freezes postura and rewrites slots", () => {
    const plan = parseRoundPlan({
      postura: "southpaw",
      guardia: "alta",
      slot1: "directo",
      slot2: "gancho",
      slot3: null,
    });
    expect(plan.postura).toBe("orthodox");
    expect(plan.slot1).toBe("cross");
    expect(plan.slot2).toBe("hook");
  });

  it("folds legacy skill keys into canonical ones", () => {
    expect(canonicalizeSkills({ directo: 40, cross: 55, gancho: 30 })).toEqual({
      cross: 55,
      hook: 30,
    });
  });

  it("actionIdFamily covers both names", () => {
    expect(actionIdFamily("directo").sort()).toEqual(["cross", "directo"]);
    expect(actionIdFamily("hook").sort()).toEqual(["gancho", "hook"]);
  });
});
