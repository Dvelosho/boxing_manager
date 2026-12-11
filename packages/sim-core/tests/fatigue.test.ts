import { describe, expect, it } from "vitest";
import {
  closeFatigueDay,
  combinedStartEnergy,
  dayRecovery,
  fatigueBand,
  fatigueConfig,
  fatigueDayKind,
  fatigueGainMult,
  fatigueStartEnergy,
  fightFatigueLoad,
  injuryChance,
  previewDayFatigue,
  rollsInjury,
  sessionLoad,
} from "../src/fatigue.js";
import { runTrainingPlan, type TrainingDay } from "../src/training.js";
import { createFighterProfile } from "../src/unlocks.js";

const pico = { vitalidad: 50, ageBracketId: "pico" };
const twoStats: TrainingDay = { sessions: [{ type: "pesas" }, { type: "cardio" }] };
const rest: TrainingDay = { sessions: [{ type: "descanso" }] };
const idle: TrainingDay = { sessions: [] };

describe("carga y recuperación", () => {
  it("la 2.ª sesión del día carga más y el descanso no carga", () => {
    expect(sessionLoad("sparring")).toBe(18);
    expect(sessionLoad("sparring", 1)).toBe(18 * fatigueConfig.secondSessionMult);
    expect(sessionLoad("descanso", 1)).toBe(0);
  });

  it("clasifica el día", () => {
    expect(fatigueDayKind([])).toBe("idle");
    expect(fatigueDayKind(["descanso"])).toBe("rest");
    expect(fatigueDayKind(["saco"])).toBe("one");
    expect(fatigueDayKind(["saco", "descanso"])).toBe("one");
    expect(fatigueDayKind(["saco", "pesas"])).toBe("two");
  });

  it("el descanso explícito recupera claramente más que un día sin programar", () => {
    expect(dayRecovery("rest", pico)).toBe(35);
    expect(dayRecovery("idle", pico)).toBe(20);
    expect(dayRecovery("rest", pico)).toBeGreaterThan(dayRecovery("idle", pico));
  });

  it("vitalidad y edad cambian la recuperación", () => {
    expect(dayRecovery("idle", { vitalidad: 75, ageBracketId: "pico" })).toBeGreaterThan(20);
    expect(dayRecovery("idle", { vitalidad: 50, ageBracketId: "veterano" })).toBeLessThan(20);
  });

  it("solo un descanso que deja fresco da el bonus del día siguiente", () => {
    expect(closeFatigueDay(40, ["descanso"], pico)).toEqual({ fatigue: 5, rested: true });
    expect(closeFatigueDay(40, [], pico)).toEqual({ fatigue: 20, rested: false });
    expect(closeFatigueDay(90, ["descanso"], pico).rested).toBe(false);
    expect(closeFatigueDay(3, ["descanso"], pico).fatigue).toBe(0);
  });
});

describe("efectos", () => {
  it("la ganancia baja linealmente desde 30 hasta el mínimo en 100", () => {
    expect(fatigueGainMult(0)).toBe(1);
    expect(fatigueGainMult(30)).toBe(1);
    expect(fatigueGainMult(100)).toBeCloseTo(fatigueConfig.gain.minMult);
    expect(fatigueGainMult(65)).toBeCloseTo(0.7);
  });

  it("la energía inicial de pelea baja con la fatiga y se combina con el pesaje", () => {
    expect(fatigueStartEnergy(20)).toBe(1);
    expect(fatigueStartEnergy(100)).toBeCloseTo(0.75);
    expect(combinedStartEnergy(undefined, 10)).toBeUndefined();
    expect(combinedStartEnergy(0.9, 0)).toBe(0.9);
    expect(combinedStartEnergy(0.7, 100)).toBeCloseTo(0.525, 1);
    expect(combinedStartEnergy(0.1, 100)).toBe(fatigueConfig.fight.minStartEnergy);
  });

  it("pelear suma fatiga (más si pierde por KO)", () => {
    expect(fightFatigueLoad(6)).toBe(32);
    expect(fightFatigueLoad(6, true)).toBe(42);
  });

  it("bandas", () => {
    expect(fatigueBand(0).id).toBe("fresco");
    expect(fatigueBand(45).id).toBe("cansado");
    expect(fatigueBand(60).id).toBe("muy_cansado");
    expect(fatigueBand(100).id).toBe("agotado");
  });

  it("riesgo de lesión desde 60, mayor en sparring y nunca en descanso", () => {
    expect(injuryChance(59, "saco")).toBe(0);
    expect(injuryChance(60, "saco")).toBeCloseTo(0.02);
    expect(injuryChance(80, "saco")).toBeCloseTo(0.05);
    expect(injuryChance(80, "sparring")).toBeCloseTo(0.075);
    expect(injuryChance(100, "descanso")).toBe(0);
  });

  it("la tirada de lesión es determinista", () => {
    const seed = { boxerId: "b1", date: "2026-03-01", slot: 0 };
    expect(rollsInjury(90, "sparring", seed)).toBe(rollsInjury(90, "sparring", seed));
    expect(rollsInjury(10, "sparring", seed)).toBe(false);
  });

  it("preview de un día", () => {
    const p = previewDayFatigue(20, ["pesas", "cardio"], true);
    expect(p.after).toBe(20 + 12 + 15);
    expect(p.mults[0]).toBeCloseTo(fatigueConfig.gain.restedBonus);
    expect(p.mults[1]).toBeCloseTo(fatigueGainMult(32));
  });
});

