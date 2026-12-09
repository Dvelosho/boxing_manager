import { describe, expect, it } from "vitest";
import {
  BONUS_CHANNELS,
  bonusGainMult,
  bonusLearnMult,
  bonusesConfig,
  bonusWeight,
  NO_BONUS,
  resolveSessionBonus,
  type BonusSource,
} from "../src/bonuses.js";
import {
  applySession,
  ensureTrainingFields,
  runTrainingPlan,
  sessionBonusChannels,
  skillGainAmount,
  type TrainingSession,
} from "../src/training.js";
import { createFighterProfile } from "../src/unlocks.js";

function boxer(skills: Record<string, number> = { jab: 20, cross: 20 }) {
  return ensureTrainingFields(
    createFighterProfile({
      age: 27,
      baseStats: { fuerza: 50, agilidad: 50, vitalidad: 50 },
      skills,
      learnedStances: ["orthodox", "southpaw"],
      learnedGuards: ["alta", "baja"],
    }),
  );
}

const saco: TrainingSession = { type: "saco", target: { kind: "move", id: "jab" } };

const sacoSource = (gain: number, learn = 0): BonusSource => ({
  id: "t",
  label: "Saco de prueba",
  rules: [{ sessions: ["saco"], channels: ["move", "combo"], gain, learn }],
});

function gainOf(skill: number, bonus = NO_BONUS): number {
  const res = applySession(boxer({ jab: skill }), saco, bonus);
  if (!res.ok) throw new Error(res.reason);
  return res.report.skillGains.jab ?? 0;
}

describe("bonus curve", () => {
  const { curve } = bonusesConfig;

  it("never decreases with the skill and is flat before the first point", () => {
    let prev = bonusWeight(0);
    for (let skill = 1; skill <= 100; skill++) {
      const w = bonusWeight(skill);
      expect(w).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = w;
    }
    expect(bonusWeight(0)).toBe(curve[0]!.weight);
    expect(bonusWeight(1000)).toBe(curve[curve.length - 1]!.weight);
  });

  it("weighs more above 60 than in the 40–60 stretch", () => {
    for (const low of [40, 45, 50, 55]) {
      for (const high of [65, 75, 85, 100]) {
        expect(bonusWeight(high)).toBeGreaterThan(bonusWeight(low));
      }
    }
    expect(bonusWeight(60)).toBeGreaterThan(bonusWeight(40));
  });

  it("gives a bigger multiplier in the high stretch for the same bonus", () => {
    const bonus = resolveSessionBonus([sacoSource(0.2)], "saco");
    expect(bonusGainMult(bonus, "move", 80)).toBeGreaterThan(
      bonusGainMult(bonus, "move", 50),
    );
    expect(bonusGainMult(bonus, "move", 50)).toBeGreaterThan(1);
  });

  it("is a curve of interpolated points (value between the neighbours)", () => {
    for (let i = 1; i < curve.length; i++) {
      const a = curve[i - 1]!;
      const b = curve[i]!;
      const mid = bonusWeight((a.skill + b.skill) / 2);
      expect(mid).toBeCloseTo((a.weight + b.weight) / 2, 9);
    }
  });
});

describe("resolveSessionBonus", () => {
  it("only applies to the session types and channels of each rule", () => {
    const sources: BonusSource[] = [
      sacoSource(0.1, 0.1),
      {
        id: "fisico",
        label: "Físico",
        rules: [{ channels: ["stat"], gain: 0.2 }],
      },
    ];
    const sacoBonus = resolveSessionBonus(sources, "saco");
    expect(sacoBonus.gain.move).toBeCloseTo(0.1, 9);
    expect(sacoBonus.gain.stat).toBeCloseTo(0.2, 9);
    expect(sacoBonus.sources.map((s) => s.id)).toEqual(["t", "fisico"]);

    const pesas = resolveSessionBonus(sources, "pesas");
    expect(pesas.gain.move).toBeUndefined();
    expect(pesas.gain.stat).toBeCloseTo(0.2, 9);
    expect(pesas.sources.map((s) => s.id)).toEqual(["fisico"]);
  });

  it("caps the total per channel", () => {
    const many = Array.from({ length: 8 }, () => sacoSource(0.2, 0.2));
    const bonus = resolveSessionBonus(many, "saco");
    expect(bonus.gain.move).toBe(bonusesConfig.caps.gain);
    expect(bonus.learn.move).toBe(bonusesConfig.caps.learn);
  });

  it("learning bonuses skip defense and stats", () => {
    const all: BonusSource = { id: "g", label: "General", rules: [{ gain: 0.1, learn: 0.1 }] };
    const bonus = resolveSessionBonus([all], "sparring");
    expect(bonus.learn.defense).toBeUndefined();
    expect(bonus.learn.stat).toBeUndefined();
    expect(bonus.learn.move).toBeCloseTo(0.1, 9);
    expect(BONUS_CHANNELS.every((ch) => bonus.gain[ch] !== undefined)).toBe(true);
    expect(bonusLearnMult(bonus, "move")).toBeCloseTo(1.1, 9);
  });
});

