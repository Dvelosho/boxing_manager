import { describe, expect, it } from "vitest";
import { GAME_HOLIDAYS, holidayOn, isHoliday, nextHoliday } from "../src/holidays.js";
import { emptyMailbox } from "../src/mail.js";
import {
  emptyScouting,
  freeSundaySearch,
  generateGymReport,
  GYM_SEARCH_COOLDOWN_DAYS,
  gymSearch,
  gymSearchOdds,
  gymSearchStatus,
  normalizeScouting,
  potentialForAge,
  potentialOf,
  qualityIds,
  scoutingConfig,
  type ScoutReport,
} from "../src/scouting.js";
import { addDays } from "../src/training.js";

const PLAIN_DAY = "2026-03-02";
const CHRISTMAS = "2026-12-25";

const reports = (gymLevel: number, date: string, n = 200): ScoutReport[] =>
  Array.from({ length: n }, (_, i) =>
    generateGymReport({ seedKey: "uid:gym-1", searchId: `s-${i}`, gymLevel, date }),
  );
const rank = (r: ScoutReport) => qualityIds().indexOf(r.prospect.quality);
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const total = (r: ScoutReport) => r.prospect.fuerza + r.prospect.agilidad + r.prospect.vitalidad;

describe("game holidays", () => {
  it("has Christmas, New Year and Thanksgiving style dates on fixed days", () => {
    expect(holidayOn(CHRISTMAS)?.id).toBe("navidad");
    expect(holidayOn("2027-01-01")?.id).toBe("ano-nuevo");
    expect(holidayOn("2026-11-26")?.id).toBe("dia-gracias");
    expect(isHoliday(PLAIN_DAY)).toBe(false);
    expect(GAME_HOLIDAYS.length).toBeGreaterThanOrEqual(5);
  });

  it("finds the next holiday, across the year end", () => {
    expect(nextHoliday("2026-12-24")).toMatchObject({ date: CHRISTMAS, daysLeft: 1 });
    expect(nextHoliday("2026-12-31")).toMatchObject({ date: "2027-01-01", daysLeft: 1 });
  });
});

describe("gym search quality", () => {
  it("gets better with the gym level", () => {
    const byLevel = [1, 3, 5].map((l) => mean(reports(l, PLAIN_DAY).map(rank)));
    expect(byLevel[1]!).toBeGreaterThan(byLevel[0]!);
    expect(byLevel[2]!).toBeGreaterThan(byLevel[1]!);
  });

  it("on a holiday brings a good to excellent boxer, whatever the level", () => {
    expect(gymSearchOdds(1, CHRISTMAS)).toEqual(scoutingConfig.gymSearch.holidayQuality);
    const found = reports(1, CHRISTMAS);
    expect(found.every((r) => r.prospect.quality !== "flojo")).toBe(true);
    expect(mean(found.map(rank))).toBeGreaterThan(mean(reports(5, PLAIN_DAY).map(rank)));
    expect(found[0]!.holidayId).toBe("navidad");
    expect(reports(1, PLAIN_DAY, 1)[0]!.holidayId).toBeUndefined();
  });

  it("is deterministic and born without style", () => {
    const a = generateGymReport({ seedKey: "k", searchId: "x", gymLevel: 2, date: PLAIN_DAY });
    expect(generateGymReport({ seedKey: "k", searchId: "x", gymLevel: 2, date: PLAIN_DAY })).toEqual(a);
    expect(a.prospect.style).toBe("");
    expect(a.source).toBe("gym");
  });
});

describe("gym search age", () => {
  const found = reports(3, PLAIN_DAY, 400);
  const young = found.filter((r) => r.prospect.potential === "alto");
  const older = found.filter((r) => r.prospect.potential === "bajo");

  it("brings young boxers with lots of potential and older ones with little", () => {
    expect(young.length).toBeGreaterThan(0);
    expect(older.length).toBeGreaterThan(0);
    expect(young.length + older.length).toBe(found.length);
    const { young: y, older: o } = scoutingConfig.gymSearch;
    expect(young.every((r) => r.prospect.age >= y.age[0] && r.prospect.age <= y.age[1])).toBe(true);
    expect(older.every((r) => r.prospect.age >= o.age[0] && r.prospect.age <= o.age[1])).toBe(true);
    expect(older[0]!.description).toMatch(/declinar/);
  });

  it("older boxers start with higher stats than young ones of the same quality", () => {
    for (const q of ["normal", "destacado"]) {
      const ys = young.filter((r) => r.prospect.quality === q).map(total);
      const os = older.filter((r) => r.prospect.quality === q).map(total);
      expect(mean(os)).toBeGreaterThan(mean(ys));
    }
  });

  it("potential falls back to the age for older saves", () => {
    expect(potentialForAge(19)).toBe("alto");
    expect(potentialForAge(27)).toBe("medio");
    expect(potentialForAge(34)).toBe("bajo");
    expect(potentialOf({ age: 33 })).toBe("bajo");
    expect(potentialOf({ age: 33, potential: "alto" })).toBe("alto");
  });
});

