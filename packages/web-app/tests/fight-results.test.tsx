import { foodSpent } from "./helpers/food";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENGINE_VERSION, simulateBout } from "@boxing-manager/sim-core/bout";
import { fightSalary } from "@boxing-manager/sim-core/gym";
import { EventFightPage } from "../src/components/event/EventFightPage";
import { EventHubPage } from "../src/components/event/EventHubPage";
import { EventPrepPage } from "../src/components/event/EventPrepPage";
import { EventResultPage } from "../src/components/event/EventResultPage";
import { EVENT_HOLD_MULTIPLIER, EVENT_INTERVAL_MS } from "../src/config/fightTiming";
import { boutInputFor, fightEventResult, fightReplay } from "../src/data/fightSetup";
import type { ManagerEvent } from "../src/data/types";
import { useManagerStore } from "../src/stores/managerStore";
import { useMatchStore } from "../src/stores/matchStore";
import { faceKey, resolveBoxerFace } from "../src/data/boxerFaces";
import { summarizeBout, type FightSummary } from "../src/utils/fightPlayback";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

const START = "2026-03-02";

function setup(uid = "uid-fight") {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid(uid);
  useManagerStore.setState({
    gameDate: START,
    gameTime: "08:00",
    gymState: {
      ...useManagerStore.getState().gymState,
      asOf: START,
      weekStart: START,
      lastActivityDate: START,
    },
  });
  return useManagerStore.getState().addBoxer({
    name: "Leo Díaz",
    nickname: "",
    weightClass: "Ligero",
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

const state = () => useManagerStore.getState();
const boxerNow = (id: string) => state().getBoxer(id)!;

function renameEvent(fromId: string, toId: string): ManagerEvent {
  useManagerStore.setState({
    events: state().events.map((e) => (e.id === fromId ? { ...e, id: toId } : e)),
  });
  return state().getEvent(toId)!;
}

/**
 * Schedules a fight and gives it the first stable id whose simulated bout
 * matches `pred` — the same seed path the fight page uses.
 */
function simulatedEvent(
  boxerId: string,
  pred: (s: FightSummary) => boolean,
): { event: ManagerEvent; summary: FightSummary } {
  const rival = state().rivals()[0]!;
  let event = state().createEvent({
    date: "2026-03-05",
    eventType: "ranking",
    boxerId,
    rivalId: rival.id,
  });
  for (let n = 1; n <= 3000; n++) {
    event = renameEvent(event.id, `event-sim-${n}`);
    const summary = summarizeBout(
      simulateBout(boutInputFor(event, boxerNow(boxerId), rival)),
    );
    if (pred(summary)) return { event, summary };
  }
  throw new Error("no simulated fight matches");
}

function finish(event: ManagerEvent, summary: FightSummary) {
  const names = { a: boxerNow(event.boxerId).name, b: state().getBoxer(event.rivalId)!.name };
  state().finishEvent(event.id, { ...fightEventResult(summary, names), finishedAt: "x" });
  return state().getEvent(event.id)!.result!;
}

const decisionWin = (s: FightSummary) => s.winner === "a" && s.method === "decision";
const koWin = (s: FightSummary) => s.winner === "a" && s.method === "ko";
const loss = (s: FightSummary) => s.winner === "b";

describe("efectos tras la pelea simulada", () => {
  it("victoria por decisión: récord, premio, popularidad, sueldo y caja", () => {
    const b = setup();
    const cashBefore = state().gymState.cash;
    const gymPop = state().gymState.popularity;
    const { event, summary } = simulatedEvent(b.id, decisionWin);
    const result = finish(event, summary);
    expect(result).toMatchObject({ outcome: "win", method: "decision", round: 5 });
    expect(result.score).toEqual({ player: summary.score.a, rival: summary.score.b });
    expect(boxerNow(b.id)).toMatchObject({ wins: 1, losses: 0 });
    expect(result.economy!.prize.amount).toBeGreaterThan(0);
    expect(result.economy!.popularityDelta).toBeGreaterThan(0);
    expect(boxerNow(b.id).popularity).toBeGreaterThan(b.popularity);
    expect(state().gymState.cash).toBe(cashBefore + result.economy!.totalIncome - foodSpent());
    expect(result.gym).toMatchObject({ salary: fightSalary(b.popularity) });
    expect(state().gymState.popularity).toBeGreaterThan(gymPop);
  });

  it("victoria por KO: suma bonus de KO frente a la decisión", () => {
    const b1 = setup("uid-dec");
    const dec = simulatedEvent(b1.id, decisionWin);
    const decEco = finish(dec.event, dec.summary).economy!;
    const gymPopDec = state().gymState.popularity;

    const b2 = setup("uid-ko");
    const ko = simulatedEvent(b2.id, koWin);
    const result = finish(ko.event, ko.summary);
    expect(result).toMatchObject({ outcome: "win", method: "ko", round: ko.summary.round });
    expect(result.summary).toContain(`por KO en el asalto ${ko.summary.round}`);
    expect(boxerNow(b2.id)).toMatchObject({ wins: 1, losses: 0 });
    expect(result.economy!.popularityDelta).toBeGreaterThan(decEco.popularityDelta);
    expect(result.economy!.prize.amount).toBeGreaterThan(decEco.prize.amount);
    expect(state().gymState.popularity).toBeGreaterThan(gymPopDec);
  });

  it("derrota: suma la derrota, baja la popularidad y paga menos", () => {
    const b1 = setup("uid-win");
    const win = simulatedEvent(b1.id, decisionWin);
    const winEco = finish(win.event, win.summary).economy!;

    const b = setup("uid-loss");
    const cashBefore = state().gymState.cash;
    const { event, summary } = simulatedEvent(b.id, loss);
    const result = finish(event, summary);
    expect(result.outcome).toBe("loss");
    expect(boxerNow(b.id)).toMatchObject({ wins: 0, losses: 1 });
    expect(result.economy!.popularityDelta).toBeLessThan(0);
    expect(result.economy!.prize.amount).toBeLessThan(winEco.prize.amount);
    expect(state().gymState.cash).toBe(cashBefore + result.economy!.totalIncome - foodSpent());
    expect(result.gym).toMatchObject({ salary: fightSalary(b.popularity) });
  });

  it("un KO técnico se paga como KO", () => {
    const b1 = setup("uid-ko2");
    const ko = simulatedEvent(b1.id, koWin);
    const koPrize = finish(ko.event, ko.summary).economy!.prize.amount;

    const b2 = setup("uid-tko");
    const tko = simulatedEvent(b2.id, koWin);
    const result = finish(tko.event, { ...tko.summary, method: "tko" });
    expect(result.method).toBe("tko");
    expect(result.economy!.prize.amount).toBe(koPrize);
  });
});

describe("páginas de prep y pelea con la simulación real", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("confirmar la preparación guarda el plan en el evento", async () => {
    const b = setup("uid-prep");
    const rival = state().rivals()[0]!;
    const event = state().createEvent({ date: START, eventType: "friendly", boxerId: b.id, rivalId: rival.id });
    render(
      <MemoryRouter initialEntries={[`/evento/${event.id}/prep`]}>
        <Routes>
          <Route path="/evento/:id/prep" element={<EventPrepPage />} />
          <Route path="/evento/:id" element={<p>ficha</p>} />
          <Route path="/evento/:id/lobby" element={<p>lobby</p>} />
          <Route path="/evento/:id/pelea" element={<p>pelea</p>} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.setup().click(screen.getByRole("button", { name: "Confirmar pelea" }));
    const saved = state().getEvent(event.id)!;
    expect(saved.status).toBe("fight");
    expect(saved.preparation!.playerStyle).toBe("estilista");
    expect(Object.keys(saved.preparation!.plansByRound)).toEqual(["1", "2", "3"]);
    expect(screen.getByText("lobby")).toBeInTheDocument();
  });

  it("si la pelea ya empezó, volver a la ficha reanuda el combate", () => {
    const b = setup("uid-resume-fight");
    const rival = state().rivals()[0]!;
    const event = state().createEvent({
      date: START,
      eventType: "friendly",
      boxerId: b.id,
      rivalId: rival.id,
    });
    state().updateEvent(event.id, {
      status: "fight",
      preparation: {
        playerStyle: "estilista",
        plansByRound: { "1": { tactica: "equilibrada", guardia: "alta" } },
      },
    });
    render(
      <MemoryRouter initialEntries={[`/evento/${event.id}`]}>
        <Routes>
          <Route path="/evento/:id" element={<EventHubPage />} />
          <Route path="/evento/:id/prep" element={<p>prep</p>} />
          <Route path="/evento/:id/pelea" element={<p>pelea</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("pelea")).toBeInTheDocument();
    expect(screen.queryByText("prep")).toBeNull();
    expect(screen.queryByTestId("event-hub-prep")).toBeNull();
  });

  it("prep de pelea futura agenda el plan y no entra al combate", async () => {
    const b = setup("uid-prep-future");
    const rival = state().rivals()[0]!;
    const future = "2026-03-10";
    const event = state().createEvent({
      date: future,
      time: "21:00",
      eventType: "friendly",
      boxerId: b.id,
      rivalId: rival.id,
    });
    render(
      <MemoryRouter initialEntries={[`/evento/${event.id}/prep`]}>
        <Routes>
          <Route path="/" element={<p>inicio</p>} />
          <Route path="/evento/:id" element={<p>ficha</p>} />
          <Route path="/evento/:id/prep" element={<EventPrepPage />} />
          <Route path="/evento/:id/pelea" element={<p>pelea</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("prep-training-cta")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Confirmar pelea" }));
    const saved = state().getEvent(event.id)!;
    expect(saved.status).toBe("prep");
    expect(saved.preparation?.playerStyle).toBe("estilista");
    expect(screen.getByText("ficha")).toBeInTheDocument();
    expect(screen.queryByText("pelea")).not.toBeInTheDocument();
    expect(state().gameDate).toBe(START);
  });

  it("la pantalla de pelea termina el evento con el resultado simulado", () => {
    const b = setup("uid-page");
    const { event, summary } = simulatedEvent(b.id, koWin);
    // Reach the scheduled fight date/time so the pelea route does not bounce to prep.
    useManagerStore.setState({
      gameDate: event.date,
      gameTime: event.time ?? "08:00",
    });
    const expectedNames = {
      a: boxerNow(b.id).name,
      b: state().getBoxer(event.rivalId)!.name,
    };
    const expected = fightEventResult(summary, expectedNames);
    const inputBefore = boutInputFor(event, boxerNow(b.id), state().getBoxer(event.rivalId)!);
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    useMatchStore.getState().reset();
    render(
      <MemoryRouter initialEntries={[`/evento/${event.id}/pelea`]}>
        <Routes>
          <Route path="/evento/:id/pelea" element={<EventFightPage />} />
          <Route path="/evento/:id/resultado" element={<EventResultPage />} />
        </Routes>
      </MemoryRouter>,
    );
    act(() => {
      screen.getByTestId("fight-intro-skip").click();
    });
    expect(screen.getByTestId("hud-side-blue")).toHaveTextContent("Leo Díaz");
    const hudFace = within(screen.getByTestId("hud-side-blue")).getByTestId(
      "fight-hud-player-face",
    );
    expect(hudFace).toHaveAttribute(
      "data-face-id",
      faceKey(resolveBoxerFace(boxerNow(b.id))),
    );
    expect(
      within(screen.getByTestId("hud-side-red")).queryByTestId("fight-hud-player-face"),
    ).toBeNull();
    const log = useMatchStore.getState().eventLog;
    expect(log[log.length - 1]?.type).toBe("match_end");
    act(() => {
      useMatchStore.getState().setSeekIndex(log.length - 2);
      useMatchStore.getState().setPlaying(true);
    });
    // Last events are often epic (KO + match_end). Fake-timer rAF loses some
    // dt vs wall advances, so wait until done with a budget scaled to pacing
    // (the old fixed 6s broke after EVENT_INTERVAL_MS 900→1350 in #55).
    const endHold = Math.round(EVENT_INTERVAL_MS * EVENT_HOLD_MULTIPLIER.epic);
    const budget = endHold * 4 + 5000;
    for (let t = 0; t < budget && state().getEvent(event.id)!.status !== "done"; t += 50) {
      act(() => {
        vi.advanceTimersByTime(50);
      });
    }
    const done = state().getEvent(event.id)!;
    expect(done.status).toBe("done");
    expect(done.result).toMatchObject({ ...expected, finishedAt: expect.any(String) });
    expect(done.result!.replay).toEqual(
      fightReplay({ input: inputBefore, engineVersion: ENGINE_VERSION }, expectedNames),
    );
    expect(screen.getByTestId("fight-result")).toHaveTextContent("Victoria");
    expect(screen.getByTestId("fight-method")).toHaveTextContent(`KO · asalto ${summary.round}`);
  });
});