describe("bonus in training", () => {
  const bonus = resolveSessionBonus([sacoSource(0.2, 0.2)], "saco");

  it("does nothing without a bonus (same result as before)", () => {
    expect(gainOf(30)).toBeCloseTo(skillGainAmount(30, 1), 4);
    const plain = applySession(boxer({ jab: 30 }), saco);
    const none = applySession(boxer({ jab: 30 }), saco, NO_BONUS);
    expect(plain).toEqual(none);
  });

  it("raises the gain of the trained skill", () => {
    for (const skill of [20, 45, 55, 70, 85]) {
      expect(gainOf(skill, bonus)).toBeGreaterThan(gainOf(skill));
    }
  });

  it("is worth more (relatively) at 60+ than at 40–60", () => {
    const relative = (skill: number) => gainOf(skill, bonus) / gainOf(skill) - 1;
    expect(relative(75)).toBeGreaterThan(relative(50));
    expect(relative(90)).toBeGreaterThan(relative(60));
    expect(relative(60)).toBeGreaterThan(relative(45));
  });

  it("keeps decreasing returns: boosted high skills still gain less than plain low ones", () => {
    expect(gainOf(80, bonus)).toBeLessThan(gainOf(45));
    expect(gainOf(60, bonus)).toBeLessThan(gainOf(40));
  });

  it("never exceeds the cap multiplier", () => {
    const capped = resolveSessionBonus(
      Array.from({ length: 10 }, () => sacoSource(0.3)),
      "saco",
    );
    const maxMult =
      1 + bonusesConfig.caps.gain * Math.max(...bonusesConfig.curve.map((p) => p.weight));
    for (const skill of [10, 50, 90]) {
      expect(gainOf(skill, capped) / gainOf(skill)).toBeLessThanOrEqual(maxMult + 1e-6);
    }
  });

  it("reports the extra points the bonus gave", () => {
    const res = applySession(boxer({ jab: 70 }), saco, bonus);
    if (!res.ok) throw new Error(res.reason);
    expect(res.report.bonusExtra).toBeCloseTo(gainOf(70, bonus) - gainOf(70), 3);
    const plain = applySession(boxer({ jab: 70 }), saco);
    if (!plain.ok) throw new Error(plain.reason);
    expect(plain.report.bonusExtra).toBe(0);
  });

  it("speeds up learning", () => {
    const learn: TrainingSession = { type: "saco", target: { kind: "move", id: "hook" } };
    const p = boxer({ jab: 30, cross: 30 });
    const a = applySession(p, learn);
    const b = applySession(p, learn, bonus);
    if (!a.ok || !b.ok) throw new Error("no se pudo aprender");
    expect(a.report.mode).toBe("learn");
    const key = "move:hook";
    expect(b.profile.learningProgress[key]).toBeGreaterThan(
      a.profile.learningProgress[key] ?? 0,
    );
    expect(b.report.bonusLearn).toBeGreaterThan(0);
  });

  it("is deterministic and rolls up in the plan report", () => {
    const days = [
      { sessions: [saco, saco] },
      { sessions: [saco, { type: "descanso" as const }] },
    ];
    const run = () =>
      runTrainingPlan(boxer({ jab: 65 }), days, {
        bonuses: [sacoSource(0.2, 0.2)],
      });
    const a = run();
    const b = run();
    expect(a).toEqual(b);
    if (!a.ok) throw new Error(a.reason);
    const base = runTrainingPlan(boxer({ jab: 65 }), days);
    if (!base.ok) throw new Error(base.reason);
    expect(a.report.bonus.sessions).toBe(3);
    expect(a.report.bonus.sources).toEqual(["Saco de prueba"]);
    expect(a.report.bonus.extraPoints).toBeGreaterThan(0);
    expect(base.report.bonus.extraPoints).toBe(0);
    expect(a.profile.skills.jab!).toBeGreaterThan(base.profile.skills.jab!);
  });
});

describe("sessionBonusChannels", () => {
  it("lists only the channels a session moves and what it can teach", () => {
    expect(sessionBonusChannels("pesas")).toEqual({ gain: ["stat"], learn: [] });
    expect(sessionBonusChannels("saco")).toEqual({
      gain: ["move", "combo"],
      learn: ["move", "combo"],
    });
    expect(sessionBonusChannels("sombra")).toEqual({
      gain: ["defense", "guard"],
      learn: [],
    });
    expect(sessionBonusChannels("defensivo").gain).toEqual([
      "defense",
      "guard",
      "move",
    ]);
    expect(sessionBonusChannels("descanso")).toEqual({ gain: [], learn: [] });
    expect(sessionBonusChannels("no-existe")).toEqual({ gain: [], learn: [] });
  });
});
