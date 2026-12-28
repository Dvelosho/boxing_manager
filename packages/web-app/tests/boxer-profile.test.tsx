import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ENGINE_VERSION, simulateBout } from "@boxing-manager/sim-core/bout";
import { deriveSecondaries } from "@boxing-manager/sim-core/stats";
import { BoxerProfilePage } from "../src/components/boxers/BoxerProfilePage";
import { EventReplayPage } from "../src/components/event/EventReplayPage";
import { EVENT_HOLD_MULTIPLIER, EVENT_INTERVAL_MS } from "../src/config/fightTiming";
import { radarStats } from "../src/data/boxerStats";
import { boxerFightHistory, replayStatus } from "../src/data/fightHistory";
import {
  boutInputFor,
  defaultPlans,
  eventFightSeed,
  fightEventResult,
} from "../src/data/fightSetup";
import type { ManagerEvent } from "../src/data/types";
import { useManagerStore } from "../src/stores/managerStore";
import { useMatchStore } from "../src/stores/matchStore";
import { buildFightPlayback, summarizeBout } from "../src/utils/fightPlayback";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

const START = "2026-03-02";
const state = () => useManagerStore.getState();

function setup(uid = "uid-profile") {
  localStorage.clear();
  state().clear();
  state().loadForUid(uid);
  useManagerStore.setState({
    gameDate: START,
    gymState: { ...state().gymState, asOf: START, weekStart: START, lastActivityDate: START },
  });
  state().setGym({ name: "Gym Norte", city: "Santiago", country: "Chile" });
  return state().addBoxer({
    name: "Leo Díaz",
    nickname: "Rayo",
    weightClass: "ligero",
    fuerza: 62,
    agilidad: 48,
    vitalidad: 55,
    style: "fajador",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

/** Schedules, prepares and finishes a fight the way the fight page does. */
function playFight(boxerId: string, date = "2026-03-05"): ManagerEvent {
  const rival = state().rivals()[0]!;
  const event = state().createEvent({ date, eventType: "ranking", boxerId, rivalId: rival.id });
  const boxer = state().getBoxer(boxerId)!;
  const plans = defaultPlans(boxer, event.rounds);
  plans[1] = { ...plans[1]!, guardia: "baja" };
  state().updateEvent(event.id, {
    status: "fight",
    preparation: {
      playerStyle: "estilista",
      plansByRound: Object.fromEntries(plans.map((p, i) => [String(i + 1), p])),
    },
  });
  const prepared = state().getEvent(event.id)!;
  const input = boutInputFor(prepared, boxer, rival);
  const names = { a: boxer.name, b: rival.name };
  const bout = simulateBout(input);
  state().finishEvent(event.id, {
    ...fightEventResult(summarizeBout(bout), names, { input, engineVersion: bout.engineVersion }),
    finishedAt: "2026-03-05T12:00:00.000Z",
  });
  return state().getEvent(event.id)!;
}

describe("move presets on profile", () => {
  afterEach(() => {
    localStorage.clear();
    state().clear();
  });

  it("guarda hasta 3 presets y marca principal", () => {
    const boxer = setup();
    renderProfile(boxer.id);
    fireEvent.click(screen.getByTestId("profile-section-presets"));
    expect(screen.getByTestId("move-presets")).toBeInTheDocument();

    const name = screen.getByTestId("preset-name") as HTMLInputElement;
    act(() => {
      fireEvent.change(name, { target: { value: "Apertura" } });
      fireEvent.click(screen.getByTestId("save-primary-preset"));
    });

    const saved = state().getBoxer(boxer.id)!;
    expect(saved.movePresets).toHaveLength(1);
    expect(saved.movePresets![0]!.name).toBe("Apertura");
    expect(saved.primaryMovePresetId).toBe(saved.movePresets![0]!.id);
  });
});

function renderProfile(boxerId: string) {
  return render(
    <MemoryRouter initialEntries={[`/boxeadores/${boxerId}/perfil`]}>
      <Routes>
        <Route path="/boxeadores/:id/perfil" element={<BoxerProfilePage />} />
        <Route path="/evento/:id/repeticion" element={<EventReplayPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

// jsdom has no layout: the profile scrolls to #historial when the URL asks for it.
const scrollIntoView = vi.fn();
Element.prototype.scrollIntoView = scrollIntoView;

afterEach(() => {
  vi.useRealTimers();
  scrollIntoView.mockClear();
});

describe("radar de stats", () => {
  it("usa los 6 derivados de sim-core con el estilo del boxeador", () => {
    const b = setup();
    const stats = radarStats(b);
    const derived = deriveSecondaries(
      { fuerza: b.fuerza, agilidad: b.agilidad, vitalidad: b.vitalidad },
      b.style,
    );
    expect(stats.map((s) => s.key)).toEqual([
      "daño",
      "defensa",
      "velocidad",
      "equilibrio",
      "resistencia",
      "energia",
    ]);
    for (const s of stats) expect(s.value).toBe(derived[s.key]);
    expect(stats[0]!.formula).toBe("FUE×0,65 + AGI×0,15 · fajador +8 %");
    expect(stats[1]!.formula).toBe("AGI×0,5 + VIT×0,3 · fajador −5 %");
  });

  it("el perfil dibuja el radar SVG y la lista con fórmulas", () => {
    const b = setup();
    renderProfile(b.id);
    const profile = screen.getByTestId("boxer-profile");
    expect(profile).toHaveTextContent("Leo Díaz");
    expect(profile).toHaveTextContent("Gym Norte");
    const radar = screen.getByTestId("stat-radar");
    expect(radar.getAttribute("aria-label")).toContain("Energía");
    expect(screen.getByTestId("stat-radar-shape").getAttribute("points")!.split(" ")).toHaveLength(6);
    expect(within(screen.getByTestId("stat-list")).getAllByRole("listitem")).toHaveLength(6);
    expect(screen.getByTestId("fight-history-empty")).toBeInTheDocument();
  });

  it("deja movimientos en la ficha y presets en su sección", () => {
    const b = setup();
    renderProfile(b.id);
    expect(screen.queryByTestId("profile-guardias")).toBeNull();
    expect(screen.queryByTestId("guard-row-alta")).toBeNull();
    expect(screen.getByTestId("profile-ficha-movimientos")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-moves-board")).toBeInTheDocument();
    expect(screen.getByTestId("skill-node-jab")).toBeInTheDocument();
    expect(screen.queryByTestId("profile-movimientos")).toBeNull();
    expect(screen.queryByTestId("profile-move-presets")).toBeNull();

    fireEvent.click(screen.getByTestId("profile-section-movimientos"));
    expect(screen.getByTestId("profile-movimientos")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-moves-board")).toBeInTheDocument();
    expect(screen.getByTestId("skill-node-jab")).toBeInTheDocument();
    expect(screen.getByTestId("skill-progress-jab")).toHaveTextContent("20 / 100");
    expect(screen.queryByTestId("stat-radar")).toBeNull();
    expect(screen.queryByTestId("profile-ficha-movimientos")).toBeNull();

    fireEvent.click(screen.getByTestId("profile-section-presets"));
    expect(screen.getByTestId("profile-move-presets")).toBeInTheDocument();
    expect(screen.getByTestId("move-presets")).toBeInTheDocument();
    expect(screen.queryByTestId("boxer-moves-board")).toBeNull();
  });

  it("no muestra el botón Editar; la ruta de edición sigue existiendo aparte", () => {
    const b = setup();
    renderProfile(b.id);
    expect(screen.queryByRole("link", { name: /^Editar$/i })).not.toBeInTheDocument();
  });

  it("muestra la cara y permite editarla desde el perfil", () => {
    const b = setup();
    renderProfile(b.id);
    expect(screen.getByTestId("boxer-face-portrait")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("boxer-face-edit"));
    expect(screen.getByTestId("boxer-face-edit-modal")).toBeInTheDocument();
    expect(screen.getByTestId("boxer-face-editor")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("face-template-t-maestro"));
    fireEvent.click(screen.getByTestId("face-part-accessory-toggle"));
    fireEvent.click(screen.getByTestId("face-option-accessory-arete"));
    fireEvent.click(screen.getByTestId("boxer-face-edit-save"));
    const saved = state().getBoxer(b.id)!.face!;
    expect(saved.template).toBe("t-maestro");
    expect(saved.hair).toBe("entradas");
    expect(saved.accessory).toBe("arete");
  });
});

describe("historial de peleas", () => {
  it("guarda con la pelea lo necesario para reproducirla", () => {
    const b = setup();
    const event = playFight(b.id);
    const replay = event.result!.replay!;
    expect(replay.engineVersion).toBe(ENGINE_VERSION);
    expect(replay.input.seed).toBe(eventFightSeed(event));
    expect(replay.input.fighter1.style).toBe("estilista");
    expect(replay.input.fighter1.plans[1]!.guardia).toBe("baja");
    expect(replay.input.fighter1.primaries).toEqual({ fuerza: 62, agilidad: 48, vitalidad: 55 });
    expect(event.result!.rivalName).toBe(replay.names.b);
  });

  it("la repetición da la misma pelea aunque el boxeador haya cambiado", () => {
    const b = setup();
    const event = playFight(b.id);
    state().updateBoxer(b.id, { fuerza: 95, style: "contragolpeador" });
    const replay = event.result!.replay!;
    const again = fightEventResult(
      summarizeBout(simulateBout(replay.input)),
      replay.names,
    );
    expect(again).toMatchObject({
      outcome: event.result!.outcome,
      method: event.result!.method,
      round: event.result!.round,
      punches: event.result!.punches,
      knockdowns: event.result!.knockdowns,
      score: event.result!.score,
    });
  });

  it("lista rival, resultado, método, round, fecha, premio y popularidad", () => {
    const b = setup();
    const first = playFight(b.id, "2026-03-05");
    for (let i = 0; i < 3; i++) state().advanceToNextDay();
    const second = playFight(b.id, "2026-03-20");
    const history = boxerFightHistory(state().events, state().boxers, b.id);
    expect(history.map((h) => h.eventId)).toEqual([second.id, first.id]);
    expect(history[0]).toMatchObject({
      date: "2026-03-20",
      rivalName: second.result!.rivalName,
      outcome: second.result!.outcome,
      method: second.result!.method,
      round: second.result!.round,
      prize: second.result!.economy!.prize.amount,
      popularityDelta: second.result!.economy!.popularityDelta,
      replay: { ok: true },
    });

    renderProfile(b.id);
    const items = screen.getAllByTestId("fight-history-item");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent(`vs ${second.result!.rivalName}`);
    expect(items[0]).toHaveTextContent("2026-03-20");
    expect(within(items[0]!).getByTestId("fight-history-economy")).toHaveTextContent(/Premio \$/);
    expect(within(items[0]!).getByRole("link", { name: "Ver de nuevo la pelea" })).toHaveAttribute(
      "href",
      `/evento/${second.id}/repeticion`,
    );
  });

  it("ver de nuevo reproduce la pelea y vuelve al perfil al terminar", () => {
    const b = setup();
    const event = playFight(b.id);
    useMatchStore.getState().reset();
    renderProfile(b.id);
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    fireEvent.click(screen.getByRole("link", { name: "Ver de nuevo la pelea" }));
    expect(screen.getByTestId("fight-replay-page")).toHaveTextContent(`Repetición · ${event.date}`);
    expect(screen.getByTestId("hud-side-blue")).toHaveTextContent("Leo Díaz");
    const log = useMatchStore.getState().eventLog;
    const { input, names } = event.result!.replay!;
    expect(log).toEqual(buildFightPlayback(simulateBout(input), { names }).events);
    act(() => {
      useMatchStore.getState().setSeekIndex(log.length - 2);
      useMatchStore.getState().setPlaying(true);
    });
    const endHold = Math.round(EVENT_INTERVAL_MS * EVENT_HOLD_MULTIPLIER.epic);
    const budget = endHold * 4 + 5000;
    for (let t = 0; t < budget && !screen.queryByTestId("boxer-profile"); t += 50) {
      act(() => {
        vi.advanceTimersByTime(50);
      });
    }
    expect(screen.getByTestId("boxer-profile")).toBeInTheDocument();
    expect(scrollIntoView.mock.contexts).toContain(document.getElementById("historial"));
    expect(state().getEvent(event.id)!.result).toEqual(event.result);
  });

  it("con otro motor muestra el resultado guardado y desactiva ver de nuevo", () => {
    const b = setup();
    const event = playFight(b.id);
    const old = ENGINE_VERSION - 1;
    state().updateEvent(event.id, {
      result: { ...event.result!, replay: { ...event.result!.replay!, engineVersion: old } },
    });
    expect(replayStatus(state().getEvent(event.id)!)).toMatchObject({ ok: false, reason: "engine" });

    renderProfile(b.id);
    const item = screen.getByTestId("fight-history-item");
    expect(item).toHaveTextContent(event.result!.rivalName!);
    const button = within(item).getByRole("button", { name: "Ver de nuevo la pelea" });
    expect(button).toBeDisabled();
    expect(within(item).getByTestId("fight-replay-note")).toHaveTextContent(
      `motor v${old}; el motor actual (v${ENGINE_VERSION})`,
    );
  });

  it("una versión inválida cuenta como v1 y la ruta de repetición vuelve al perfil", () => {
    const b = setup();
    const event = playFight(b.id);
    state().updateEvent(event.id, {
      result: { ...event.result!, replay: { ...event.result!.replay!, engineVersion: 0 } },
    });
    expect(boxerFightHistory(state().events, state().boxers, b.id)[0]).toMatchObject({
      engineVersion: 1,
      replay: { ok: false, reason: "engine" },
    });
    render(
      <MemoryRouter initialEntries={[`/evento/${event.id}/repeticion`]}>
        <Routes>
          <Route path="/boxeadores/:id/perfil" element={<BoxerProfilePage />} />
          <Route path="/evento/:id/repeticion" element={<EventReplayPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("boxer-profile")).toBeInTheDocument();
    expect(screen.queryByTestId("fight-replay-page")).toBeNull();
  });
});

describe("partidas guardadas antes del historial", () => {
  it("cargan sin romper: muestran el resultado y no ofrecen repetición", () => {
    const b = setup("uid-legacy-history");
    const rival = state().rivals()[0]!;
    const legacy: ManagerEvent = {
      id: "event-legacy",
      date: "2026-02-10",
      eventType: "friendly",
      rounds: 3,
      boxerId: b.id,
      rivalId: rival.id,
      status: "done",
      result: { outcome: "win", summary: "Leo gana.", finishedAt: "2026-02-10T10:00:00.000Z" },
      createdAt: "2026-02-01T00:00:00.000Z",
    };
    const gone: ManagerEvent = {
      ...legacy,
      id: "event-gone",
      date: "2026-02-01",
      rivalId: "rival-borrado",
      result: { outcome: "loss", method: "ko", round: 2, summary: "x", finishedAt: "y" },
    };
    const raw = JSON.parse(localStorage.getItem("bm-manager-v1:uid-legacy-history")!);
    localStorage.setItem(
      "bm-manager-v1:uid-legacy-history",
      JSON.stringify({ ...raw, events: [legacy, gone] }),
    );
    state().clear();
    state().loadForUid("uid-legacy-history");

    expect(state().getEvent("event-legacy")!.result!.rivalName).toBe(rival.name);
    const history = boxerFightHistory(state().events, state().boxers, b.id);
    expect(history).toMatchObject([
      { rivalName: rival.name, method: "decision", round: null, prize: null, popularityDelta: null },
      { rivalName: "Rival retirado", method: "ko", round: 2 },
    ]);
    expect(history[0]!.replay).toMatchObject({ ok: false, reason: "legacy" });
    expect(history[0]!.engineVersion).toBe(1);

    renderProfile(b.id);
    const items = screen.getAllByTestId("fight-history-item");
    expect(items[0]).toHaveTextContent("Victoria");
    expect(within(items[0]!).getByTestId("fight-history-economy")).toHaveTextContent("Premio —");
    expect(within(items[0]!).getByRole("button", { name: "Ver de nuevo la pelea" })).toBeDisabled();
    expect(within(items[0]!).getByTestId("fight-replay-note")).toHaveTextContent(
      "antes del historial (motor v1)",
    );
  });
});
