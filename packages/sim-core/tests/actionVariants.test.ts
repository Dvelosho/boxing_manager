import { describe, expect, it } from "vitest";
import { actionPreview } from "../src/actionPreview.js";
import { getCatalogAction } from "../src/catalog.js";
import { createFighterProfile, isActionUnlocked, DEFAULT_SKILL_CONFIG } from "../src/unlocks.js";
import { ENGINE_VERSION } from "../src/engineVersion.js";

describe("strong / defense action variants", () => {
  it("bakes +30% damage and +40% energy vs base; ritmoBonus 2", () => {
    const jab = getCatalogAction("jab")!;
    const fuerte = getCatalogAction("jab_fuerte")!;
    expect(fuerte.variantOf).toBe("jab");
    expect(fuerte.baseDamage).toBe(Math.round(jab.baseDamage! * 1.3));
    expect(fuerte.baseEnergyCost).toBe(Math.round(jab.baseEnergyCost! * 1.4));
    expect(fuerte.ritmoBonus).toBe(2);
    expect(getCatalogAction("esquiva_adelante")?.distanceDelta).toBe(-1);
  });

  it("unlocks fuerte when parent skill ≥ 40; still needs own skill entry", () => {
    const low = createFighterProfile({ skills: { jab: 39 } });
    const high = createFighterProfile({ skills: { jab: 40 } });
    expect(
      isActionUnlocked("jab_fuerte", low, DEFAULT_SKILL_CONFIG).status,
    ).toBe("locked");
    expect(
      isActionUnlocked("jab_fuerte", high, DEFAULT_SKILL_CONFIG).status,
    ).toBe("notLearned");
    const learned = createFighterProfile({
      skills: { jab: 40, jab_fuerte: 15 },
    });
    expect(
      isActionUnlocked("jab_fuerte", learned, DEFAULT_SKILL_CONFIG).status,
    ).toBe("learned");
  });

  it("defense tree roots need skills; branches unlock at parent 40", () => {
    const p = createFighterProfile({ skills: { jab: 30 } });
    expect(isActionUnlocked("esquiva", p, DEFAULT_SKILL_CONFIG).status).toBe(
      "notLearned",
    );
    expect(
      isActionUnlocked("esquiva_adelante", p, DEFAULT_SKILL_CONFIG).status,
    ).toBe("locked");
    const withRoot = createFighterProfile({ skills: { esquiva: 40 } });
    expect(
      isActionUnlocked("esquiva_adelante", withRoot, DEFAULT_SKILL_CONFIG).status,
    ).toBe("notLearned");
    const trained = createFighterProfile({
      skills: { esquiva: 40, esquiva_adelante: 20 },
    });
    expect(
      isActionUnlocked("esquiva_adelante", trained, DEFAULT_SKILL_CONFIG).status,
    ).toBe("learned");
  });

  it("actionPreview shows formula + damage/energy", () => {
    const preview = actionPreview("jab_fuerte")!;
    expect(preview.formula).toMatch(/daño/);
    expect(preview.formula).toMatch(/energía/);
    expect(preview.formula).toMatch(/ritmo \+2/);
    expect(preview.damage).toBe(16);
    expect(preview.energy).toBe(7);
    expect(actionPreview("jab")!.validDistances).toEqual(["mid", "long"]);
    expect(actionPreview("hook")!.validDistances).toEqual(["close", "mid"]);
    expect(actionPreview("footwork_in")!.distanceDelta).toBe(-1);
  });

  it("does not require ENGINE_VERSION bump for new action ids alone", () => {
    // Slot percents bumped the engine to 4; variants remain additive ids.
    expect(ENGINE_VERSION).toBeGreaterThanOrEqual(3);
  });
});
