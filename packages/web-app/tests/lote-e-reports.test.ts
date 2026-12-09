import { beforeEach, describe, expect, it } from "vitest";
import { simulateBout } from "@boxing-manager/sim-core/bout";
import { useManagerStore } from "../src/stores/managerStore";
import { boutInputFor, fightEventResult } from "../src/data/fightSetup";
import type { ManagerEvent } from "../src/data/types";
import {
  canFlushDailyTrainMail,
  localDateInTimezone,
  queueTrainReports,
  resolvePlayerTimezone,
  timezoneFromLocation,
} from "../src/data/playerTimezone";
import { fightReportPayload } from "../src/data/fightReportMail";
import { summarizeBout, type FightSummary } from "../src/utils/fightPlayback";

const store = () => useManagerStore.getState();

/** createEvent ids are random → seed-dependent damage; pin until A lands a blow. */
function renameEvent(fromId: string, toId: string): ManagerEvent {
  useManagerStore.setState({
    events: store().events.map((e) => (e.id === fromId ? { ...e, id: toId } : e)),
  });
  return store().getEvent(toId)!;
}

function boutWithPlayerDamage(
  boxerId: string,
  rivalId: string,
): {
  event: ManagerEvent;
  summary: FightSummary;
  bout: ReturnType<typeof simulateBout>;
  input: ReturnType<typeof boutInputFor>;
} {
  let event = store().createEvent({
    date: "2026-06-01",
    eventType: "friendly",
    boxerId,
    rivalId,
  });
  const boxer = store().getBoxer(boxerId)!;
  const rival = store().getBoxer(rivalId)!;
  for (let n = 1; n <= 500; n++) {
    event = renameEvent(event.id, `event-lote-e-${n}`);
    const input = boutInputFor(event, boxer, rival);
    const bout = simulateBout(input);
    const summary = summarizeBout(bout);
    if (Object.keys(summary.damageByMove.a).length > 0) {
      return { event, summary, bout, input };
    }
  }
  throw new Error("no bout with player damageByMove in 500 seeds");
}

function seedGym(tz = "America/Santiago") {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-lote-e");
  store().setGym({
    name: "Gym Lote E",
    city: "Santiago",
    country: "Chile",
    countryId: "CL",
    cityId: "santiago",
    playerTimezone: tz,
  });
  useManagerStore.setState({
    gameDate: "2026-06-01",
    playerTimezone: tz,
    gymState: {
      ...store().gymState,
      cash: 5000,
      weekBalanceStart: 5000,
      asOf: "2026-06-01",
      weekStart: "2026-06-01",
      lastActivityDate: "2026-06-01",
    },
  });
}

function addBoxer() {
  return store().addBoxer({
    name: "Leo Díaz",
    nickname: "El Relámpago",
    weightClass: "welter",
    fuerza: 55,
    agilidad: 58,
    vitalidad: 52,
    style: "estilista",
    learnedGuards: ["alta"],
    learnedStances: ["orthodox"],
    skills: { jab: 40, cross: 38, hook: 30, uppercut: 28 },
  });
}

describe("lote E timezone helpers", () => {
  it("resuelve TZ por país/ciudad y por navegador", () => {
    expect(timezoneFromLocation("CL", "santiago")).toBe("America/Santiago");
    expect(timezoneFromLocation("US", "new-york")).toBe("America/New_York");
    expect(
      resolvePlayerTimezone({
        browserTz: "Europe/Madrid",
        countryId: "CL",
        cityId: "santiago",
      }),
    ).toBe("Europe/Madrid");
    expect(
      resolvePlayerTimezone({
        countryId: "MX",
        cityId: "cdmx",
      }),
    ).toBe("America/Mexico_City");
  });

  it("solo flushea el informe diario tras medianoche local", () => {
    const pending = queueTrainReports(
      null,
      [
        {
          boxerId: "b1",
          boxerName: "Leo",
          sessions: ["Físico"],
          skillDeltas: [{ id: "jab", from: 40, to: 42 }],
          statDeltas: [],
          aptitudeDeltas: [],
        },
      ],
      "2026-06-01",
      "2026-06-10",
    );
    expect(canFlushDailyTrainMail(pending, "2026-06-01", null)).toBe(false);
    expect(canFlushDailyTrainMail(pending, "2026-06-02", null)).toBe(true);
    expect(canFlushDailyTrainMail(pending, "2026-06-02", "2026-06-02")).toBe(
      false,
    );
  });
});

describe("lote E fight report mail", () => {
  beforeEach(() => seedGym());

  it("finishEvent manda correo pelea con daño por golpe", () => {
    const boxer = addBoxer();
    const rival = store().rivals()[0]!;
    const { event, summary, bout, input } = boutWithPlayerDamage(
      boxer.id,
      rival.id,
    );
    expect(Object.keys(summary.damageByMove.a).length).toBeGreaterThan(0);

    store().finishEvent(event.id, {
      ...fightEventResult(summary, { a: boxer.name, b: rival.name }, {
        input,
        engineVersion: bout.engineVersion,
      }),
      finishedAt: "2026-06-01T21:00:00.000Z",
    });

    const mail = store().mailbox.items.find((m) => m.kind === "pelea");
    expect(mail).toBeTruthy();
    if (!mail || mail.kind !== "pelea") return;
    expect(mail.report.dealt.length).toBeGreaterThan(0);
    expect(mail.report.boxerName).toBe(boxer.name);
    const payload = fightReportPayload(
      store().getEvent(event.id)!,
      { boxerName: boxer.name, rivalName: rival.name },
    );
    expect(payload?.dealt.length).toBe(mail.report.dealt.length);
  });
});

describe("lote E daily train mail", () => {
  beforeEach(() => seedGym("Pacific/Kiritimati"));

  it("encola el informe y lo envía al pasar la medianoche local", () => {
    const boxer = addBoxer();
    const res = store().trainBoxer(boxer.id, [
      {
        sessions: [{ type: "saco", target: { kind: "move", id: "jab" } }],
      },
    ]);
    expect(res.ok).toBe(true);
    expect(store().pendingTrainMail?.boxers.length).toBeGreaterThan(0);
    expect(
      store().mailbox.items.some((m) => m.kind === "entreno"),
    ).toBe(false);

    const queued = store().pendingTrainMail!.queuedLocalDate;
    const nextDay = new Date(`${queued}T12:00:00.000Z`);
    // Jump two UTC days so every TZ is past the queued local date.
    nextDay.setUTCDate(nextDay.getUTCDate() + 2);
    const local = localDateInTimezone(nextDay, store().playerTimezone);
    expect(local > queued).toBe(true);

    expect(store().flushDailyTrainMail(nextDay)).toBe(true);
    const mail = store().mailbox.items.find((m) => m.kind === "entreno");
    expect(mail).toBeTruthy();
    if (!mail || mail.kind !== "entreno") return;
    expect(mail.payload.boxers[0]?.skillDeltas.length).toBeGreaterThan(0);
    expect(store().pendingTrainMail).toBeNull();
    expect(store().lastDailyTrainMailOn).toBe(local);
    // Same local day: no duplicate.
    expect(store().flushDailyTrainMail(nextDay)).toBe(false);
  });
});