describe("gym search cooldown", () => {
  const base = { mailbox: emptyMailbox(), gymId: "gym-1", seedKey: "k", gymLevel: 1 };

  it("is free, leaves the report in the mail and waits some game days", () => {
    const first = gymSearch({ ...base, state: emptyScouting(), date: PLAIN_DAY });
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    expect(first.mailbox.items).toHaveLength(1);
    expect(first.scouting.lastGymSearchOn).toBe(PLAIN_DAY);

    const tomorrow = addDays(PLAIN_DAY, 1);
    expect(gymSearchStatus(first.scouting, tomorrow)).toMatchObject({
      ready: false,
      daysLeft: GYM_SEARCH_COOLDOWN_DAYS - 1,
    });
    const again = gymSearch({ ...base, state: first.scouting, mailbox: first.mailbox, date: tomorrow });
    expect(again.ok).toBe(false);

    const later = addDays(PLAIN_DAY, GYM_SEARCH_COOLDOWN_DAYS);
    expect(gymSearchStatus(first.scouting, later).ready).toBe(true);
    const second = gymSearch({ ...base, state: first.scouting, mailbox: first.mailbox, date: later });
    expect(second.ok).toBe(true);
    if (second.ok) expect(second.mailbox.items).toHaveLength(2);
  });

  it("old saves without the field can search", () => {
    const state = normalizeScouting({ missions: [], sent: 3 });
    expect(state.lastGymSearchOn).toBeNull();
    expect(gymSearchStatus(state, PLAIN_DAY).ready).toBe(true);
  });
});

describe("free weekly search", () => {
  it("searches even with a full roster (signing is what needs the slot)", () => {
    const res = freeSundaySearch({
      state: emptyScouting(),
      mailbox: emptyMailbox(),
      date: "2026-03-02",
      gymId: "gym-1",
      seedKey: "k",
      gymPopularity: 0,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.report.weightClass).toBe("welter");
      expect(res.scouting.freeSearchesUsed).toBe(1);
    }
  });

  it("allows perWeek searches then blocks until the Sunday reset", () => {
    const perWeek = scoutingConfig.freeSearch.perWeek;
    let state = emptyScouting();
    let mailbox = emptyMailbox();
    for (let i = 0; i < perWeek; i++) {
      const res = freeSundaySearch({
        state,
        mailbox,
        date: `2026-03-0${2 + i}`,
        gymId: "gym-1",
        seedKey: "k",
        gymPopularity: 0,
      });
      expect(res.ok).toBe(true);
      if (!res.ok) throw new Error(res.reason);
      state = res.scouting;
      mailbox = res.mailbox;
    }
    const blocked = freeSundaySearch({
      state,
      mailbox,
      date: "2026-03-06",
      gymId: "gym-1",
      seedKey: "k",
      gymPopularity: 0,
    });
    expect(blocked.ok).toBe(false);
    const sunday = freeSundaySearch({
      state,
      mailbox,
      date: "2026-03-08",
      gymId: "gym-1",
      seedKey: "k",
      gymPopularity: 0,
    });
    expect(sunday.ok).toBe(true);
  });

  it("migrates a legacy Sunday search into the weekly counter", () => {
    const state = normalizeScouting({
      missions: [],
      sent: 1,
      lastFreeSearchOn: "2026-03-01",
    });
    expect(state.freeSearchWeekStart).toBe("2026-03-01");
    expect(state.freeSearchesUsed).toBe(1);
    const next = freeSundaySearch({
      state,
      mailbox: emptyMailbox(),
      date: "2026-03-03",
      gymId: "gym-1",
      seedKey: "k",
      gymPopularity: 0,
    });
    expect(next.ok).toBe(true);
    if (next.ok) expect(next.scouting.freeSearchesUsed).toBe(2);
  });
});
