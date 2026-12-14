import { describe, expect, it } from "vitest";
import { weightClasses } from "../src/body.js";
import { initialGymState } from "../src/gym.js";
import { addMail, emptyMailbox, mailConfig, type ScoutMail } from "../src/mail.js";
import {
  advanceScouting,
  bestQualityOf,
  bestScout,
  emptyScouting,
  generateReport,
  getScout,
  listScouts,
  markDismissed,
  markSigned,
  missionId,
  missionSeed,
  nextQualityCap,
  normalizeScouting,
  openReports,
  qualityCapFor,
  qualityIds,
  scoutFindScore,
  scoutingConfig,
  scoutingFindBonus,
  scoutUnlocked,
  startMission,
  type ScoutMission,
  type ScoutReport,
} from "../src/scouting.js";
import { generateRival } from "../src/rivals.js";
import { addDays } from "../src/training.js";

const GYM = "gym-1";
const DATE = "2026-03-02";
const CLASSES = weightClasses().map((c) => c.id);

/** A report with the gym famous enough for any prospect, unless `gymPopularity` says otherwise. */
function report(
  scoutId: string,
  n: number,
  weightClass: string | null = null,
  gymPopularity = 100,
): ScoutReport {
  return generateReport({
    seedKey: "uid:gym-1",
    missionId: missionId(GYM, n),
    scoutId,
    weightClass,
    date: DATE,
    gymPopularity,
  });
}

