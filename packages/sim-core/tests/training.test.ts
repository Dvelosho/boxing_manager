import { describe, expect, it } from "vitest";
import {
  addDays,
  advanceCareerDays,
  ageBracket,
  applySession,
  clampCreateAge,
  daysBetween,
  ensureTrainingFields,
  isPreFightDay,
  runTrainingPlan,
  sessionTargetOptions,
  skillGainAmount,
  statGainAmount,
  trainingConfig,
  trainingHorizon,
  validateDay,
  validateSession,
  type TrainingSession,
} from "../src/training.js";
import { createFighterProfile } from "../src/unlocks.js";
import { learnableCombos, starterCombos } from "../src/combos.js";

function boxer(over: Parameters<typeof createFighterProfile>[0] = {}) {
  return ensureTrainingFields(
    createFighterProfile({
      age: 27,
      baseStats: { fuerza: 50, agilidad: 50, vitalidad: 50 },
      skills: { jab: 20, cross: 20 },
      learnedStances: ["orthodox", "southpaw"],
      learnedGuards: ["alta", "baja"],
      ...over,
    }),
  );
}

const saco = (id: string): TrainingSession => ({
  type: "saco",
  target: { kind: "move", id },
});

function apply(p: ReturnType<typeof boxer>, s: TrainingSession) {
  const res = applySession(p, s);
  if (!res.ok) throw new Error(res.reason);
  return res;
}

describe("ganancia de skills con rendimientos decrecientes", () => {
  it("unas 60 sesiones llevan un golpe de skill 20 a 70", () => {
    let p = boxer();
    for (let i = 0; i < 60; i++) p = apply(p, saco("jab")).profile;
    expect(p.skills.jab).toBeGreaterThan(68);
    expect(p.skills.jab).toBeLessThan(72);
  });

  it("la ganancia por sesión baja a medida que sube el skill", () => {
    const g = [10, 30, 50, 70, 90].map((s) => skillGainAmount(s));
    for (let i = 1; i < g.length; i++) expect(g[i]!).toBeLessThan(g[i - 1]!);
  });

  it("nunca pasa del máximo", () => {
    let p = boxer({ skills: { jab: 99.9, cross: 20 } });
    for (let i = 0; i < 20; i++) p = apply(p, saco("jab")).profile;
    expect(p.skills.jab).toBeLessThanOrEqual(trainingConfig.skillGain.maxSkill);
  });

  it("los stats suben más lento que los skills", () => {
    expect(statGainAmount(50)).toBeLessThan(skillGainAmount(50));
    let p = boxer();
    for (let i = 0; i < 60; i++) {
      p = apply(p, { type: "pesas" }).profile;
    }
    expect(p.baseStats.fuerza - 50).toBeGreaterThan(5);
    expect(p.baseStats.fuerza - 50).toBeLessThan(25);
  });

  it("no muta el perfil de entrada", () => {
    const p = boxer();
    const snapshot = JSON.stringify(p);
    apply(p, saco("jab"));
    expect(JSON.stringify(p)).toBe(snapshot);
  });

  it("es determinista", () => {
    const run = () => {
      let p = boxer();
      for (let i = 0; i < 10; i++) p = apply(p, saco("cross")).profile;
      return p;
    };
    expect(run()).toEqual(run());
  });
});

