import { describe, expect, it } from "vitest";
import { weightClasses } from "../src/body.js";
import { initialGymState } from "../src/gym.js";
import { addMail, emptyMailbox, mailConfig, type ScoutMail } from "../src/mail.js";
import {
  advanceScouting,
  bestScout,
  emptyScouting,
  generateReport,
  getScout,
  listScouts,
  markSigned,
  missionId,
  normalizeScouting,
  openReports,
  qualityIds,
  scoutingConfig,
  scoutUnlocked,
  startMission,
  type ScoutReport,
} from "../src/scouting.js";
import { addDays } from "../src/training.js";

const GYM = "gym-1";
const DATE = "2026-03-02";
const CLASSES = weightClasses().map((c) => c.id);

function report(scoutId: string, n: number, weightClass: string | null = null): ScoutReport {
  return generateReport({
    seedKey: "uid:gym-1",
    missionId: missionId(GYM, n),
    scoutId,
    weightClass,
    date: DATE,
  });
}

function reports(scoutId: string, count = 120): ScoutReport[] {
  return Array.from({ length: count }, (_, i) => report(scoutId, i + 1));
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

  it("respects the asked weight class, or picks one by seed", () => {
    for (const c of CLASSES) expect(report("barrio", 1, c).prospect.weightClass).toBe(c);
    const seen = new Set(reports("barrio").map((r) => r.prospect.weightClass));
    expect(seen.size).toBeGreaterThan(3);
    for (const c of seen) expect(CLASSES).toContain(c);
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
    for (const r of basic) {
      for (const v of Object.values(r.prospect.skills)) {
        expect(v).toBeGreaterThanOrEqual(lo);
        expect(v).toBeLessThanOrEqual(hi);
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
      expect(r.description).toMatch(/chico/);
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

  it("refuses an unknown scout or class", () => {
    expect(ask(rich(), emptyScouting(), "nadie").ok).toBe(false);
    expect(ask(rich(), emptyScouting(), "barrio", "supermosca").ok).toBe(false);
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
    expect(mail.report.prospect.weightClass).toBe("ligero");
    expect(mail.report).toEqual(
      generateReport({
        seedKey: ctx.seedKey,
        missionId: mission.id,
        scoutId: "barrio",
        weightClass: "ligero",
        date: mission.returnsOn,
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
    const b = startMission(a.scouting, a.gymState, {
      scoutId: "regional",
      weightClass: null,
      date: addDays(DATE, 1),
      gymId: GYM,
    });
    if (!b.ok) throw new Error(b.reason);
    const end = addDays(DATE, 10);
    const jump = advanceScouting(b.scouting, emptyMailbox(), end, ctx);
    let step = { scouting: b.scouting, mailbox: emptyMailbox() };
    for (let d = 1; d <= 10; d++) step = advanceScouting(step.scouting, step.mailbox, addDays(DATE, d), ctx);
    expect(step.mailbox.items.map((m) => m.id).sort()).toEqual(jump.mailbox.items.map((m) => m.id).sort());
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

  it("migrates saves without a scouting state", () => {
    expect(normalizeScouting(undefined)).toEqual(emptyScouting());
    const state = normalizeScouting({
      missions: [
        { id: "m", scoutId: "barrio", weightClass: null, startedOn: DATE, returnsOn: DATE, fee: 1 },
        { id: "x", scoutId: "ya-no-existe", weightClass: null, startedOn: DATE, returnsOn: DATE, fee: 1 },
      ],
      sent: 0,
    });
    expect(state.missions.map((m) => m.id)).toEqual(["m"]);
    expect(state.sent).toBe(1);
  });
});