function reports(scoutId: string, count = 120, gymPopularity = 100): ScoutReport[] {
  return Array.from({ length: count }, (_, i) => report(scoutId, i + 1, null, gymPopularity));
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const total = (r: ScoutReport) => r.prospect.fuerza + r.prospect.agilidad + r.prospect.vitalidad;
const skillAvg = (r: ScoutReport) => {
  const v = Object.values(r.prospect.skills);
  return v.reduce((a, b) => a + b, 0) / v.length;
};
const widthOf = (r: [number, number]) => r[1] - r[0];

function rich(popularity = 100, cash = 5000) {
  return { ...initialGymState(DATE, cash), popularity };
}

describe("scout reports", () => {
  it("is deterministic by gym key and mission, and changes with either", () => {
    expect(report("regional", 3)).toEqual(report("regional", 3));
    expect(report("regional", 4)).not.toEqual(report("regional", 3));
    const other = generateReport({
      seedKey: "otro:gym",
      missionId: missionId(GYM, 3),
      scoutId: "regional",
      weightClass: null,
      date: DATE,
      gymPopularity: 100,
    });
    expect(other.prospect.id).not.toBe(report("regional", 3).prospect.id);
  });

  it("finds a young boxer (17 to 19) with a fresh record", () => {
    const [lo, hi] = scoutingConfig.age;
    for (const r of reports("barrio")) {
      expect(r.prospect.age).toBeGreaterThanOrEqual(lo);
      expect(r.prospect.age).toBeLessThanOrEqual(hi);
      expect(r.prospect.id.startsWith("prospecto-")).toBe(true);
      expect(r.prospect.wins + r.prospect.losses).toBeLessThanOrEqual(scoutingConfig.base.fights[1]);
      expect(Object.keys(r.prospect.skills)).toHaveLength(scoutingConfig.base.moveCount);
    }
  });

  it("always uses the single playable weight class", () => {
    for (const c of CLASSES) expect(report("barrio", 1, c).prospect.weightClass).toBe("welter");
    const seen = new Set(reports("barrio").map((r) => r.prospect.weightClass));
    expect([...seen]).toEqual(["welter"]);
  });

  it("reports ranges that contain the real values, as wide as the scout allows", () => {
    for (const scout of listScouts()) {
      for (const r of reports(scout.id, 60)) {
        const { prospect: p, ranges } = r;
        const checks: [number, [number, number], number][] = [
          [p.fuerza, ranges.fuerza, scout.statRange],
          [p.agilidad, ranges.agilidad, scout.statRange],
          [p.vitalidad, ranges.vitalidad, scout.statRange],
          [skillAvg(r), ranges.habilidad, scout.skillRange],
        ];
        for (const [real, range, width] of checks) {
          expect(range[0]).toBeLessThanOrEqual(real);
          expect(range[1]).toBeGreaterThanOrEqual(real);
          expect(widthOf(range)).toBe(width);
          expect(range[0]).toBeGreaterThanOrEqual(0);
          expect(range[1]).toBeLessThanOrEqual(100);
        }
      }
    }
  });

  it("does not center the range on the real value (no free exact numbers)", () => {
    const rs = reports("barrio", 60);
    const centered = rs.filter(
      (r) => (r.ranges.fuerza[0] + r.ranges.fuerza[1]) / 2 === r.prospect.fuerza,
    );
    expect(centered.length).toBeLessThan(rs.length / 2);
  });

  it("better scouts give narrower ranges and better prospects", () => {
    const scouts = listScouts();
    for (let i = 1; i < scouts.length; i++) {
      expect(scouts[i]!.statRange).toBeLessThan(scouts[i - 1]!.statRange);
      expect(scouts[i]!.skillRange).toBeLessThan(scouts[i - 1]!.skillRange);
      expect(scouts[i]!.fee).toBeGreaterThan(scouts[i - 1]!.fee);
    }
    const avg = scouts.map((s) => mean(reports(s.id, 200).map(total)));
    for (let i = 1; i < avg.length; i++) expect(avg[i]!).toBeGreaterThan(avg[i - 1]!);
    const skills = scouts.map((s) => mean(reports(s.id, 200).map(skillAvg)));
    expect(skills[skills.length - 1]!).toBeGreaterThan(skills[0]!);
  });

  it("the simple scout brings normal stats with variation", () => {
    const rs = reports("barrio", 200);
    const normal = rs.filter((r) => r.prospect.quality === "normal");
    expect(normal.length).toBeGreaterThan(rs.length / 2);
    const totals = normal.map(total);
    expect(new Set(totals).size).toBeGreaterThan(10);
    const q = scoutingConfig.qualities.find((x) => x.id === "normal")!;
    for (const t of totals) expect(Math.abs(t - mean(q.statTotal))).toBeLessThan(25);
    expect(rs.some((r) => r.prospect.quality === "joya")).toBe(false);
  });

  it("good skills mean more skill in some punches", () => {
    const rs = reports("nacional", 200);
    const basic = rs.filter((r) => r.prospect.skillLevel === "basicas");
    const good = rs.filter((r) => r.prospect.skillLevel === "buenas");
    expect(basic.length).toBeGreaterThan(0);
    expect(good.length).toBeGreaterThan(0);
    const [lo, hi] = scoutingConfig.base.moveSkill;
    const findSkillSlack = Math.floor(
      scoutFindScore("nacional") * scoutingFindBonus.maxSkillBonus,
    );
    for (const r of basic) {
      for (const v of Object.values(r.prospect.skills)) {
        expect(v).toBeGreaterThanOrEqual(lo);
        expect(v).toBeLessThanOrEqual(hi + findSkillSlack);
      }
    }
    for (const r of good) {
      const values = Object.values(r.prospect.skills);
      expect(Math.max(...values)).toBeGreaterThan(hi);
    }
    expect(mean(good.map(skillAvg))).toBeGreaterThan(mean(basic.map(skillAvg)));
  });

  it("describes him in natural language without leaking numbers or punches", () => {
    for (const r of reports("regional", 80)) {
      expect(r.description).toMatch(/prospecto/);
      expect(r.description).not.toMatch(/chico/i);
      expect(r.description).toMatch(/^[A-ZÁÉÍÓÚ]/);
      expect(r.description.endsWith(".")).toBe(true);
      expect(r.description).not.toMatch(/\d/);
      for (const move of Object.keys(r.prospect.skills)) {
        expect(r.description.toLowerCase()).not.toContain(move);
      }
    }
    const quality = scoutingConfig.qualities.find((q) => q.id === "normal")!;
    const skill = scoutingConfig.skills.find((s) => s.id === "buenas")!;
    const hit = reports("regional", 200).find(
      (r) => r.prospect.quality === "normal" && r.prospect.skillLevel === "buenas",
    )!;
    expect(quality.phrases.some((p) => hit.description.includes(p))).toBe(true);
    expect(skill.phrases.some((p) => hit.description.includes(p))).toBe(true);
    expect(new Set(reports("regional", 80).map((r) => r.description)).size).toBeGreaterThan(5);
  });

  it("always has a quality and skill level known to the config", () => {
    const skillIds = scoutingConfig.skills.map((s) => s.id);
    for (const s of listScouts()) {
      for (const r of reports(s.id, 40)) {
        expect(qualityIds()).toContain(r.prospect.quality);
        expect(skillIds).toContain(r.prospect.skillLevel);
      }
    }
  });

  it("the report can be signed for validDays after it is written", () => {
    expect(report("barrio", 1).expiresOn).toBe(addDays(DATE, scoutingConfig.validDays));
  });
});

describe("scout fame", () => {
  it("unlocks better scouts with the gym's popularity", () => {
    expect(scoutUnlocked(getScout("barrio")!, 0)).toBe(true);
    expect(scoutUnlocked(getScout("regional")!, 19.9)).toBe(false);
    expect(scoutUnlocked(getScout("regional")!, 20)).toBe(true);
    expect(bestScout(5).id).toBe("barrio");
    expect(bestScout(50).id).toBe("nacional");
    expect(bestScout(100).id).toBe("internacional");
  });
});

describe("startMission", () => {
  const ask = (gym = rich(), state = emptyScouting(), scoutId = "barrio", weightClass: string | null = null) =>
    startMission(state, gym, { scoutId, weightClass, date: DATE, gymId: GYM });

  it("charges the fee with a ledger line and sets the return date", () => {
    const gym = rich(5, 1000);
    const res = ask(gym);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    const scout = getScout("barrio")!;
    expect(res.gymState.cash).toBe(1000 - scout.fee);
    expect(res.gymState.ledger.at(-1)).toMatchObject({ kind: "ojeador", amount: -scout.fee, date: DATE });
    expect(res.mission.returnsOn).toBe(addDays(DATE, scout.days));
    expect(res.scouting.missions).toEqual([res.mission]);
    expect(res.scouting.sent).toBe(1);
    expect(gym.cash).toBe(1000);
  });

  it("is refused without fame, money, or free scouts, and does not charge", () => {
    const locked = ask(rich(5), emptyScouting(), "internacional");
    expect(locked).toMatchObject({ ok: false });
    if (!locked.ok) expect(locked.reason).toMatch(/fama/i);

    const poor = ask(rich(100, 100), emptyScouting(), "barrio");
    expect(poor.ok).toBe(false);
    if (!poor.ok) expect(poor.reason).toMatch(/dinero/i);

    const debt = ask({ ...rich(100, 0), cash: -50 });
    expect(debt.ok).toBe(false);

    let state = emptyScouting();
    let gym = rich();
    for (let i = 0; i < scoutingConfig.maxActive; i++) {
      const res = ask(gym, state);
      expect(res.ok).toBe(true);
      if (res.ok) {
        state = res.scouting;
        gym = res.gymState;
      }
    }
    const full = ask(gym, state);
    expect(full.ok).toBe(false);
    if (!full.ok) expect(full.reason).toMatch(/buscando/i);
  });

  it("refuses an unknown scout; class arg is ignored (playable class only)", () => {
    expect(ask(rich(), emptyScouting(), "nadie").ok).toBe(false);
    const res = ask(rich(), emptyScouting(), "barrio", "supermosca");
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.mission.weightClass).toBe("welter");
  });

  it("gives every mission a new id even after missions came back", () => {
    const first = ask();
    if (!first.ok) throw new Error("expected ok");
    const back = advanceScouting(first.scouting, emptyMailbox(), "2027-01-01", {
      gymId: GYM,
      seedKey: "k",
    });
    const second = ask(rich(), back.scouting);
    if (!second.ok) throw new Error("expected ok");
    expect(second.mission.id).not.toBe(first.mission.id);
  });
});