describe("tipos de sesión", () => {
  it("pesas, cuerda y cardio suben fuerza, agilidad y vitalidad", () => {
    const p = boxer();
    expect(apply(p, { type: "pesas" }).profile.baseStats.fuerza).toBeGreaterThan(50);
    expect(apply(p, { type: "cuerda" }).profile.baseStats.agilidad).toBeGreaterThan(50);
    expect(apply(p, { type: "cardio" }).profile.baseStats.vitalidad).toBeGreaterThan(50);
    const rest = apply(p, { type: "descanso" });
    expect(rest.profile.baseStats).toEqual(p.baseStats);
    expect(rest.profile.skills).toEqual(p.skills);
    expect(rest.report.mode).toBe("rest");
  });

  it("sparring reparte ganancia entre varios skills y postura/guardia", () => {
    const p = boxer();
    const r = apply(p, { type: "sparring" });
    expect(r.profile.skills.jab).toBeGreaterThan(20);
    expect(r.profile.skills.cross).toBeGreaterThan(20);
    expect(r.profile.aptitudes.stance_orthodox).toBeGreaterThan(
      p.aptitudes.stance_orthodox!,
    );
    expect(r.profile.aptitudes.guard_alta).toBeGreaterThan(
      p.aptitudes.guard_alta!,
    );
    expect(r.profile.combosSkill).toBeGreaterThan(p.combosSkill);
    expect(r.report.skillGains.jab!).toBeLessThan(
      apply(p, saco("jab")).report.skillGains.jab!,
    );
  });

  it("drills defensivos suben esquiva, bloqueo, juego de pies y guardia", () => {
    const p = boxer();
    const r = apply(p, { type: "defensivo" }).profile;
    for (const key of [
      "defense_esquiva",
      "defense_bloqueo",
      "defense_juego_pies",
      "guard_alta",
      "guard_baja",
    ]) {
      expect(r.aptitudes[key]!).toBeGreaterThan(p.aptitudes[key]!);
    }
  });

  it("pelea de sombra entrena la postura elegida", () => {
    const p = boxer();
    const r = apply(p, {
      type: "sombra",
      target: { kind: "stance", id: "southpaw" },
    }).profile;
    expect(r.aptitudes.stance_southpaw!).toBeGreaterThan(
      p.aptitudes.stance_southpaw!,
    );
    expect(r.aptitudes.stance_orthodox).toBe(p.aptitudes.stance_orthodox);
  });

  it("saco de combo sube combos y los golpes del combo", () => {
    const skills = { jab: 30, cross: 30 };
    const p = boxer({
      skills,
      learnedCombos: starterCombos(skills, 10, "estilista"),
      combosSkill: 10,
    });
    expect(p.learnedCombos).toContain("jab_cross");
    const r = apply(p, {
      type: "saco",
      target: { kind: "combo", id: "jab_cross" },
    });
    expect(r.profile.combosSkill).toBeGreaterThan(10);
    expect(r.profile.skills.jab).toBeGreaterThan(30);
  });

  it("valida objetivos", () => {
    const p = boxer();
    expect(validateSession(p, { type: "saco" })).toMatch(/objetivo/i);
    expect(validateSession(p, { type: "pesas", target: { kind: "move", id: "jab" } })).not.toBeNull();
    expect(
      validateSession(p, { type: "sombra", target: { kind: "move", id: "jab" } }),
    ).not.toBeNull();
    expect(validateSession(p, { type: "sparring" })).toBeNull();
    expect(validateSession(p, { type: "saco", target: { kind: "move", id: "hook" } })).toBeNull();
    expect(validateSession(p, { type: "saco", target: { kind: "move", id: "overhand" } })).toMatch(
      /cross a 100/,
    );
  });
});