describe("runTrainingPlan con fatiga", () => {
  const profile = () =>
    createFighterProfile({ baseStats: { fuerza: 50, agilidad: 50, vitalidad: 50 }, age: 26 });

  it("acumula fatiga entrenando 2 sesiones todos los días", () => {
    const res = runTrainingPlan(profile(), [twoStats, twoStats, twoStats]);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    // 0 → 27 → −6 = 21 → 48 → 42 → 69 → 63 (vitality grows a bit: ~62.95)
    expect(res.report.fatigue?.to).toBeCloseTo(63, 0);
    expect(res.profile.fatigue).toBe(res.report.fatigue?.to);
    expect(res.report.days[2]!.sessions[0]!.fatigueMult).toBeLessThan(1);
  });

  it("closeLastDay=false deja la carga del último día sin recuperar", () => {
    const res = runTrainingPlan(profile(), [twoStats], { fatigue: { closeLastDay: false } });
    expect(res.ok && res.profile.fatigue).toBe(27);
  });

  it("descansar rinde: el día después de descansar gana un 10 % más", () => {
    const fresh = runTrainingPlan(profile(), [idle, twoStats]);
    const rested = runTrainingPlan(profile(), [rest, twoStats]);
    expect(fresh.ok && rested.ok).toBe(true);
    if (!fresh.ok || !rested.ok) return;
    const gain = (r: typeof fresh) =>
      r.ok ? r.profile.baseStats.fuerza - 50 : 0;
    expect(gain(rested) / gain(fresh)).toBeCloseTo(1.1, 2);
    expect(rested.report.days[1]!.sessions[0]!.fatigueMult).toBeCloseTo(1.1);
  });

  it("restedOn aplica el bonus al primer día del plan", () => {
    const res = runTrainingPlan(profile(), [twoStats], {
      startDate: "2026-03-01",
      fatigue: { restedOn: "2026-03-01" },
    });
    expect(res.ok && res.report.days[0]!.sessions[0]!.fatigueMult).toBeCloseTo(1.1);
  });

  it("menos ganancia con fatiga alta", () => {
    const tired = runTrainingPlan({ ...profile(), fatigue: 90 }, [twoStats]);
    const fresh = runTrainingPlan(profile(), [twoStats]);
    if (!tired.ok || !fresh.ok) throw new Error("plan");
    expect(tired.profile.baseStats.fuerza - 50).toBeLessThan(
      (fresh.profile.baseStats.fuerza - 50) * 0.6,
    );
  });

  it("una lesión por sobreentrenamiento corta el resto del plan", () => {
    // Search a deterministic seed that hurts him on the first session.
    let boxerId = "";
    for (let i = 0; i < 500 && !boxerId; i++) {
      if (rollsInjury(100, "sparring", { boxerId: `b${i}`, date: "2026-03-01", slot: 0 })) {
        boxerId = `b${i}`;
      }
    }
    expect(boxerId).not.toBe("");
    const days: TrainingDay[] = [
      { sessions: [{ type: "sparring" }, { type: "pesas" }] },
      { sessions: [{ type: "pesas" }] },
    ];
    const res = runTrainingPlan({ ...profile(), fatigue: 100 }, days, {
      startDate: "2026-03-01",
      fatigue: { boxerId },
    });
    if (!res.ok) throw new Error(res.reason);
    expect(res.report.injury).toMatchObject({
      severity: "leve",
      source: "sobreentrenamiento",
      date: "2026-03-01",
      untilDate: "2026-03-04",
      sessionType: "sparring",
    });
    expect(res.report.days[0]!.injured).toBe(true);
    expect(res.report.sessionsDone).toBe(1);
  });

  it("sin boxerId no hay tirada de lesión", () => {
    const res = runTrainingPlan({ ...profile(), fatigue: 100 }, [twoStats], {
      startDate: "2026-03-01",
    });
    expect(res.ok && res.report.injury).toBeUndefined();
  });
});