describe("advanceScouting", () => {
  const ctx = { gymId: GYM, seedKey: "uid:gym-1" };

  function sent(scoutId = "barrio", weightClass: string | null = "ligero") {
    const res = startMission(emptyScouting(), rich(), { scoutId, weightClass, date: DATE, gymId: GYM });
    if (!res.ok) throw new Error(res.reason);
    return res;
  }

  it("delivers the report to the mailbox the day the scout is back, not before", () => {
    const { scouting, mission } = sent();
    const early = advanceScouting(scouting, emptyMailbox(), addDays(mission.returnsOn, -1), ctx);
    expect(early.mailbox.items).toHaveLength(0);
    expect(early.scouting.missions).toHaveLength(1);

    const due = advanceScouting(scouting, emptyMailbox(), mission.returnsOn, ctx);
    expect(due.scouting.missions).toHaveLength(0);
    const mail = due.mailbox.items[0] as ScoutMail;
    expect(mail.kind).toBe("ojeador");
    expect(mail.status).toBe("abierto");
    expect(mail.read).toBe(false);
    expect(mail.date).toBe(mission.returnsOn);
    expect(mail.gymId).toBe(GYM);
    expect(mail.report.prospect.weightClass).toBe("welter");
    expect(mail.report).toEqual(
      generateReport({
        seedKey: ctx.seedKey,
        missionId: mission.id,
        scoutId: "barrio",
        weightClass: "welter",
        date: mission.returnsOn,
        gymPopularity: mission.gymPopularity,
      }),
    );
  });

  it("delivers late reports dated the day the scout came back, and only once", () => {
    const { scouting, mission } = sent();
    const late = addDays(mission.returnsOn, 5);
    const once = advanceScouting(scouting, emptyMailbox(), late, ctx);
    expect((once.mailbox.items[0] as ScoutMail).date).toBe(mission.returnsOn);
    const twice = advanceScouting(scouting, once.mailbox, late, ctx);
    expect(twice.mailbox.items).toHaveLength(1);
    expect(openReports(once.mailbox, GYM)).toHaveLength(1);
  });

  it("splitting the days gives the same mail as one jump", () => {
    const a = sent();
    // Solo 1 ojeador activo: espera a que vuelva el primero y manda otro.
    const afterFirst = advanceScouting(
      a.scouting,
      emptyMailbox(),
      a.mission.returnsOn,
      ctx,
    );
    const b = startMission(afterFirst.scouting, a.gymState, {
      scoutId: "regional",
      weightClass: null,
      date: a.mission.returnsOn,
      gymId: GYM,
    });
    if (!b.ok) throw new Error(b.reason);
    const end = addDays(DATE, 12);
    const jump = advanceScouting(b.scouting, afterFirst.mailbox, end, ctx);
    let step = { scouting: b.scouting, mailbox: afterFirst.mailbox };
    for (let d = 1; d <= 12; d++) {
      step = advanceScouting(step.scouting, step.mailbox, addDays(DATE, d), ctx);
    }
    expect(step.mailbox.items.map((m) => m.id).sort()).toEqual(
      jump.mailbox.items.map((m) => m.id).sort(),
    );
    expect(step.scouting).toEqual(jump.scouting);
  });

  it("loses the prospect after the deadline but keeps the mail", () => {
    const { scouting, mission } = sent();
    const due = advanceScouting(scouting, emptyMailbox(), mission.returnsOn, ctx);
    const deadline = (due.mailbox.items[0] as ScoutMail).report.expiresOn;
    const still = advanceScouting(due.scouting, due.mailbox, deadline, ctx);
    expect((still.mailbox.items[0] as ScoutMail).status).toBe("abierto");
    const lost = advanceScouting(still.scouting, still.mailbox, addDays(deadline, 1), ctx);
    expect((lost.mailbox.items[0] as ScoutMail).status).toBe("perdido");
    expect(openReports(lost.mailbox, GYM)).toHaveLength(0);
  });

  it("an open report is never dropped to make room in a full mailbox", () => {
    const { scouting, mission } = sent();
    const due = advanceScouting(scouting, emptyMailbox(), mission.returnsOn, ctx);
    const filler = Array.from({ length: mailConfig.maxItems + 5 }, (_, i) => ({
      id: `aviso:${i}`,
      gymId: GYM,
      date: addDays("2025-01-01", i),
      read: true,
      kind: "baja" as const,
      departure: {
        boxerId: `b${i}`,
        boxerName: "X",
        reason: "despedido" as const,
        endedContracts: [],
        deletedOffers: 0,
      },
    }));
    const box = addMail(due.mailbox, filler);
    expect(box.items.some((m) => m.kind === "ojeador")).toBe(true);
    expect(box.items.length).toBeLessThanOrEqual(mailConfig.maxItems);
  });

  it("does not touch another gym's reports", () => {
    const { scouting, mission } = sent();
    const due = advanceScouting(scouting, emptyMailbox(), mission.returnsOn, ctx);
    const far = advanceScouting(emptyScouting(), due.mailbox, "2030-01-01", { gymId: "otro", seedKey: "x" });
    expect((far.mailbox.items[0] as ScoutMail).status).toBe("abierto");
  });
});