describe("aprendizaje", () => {
  it("un golpe básico se aprende tras las sesiones requeridas y arranca con skill inicial", () => {
    let p = boxer();
    const target = { kind: "move" as const, id: "hook" };
    const learnSession: TrainingSession = { type: "saco", target };
    const required = trainingConfig.learn.sessionsRequired.move.basic;
    const mult = ageBracket(p.age).learnMult;
    const needed = Math.ceil(required / mult);
    for (let i = 0; i < needed - 1; i++) {
      const r = apply(p, learnSession);
      expect(r.report.mode).toBe("learn");
      p = r.profile;
      expect(p.skills.hook).toBeUndefined();
    }
    const last = apply(p, learnSession);
    expect(last.report.learned).toEqual(target);
    expect(last.profile.skills.hook).toBe(trainingConfig.initial.newMoveSkill);
    expect(last.profile.learningProgress["move:hook"]).toBeUndefined();
  });

  it("los golpes intermedios exigen los requisitos de skill del catálogo", () => {
    const p = boxer({
      skills: { jab: 20, cross: 100 },
      baseStats: { fuerza: 60, agilidad: 50, vitalidad: 50 },
    });
    const opt = sessionTargetOptions(p, "saco").find((o) => o.id === "overhand");
    expect(opt?.status).toBe("learnable");
    const locked = sessionTargetOptions(boxer(), "saco").find((o) => o.id === "overhand");
    expect(locked?.status).toBe("locked");
    expect(locked?.reason).toMatch(/cross/);
  });

  it("los combos se aprenden con la API de desbloqueo y respetan sus requisitos", () => {
    let p = boxer({
      skills: { jab: 45, cross: 45, hook: 45 },
      combosSkill: 10,
      learnedCombos: [],
    });
    const learnable = learnableCombos(p).map((c) => c.id);
    expect(learnable).toContain("jab_cross");
    const target = { kind: "combo" as const, id: "jab_cross" };
    for (let i = 0; i < 6 && !p.learnedCombos.includes("jab_cross"); i++) {
      p = apply(p, { type: "saco", target }).profile;
    }
    expect(p.learnedCombos).toContain("jab_cross");
    const locked = sessionTargetOptions(p, "saco").find((o) => o.id === "jab_cross_uppercut");
    expect(locked?.status).toBe("locked");
  });

  it("posturas y guardias con requisitos de aptitud se aprenden en sombra/sparring", () => {
    let p = boxer();
    const stance = sessionTargetOptions(p, "sombra").find((o) => o.id === "peekaboo");
    expect(stance?.status).toBe("locked");
    for (let i = 0; i < 30; i++) p = apply(p, { type: "defensivo" }).profile;
    expect(p.aptitudes.defense_bloqueo!).toBeGreaterThan(25);
    const target = { kind: "stance" as const, id: "peekaboo" };
    for (let i = 0; i < 6 && !p.learnedStances.includes("peekaboo"); i++) {
      p = apply(p, { type: "sombra", target }).profile;
    }
    expect(p.learnedStances).toContain("peekaboo");
    expect(p.aptitudes.stance_peekaboo).toBe(trainingConfig.initial.aptitudes.stance);

    const guard = { kind: "guard" as const, id: "media" };
    for (let i = 0; i < 8 && !p.learnedGuards.includes("media"); i++) {
      p = apply(p, { type: "sparring", target: guard }).profile;
    }
    expect(p.learnedGuards).toContain("media");
  });

  it("el progreso de aprendizaje persiste entre sesiones", () => {
    const p = apply(boxer(), saco("hook")).profile;
    expect(p.learningProgress["move:hook"]).toBeGreaterThan(0);
  });
});

describe("curva de edad", () => {
  it("define 4 franjas con aprendizaje rápido de joven y declive físico de veterano", () => {
    const young = ageBracket(20);
    const peak = ageBracket(27);
    const vet = ageBracket(38);
    expect(young.id).not.toBe(peak.id);
    expect(young.learnMult).toBeGreaterThan(peak.learnMult);
    expect(peak.statGainMult).toBeGreaterThan(young.statGainMult);
    expect(peak.statGainMult).toBeGreaterThan(ageBracket(33).statGainMult);
    expect(vet.statGainMult).toBeLessThan(ageBracket(33).statGainMult);
    expect(ageBracket(33).birthday.agilidad).toBeLessThan(0);
    expect(vet.birthday.fuerza).toBeLessThan(ageBracket(33).birthday.fuerza);
  });

  it("1 año de edad = 30 días de carrera", () => {
    const p = boxer({ age: 22, careerDays: 0 });
    const r29 = advanceCareerDays(p, 29);
    expect(r29.profile.age).toBe(22);
    expect(r29.birthdays).toHaveLength(0);
    const r30 = advanceCareerDays(p, 30);
    expect(r30.profile.age).toBe(23);
    expect(r30.birthdays).toEqual([{ day: 30, age: 23 }]);
    expect(advanceCareerDays(p, 90).profile.age).toBe(25);
  });

  it("cumpleaños de veterano bajan stats y los de joven los suben", () => {
    const old = advanceCareerDays(boxer({ age: 37 }), 30).profile;
    expect(old.baseStats.agilidad).toBeLessThan(50);
    expect(old.baseStats.fuerza).toBeLessThan(50);
    const young = advanceCareerDays(boxer({ age: 19 }), 30).profile;
    expect(young.baseStats.fuerza).toBeGreaterThan(50);
  });

  it("el joven aprende más rápido; el pico gana más stats", () => {
    const young = apply(boxer({ age: 20 }), saco("jab")).report.skillGains.jab!;
    const peak = apply(boxer({ age: 27 }), saco("jab")).report.skillGains.jab!;
    expect(young).toBeGreaterThan(peak);
    const statYoung = apply(boxer({ age: 20 }), { type: "pesas" }).report.statGains.fuerza!;
    const statPeak = apply(boxer({ age: 27 }), { type: "pesas" }).report.statGains.fuerza!;
    const statVet = apply(boxer({ age: 38 }), { type: "pesas" }).report.statGains.fuerza!;
    expect(statPeak).toBeGreaterThan(statYoung);
    expect(statVet).toBeLessThan(statYoung);
  });

  it("limita la edad de creación a 18–40", () => {
    expect(clampCreateAge(10)).toBe(18);
    expect(clampCreateAge(55)).toBe(40);
    expect(clampCreateAge(30)).toBe(30);
  });
});