describe("markSigned and normalizeScouting", () => {
  it("closes an open report once, with the boxer id", () => {
    const res = startMission(emptyScouting(), rich(), {
      scoutId: "barrio",
      weightClass: null,
      date: DATE,
      gymId: GYM,
    });
    if (!res.ok) throw new Error(res.reason);
    const due = advanceScouting(res.scouting, emptyMailbox(), res.mission.returnsOn, {
      gymId: GYM,
      seedKey: "k",
    });
    const id = due.mailbox.items[0]!.id;
    const signed = markSigned(due.mailbox, id, "boxer-1");
    const mail = signed.items[0] as ScoutMail;
    expect(mail).toMatchObject({ status: "fichado", boxerId: "boxer-1", read: true });
    const again = markSigned(signed, id, "boxer-2");
    expect((again.items[0] as ScoutMail).boxerId).toBe("boxer-1");
  });

  it("descarta un informe abierto sin fichar ni reembolsar", () => {
    const res = startMission(emptyScouting(), rich(), {
      scoutId: "barrio",
      weightClass: null,
      date: DATE,
      gymId: GYM,
    });
    if (!res.ok) throw new Error(res.reason);
    const due = advanceScouting(res.scouting, emptyMailbox(), res.mission.returnsOn, {
      gymId: GYM,
      seedKey: "k",
    });
    const id = due.mailbox.items[0]!.id;
    expect(openReports(due.mailbox, GYM)).toHaveLength(1);
    const dismissed = markDismissed(due.mailbox, id);
    expect((dismissed.items[0] as ScoutMail).status).toBe("descartado");
    expect(openReports(dismissed, GYM)).toHaveLength(0);
    const again = markDismissed(dismissed, id);
    expect((again.items[0] as ScoutMail).status).toBe("descartado");
  });

  it("migrates saves without a scouting state", () => {
    expect(normalizeScouting(undefined)).toEqual(emptyScouting());
    const state = normalizeScouting({
      missions: [
        { id: "m", scoutId: "barrio", weightClass: null, startedOn: DATE, returnsOn: DATE, fee: 1 },
        { id: "x", scoutId: "ya-no-existe", weightClass: null, startedOn: DATE, returnsOn: DATE, fee: 1 },
      ] as unknown as ScoutMission[],
      sent: 0,
    });
    expect(state.missions.map((m) => m.id)).toEqual(["m"]);
    expect(state.sent).toBe(1);
  });
});

describe("quality cap by gym popularity", () => {
  const tiers = scoutingConfig.qualityCap;
  const rank = (id: string) => qualityIds().indexOf(id);
  /** Popularity right below each tier's threshold, and the threshold itself. */
  const probes = tiers.flatMap((t) => (t.popularity === 0 ? [0] : [t.popularity - 0.01, t.popularity]));
  // primaries() rounds each stat on its own: the sum can sit one point off the drawn total
  // (above the cap it is trimmed, see fitStatTotal).
  const ROUNDING = 1;

  it("goes up step by step with popularity, from fame 0 to the best quality", () => {
    expect(tiers[0]!.popularity).toBe(0);
    for (let i = 1; i < tiers.length; i++) {
      expect(tiers[i]!.popularity).toBeGreaterThan(tiers[i - 1]!.popularity);
      expect(tiers[i]!.maxStatTotal).toBeGreaterThan(tiers[i - 1]!.maxStatTotal);
      expect(rank(tiers[i]!.quality)).toBeGreaterThanOrEqual(rank(tiers[i - 1]!.quality));
    }
    const best = scoutingConfig.qualities.at(-1)!;
    expect(tiers.at(-1)).toMatchObject({ quality: best.id, maxStatTotal: best.statTotal[1] });
    expect(tiers.length).toBeGreaterThanOrEqual(4);
  });

  it("picks the tier of the popularity and says how much is missing for the next", () => {
    expect(qualityCapFor(0)).toBe(tiers[0]);
    expect(qualityCapFor(tiers[1]!.popularity - 0.01)).toBe(tiers[0]);
    expect(qualityCapFor(tiers[1]!.popularity)).toBe(tiers[1]);
    expect(qualityCapFor(100)).toBe(tiers.at(-1));
    expect(qualityCapFor(-5)).toBe(tiers[0]);
    expect(nextQualityCap(tiers[1]!.popularity - 3.5)).toEqual({ cap: tiers[1], missing: 3.5 });
    expect(nextQualityCap(tiers.at(-1)!.popularity)).toBeNull();
  });

  it("no scout brings anyone above the cap of the gym's popularity", () => {
    for (const p of probes) {
      const cap = qualityCapFor(p);
      for (const scout of listScouts()) {
        for (const r of reports(scout.id, 800, p)) {
          expect(rank(r.prospect.quality)).toBeLessThanOrEqual(rank(cap.quality));
          expect(total(r)).toBeLessThanOrEqual(cap.maxStatTotal);
        }
      }
    }
  });

  it("a prospect the stat floor pushes over the cap loses the extra from his best stats", () => {
    const n = 488;
    const r = report("barrio", n, null, 0);
    const quality = scoutingConfig.qualities.find((q) => q.id === r.prospect.quality)!;
    const rival = generateRival({
      seed: missionSeed("uid:gym-1", missionId(GYM, n)),
      weightClass: r.prospect.weightClass,
      difficulty: "facil",
      idPrefix: "prospecto",
      profile: {
        ...scoutingConfig.base,
        age: scoutingConfig.age,
        statTotal: [quality.statTotal[0], Math.min(quality.statTotal[1], tiers[0]!.maxStatTotal)],
      },
    });
    expect([rival.fuerza, rival.agilidad, rival.vitalidad]).toEqual([58, 56, 30]);
    expect(total(r)).toBe(tiers[0]!.maxStatTotal);
    for (const key of ["id", "name", "age", "heightCm", "weightKg", "style", "learnedGuards", "wins"] as const) {
      expect(r.prospect[key]).toEqual(rival[key]);
    }
    expect(r.ranges.fuerza[0]).toBeLessThanOrEqual(r.prospect.fuerza);
    expect(r.ranges.fuerza[1]).toBeGreaterThanOrEqual(r.prospect.fuerza);
  });

  it("a gem cannot appear until its popularity, even with the international scout", () => {
    const joya = tiers.find((t) => t.quality === "joya")!;
    const before = reports("internacional", 200, joya.popularity - 0.01);
    expect(before.some((r) => r.prospect.quality === "joya")).toBe(false);
    const joyaLow = scoutingConfig.qualities.find((q) => q.id === "joya")!.statTotal[0];
    expect(Math.max(...before.map(total))).toBeLessThan(joyaLow);
    expect(reports("internacional", 200, joya.popularity).some((r) => r.prospect.quality === "joya")).toBe(true);
  });

  it("the better the gym's popularity, the better the best and average prospect", () => {
    const best: number[] = [];
    const avg: number[] = [];
    for (const t of tiers) {
      const totals = reports("internacional", 200, t.popularity).map(total);
      best.push(Math.max(...totals));
      avg.push(mean(totals));
    }
    for (let i = 1; i < tiers.length; i++) {
      expect(best[i]!).toBeGreaterThan(best[i - 1]!);
      expect(avg[i]!).toBeGreaterThan(avg[i - 1]!);
    }
  });

  it("only lowers what was drawn: same boxer, same draws, deterministic", () => {
    for (let n = 1; n <= 60; n++) {
      const free = report("internacional", n);
      const capped = report("internacional", n, null, 0);
      expect(report("internacional", n, null, 0)).toEqual(capped);
      for (const key of ["id", "name", "nickname", "weightClass", "age", "heightCm", "reachCm", "weightKg", "complexion", "style", "learnedGuards", "skillLevel", "wins", "losses"] as const) {
        expect(capped.prospect[key]).toEqual(free.prospect[key]);
      }
      expect(capped.expiresOn).toBe(free.expiresOn);
      expect(rank(capped.prospect.quality)).toBeLessThanOrEqual(rank(free.prospect.quality));
      expect(total(capped)).toBeLessThanOrEqual(total(free) + ROUNDING);
    }
  });

  it("a prospect under the cap is exactly the one the seed always gave", () => {
    const open = tiers.find((t) => t.quality === "destacado" && t.maxStatTotal === 170)!;
    for (let n = 1; n <= 60; n++) {
      expect(report("barrio", n, null, open.popularity)).toEqual(report("barrio", n));
    }
  });

  it("keeps generateRival's draws: identity matches; find bonus stays within the quality cap", () => {
    const bonus = Math.floor(scoutFindScore("nacional") * scoutingFindBonus.maxStatBonus);
    for (let n = 1; n <= 30; n++) {
      const r = report("nacional", n, "welter");
      const quality = scoutingConfig.qualities.find((q) => q.id === r.prospect.quality)!;
      const rival = generateRival({
        seed: missionSeed("uid:gym-1", missionId(GYM, n)),
        weightClass: "welter",
        difficulty: "facil",
        idPrefix: "prospecto",
        profile: { ...scoutingConfig.base, age: scoutingConfig.age, statTotal: quality.statTotal },
      });
      expect(r.prospect).toMatchObject({
        id: rival.id,
        name: rival.name,
        weightKg: rival.weightKg,
        learnedGuards: rival.learnedGuards,
      });
      // Bonus can redistribute under the cap; never exceed rival + bonus per stat.
      expect(r.prospect.fuerza).toBeLessThanOrEqual(Math.min(100, rival.fuerza + bonus));
      expect(r.prospect.agilidad).toBeLessThanOrEqual(Math.min(100, rival.agilidad + bonus));
      expect(r.prospect.vitalidad).toBeLessThanOrEqual(Math.min(100, rival.vitalidad + bonus));
      expect(total(r)).toBeLessThanOrEqual(qualityCapFor(100).maxStatTotal);
    }
  });

  it("the mission keeps the popularity it was hired with", () => {
    const low = tiers.find((t) => t.popularity >= getScout("regional")!.fame && t.quality !== "joya")!;
    const res = startMission(emptyScouting(), rich(low.popularity), {
      scoutId: "regional",
      weightClass: null,
      date: DATE,
      gymId: GYM,
    });
    if (!res.ok) throw new Error(res.reason);
    expect(res.mission.gymPopularity).toBe(low.popularity);
    const ctx = { gymId: GYM, seedKey: "uid:gym-1" };
    const due = advanceScouting(res.scouting, emptyMailbox(), res.mission.returnsOn, ctx);
    const mail = due.mailbox.items[0] as ScoutMail;
    expect(mail.report).toEqual(
      generateReport({
        seedKey: ctx.seedKey,
        missionId: res.mission.id,
        scoutId: "regional",
        weightClass: null,
        date: res.mission.returnsOn,
        gymPopularity: low.popularity,
      }),
    );
    expect(rank(mail.report.prospect.quality)).toBeLessThanOrEqual(rank(low.quality));
  });

  it("missions saved before the cap take the popularity of the save", () => {
    const legacy = { id: "m", scoutId: "barrio", weightClass: null, startedOn: DATE, returnsOn: DATE, fee: 1 };
    const state = normalizeScouting({ missions: [legacy] as unknown as ScoutMission[], sent: 1 }, 33);
    expect(state.missions[0]!.gymPopularity).toBe(33);
    const kept = normalizeScouting({ missions: [{ ...legacy, gymPopularity: 7 }], sent: 1 }, 33);
    expect(kept.missions[0]!.gymPopularity).toBe(7);
    expect(normalizeScouting({ missions: [legacy] as unknown as ScoutMission[], sent: 1 }).missions[0]!.gymPopularity).toBe(0);
  });

  it("tells the best quality each scout can bring today", () => {
    expect(bestQualityOf(getScout("internacional")!, 0)).toBe(tiers[0]!.quality);
    expect(bestQualityOf(getScout("internacional")!, 100)).toBe("joya");
    expect(bestQualityOf(getScout("barrio")!, 100)).toBe("destacado");
    expect(bestQualityOf(getScout("barrio")!, 0)).toBe(tiers[0]!.quality);
  });
});