describe("agenda y calendario", () => {
  it("fechas ISO sin Date.now", () => {
    expect(addDays("2026-11-26", 5)).toBe("2026-12-01");
    expect(daysBetween("2026-11-26", "2026-12-01")).toBe(5);
    expect(trainingHorizon("2026-11-26", ["2026-11-20", "2026-12-10", "2026-12-01"])).toBe(5);
    expect(trainingHorizon("2026-11-26", ["2026-11-26"])).toBeNull();
  });

  it("máximo 2 sesiones por día", () => {
    const three = [{ type: "pesas" }, { type: "cardio" }, { type: "cuerda" }] as TrainingSession[];
    expect(validateDay(three.slice(0, 2))).toBeNull();
    expect(validateDay(three)).toMatch(/Máximo 2/);
  });

  it("el día previo a la pelea es solo descanso", () => {
    expect(validateDay([{ type: "pesas" }], { preFight: true })).toMatch(/descanso/);
    expect(validateDay([{ type: "descanso" }], { preFight: true })).toBeNull();
    expect(isPreFightDay("2026-11-29", ["2026-11-30"])).toBe(true);
    expect(isPreFightDay("2026-11-28", ["2026-11-30"])).toBe(false);
  });

  it("runTrainingPlan rechaza entrenar en la víspera y pasarse de la pelea", () => {
    const p = boxer();
    const work: TrainingSession[] = [{ type: "pesas" }];
    const days = [{ sessions: work }, { sessions: work }, { sessions: work }];
    const bad = runTrainingPlan(p, days, {
      startDate: "2026-11-26",
      fightDates: ["2026-11-29"],
    });
    expect(bad.ok).toBe(false);
    const ok = runTrainingPlan(
      p,
      [{ sessions: work }, { sessions: work }, { sessions: [{ type: "descanso" }] }],
      { startDate: "2026-11-26", fightDates: ["2026-11-29"] },
    );
    expect(ok.ok).toBe(true);
    const tooLong = runTrainingPlan(p, [...days, { sessions: [] }], {
      startDate: "2026-11-26",
      fightDates: ["2026-11-29"],
    });
    expect(tooLong.ok).toBe(false);
  });

  it("runTrainingPlan envejece, resume ganancias y es determinista", () => {
    const p = boxer({ age: 22, careerDays: 25 });
    const day = { sessions: [saco("jab"), { type: "pesas" as const }] };
    const days = Array.from({ length: 10 }, () => day);
    const a = runTrainingPlan(p, days, { startDate: "2026-11-26" });
    const b = runTrainingPlan(p, days, { startDate: "2026-11-26" });
    expect(a).toEqual(b);
    if (!a.ok) throw new Error(a.reason);
    expect(a.report.sessionsDone).toBe(20);
    expect(a.report.skills.jab!.to).toBeGreaterThan(a.report.skills.jab!.from);
    expect(a.report.stats.fuerza!.to).toBeGreaterThan(a.report.stats.fuerza!.from);
    expect(a.report.birthdays).toEqual([{ day: 5, age: 23 }]);
    expect(a.profile.careerDays).toBe(35);
    expect(a.report.endDate).toBe("2026-12-06");
  });

  it("una sesión inválida en la agenda anula todo el plan", () => {
    const res = runTrainingPlan(boxer(), [
      { sessions: [{ type: "pesas" }] },
      { sessions: [{ type: "saco" }] },
    ]);
    expect(res.ok).toBe(false);
  });
});
