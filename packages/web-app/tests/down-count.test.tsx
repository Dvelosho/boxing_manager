import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { MatchPlayer } from "../src/components/match/MatchPlayer";
import { CountZoom, countZoomScale } from "../src/components/match/CountZoom";
import { useMatchStore } from "../src/stores/matchStore";
import {
  COUNT_BELL,
  COUNT_LEAD_MS,
  COUNT_MAX,
  COUNT_STEP_MS,
  COUNT_ZOOM_MS,
} from "../src/config/fightTiming";
import {
  countAtTime,
  countColor,
  countTimeMs,
  downCountAt,
  downHoldMs,
  downSequenceAt,
  isSlowMoAt,
  isStandEvent,
} from "../src/utils/downCount";
import { countCue, lineSeed, standLines, fallLines, staysLines } from "../src/data/refereeLines";
import { eventHoldMs } from "../src/utils/playbackTiming";
import { decisionFight, countOutFight, tkoFight } from "./helpers/fights";

vi.mock("../src/render/PixiRenderer", () => ({
  PixiRenderer: () => <div data-testid="pixi-stub" />,
}));

let tick = 0;
function ev(type: string, target: string, data: Record<string, unknown> = {}, extra: Partial<GameEvent> = {}): GameEvent {
  tick += 10;
  return { type, tick, target, highlight: "none", category: "combat", data, ...extra } as GameEvent;
}
const roundStart = () => ev("round_start", "match", { round: 1 }, { highlight: "phase", category: "phase" });
const roundEnd = () => ev("round_end", "match", { round: 1 }, { highlight: "phase", category: "phase" });
const knockdown = (t = "fighter2") =>
  ev("KNOCKDOWN", t, { attackerId: t === "fighter2" ? "fighter1" : "fighter2" }, { highlight: "critical", category: "knockdown" });
const failedGetup = (count: number, t = "fighter2") =>
  ev("getup", t, { getupType: "FAILED", success: false, count }, { category: "getup" });
const standGetup = (count: number, t = "fighter2") =>
  ev("getup", t, { getupType: "EASY", success: true, count }, { category: "getup" });
const countOut = (t = "fighter2") => ev("KO", t, { count: 10 }, { category: "getup", highlight: "epic" });
const punch = () => ev("punch_landed", "fighter2", { attackerId: "fighter1", actionId: "jab" });

/** KD at 2, a failed try at 4 and standing at 8. */
function standingLog(): GameEvent[] {
  tick = 0;
  return [roundStart(), punch(), knockdown(), failedGetup(4), standGetup(8), punch(), punch(), punch(), roundEnd()];
}

describe("secuencia de caída en el log", () => {
  it("la caída que se levanta cubre desde la caída hasta la levantada", () => {
    const log = standingLog();
    expect(downSequenceAt(log, 1)).toBeNull();
    for (const i of [2, 3, 4]) {
      expect(downSequenceAt(log, i)).toMatchObject({ start: 2, end: 4, kind: "stands", endCount: 8, side: "b" });
    }
    expect(downSequenceAt(log, 5)).toBeNull();
    expect(isStandEvent(log, 4)).toBe(true);
    expect(isStandEvent(log, 3)).toBe(false);
  });

  it("KO por cuenta: termina en el KO a los 10", () => {
    tick = 0;
    const log = [roundStart(), knockdown(), failedGetup(4), failedGetup(7), countOut()];
    expect(downSequenceAt(log, 1)).toMatchObject({ kind: "out", end: 4, endCount: COUNT_MAX });
  });

  it("TKO a la tercera caída: no hay cuenta", () => {
    tick = 0;
    const log = [roundStart(), knockdown(), ev("TKO", "fighter2", {}, { category: "system", highlight: "epic" })];
    expect(downSequenceAt(log, 1)).toBeNull();
    expect(downHoldMs(log, 1)).toBeNull();
  });

  it("si suena la campana con el boxeador en la lona la cuenta se corta", () => {
    tick = 0;
    const log = [roundStart(), knockdown(), roundEnd()];
    expect(downSequenceAt(log, 1)).toMatchObject({ kind: "bell", start: 1, end: 1, endCount: COUNT_BELL });
    expect(downHoldMs(log, 1)).toBe(countTimeMs(COUNT_BELL) + COUNT_STEP_MS);
  });

  it("una caída del round anterior no se arrastra", () => {
    tick = 0;
    const log = [roundStart(), knockdown(), roundEnd(), roundStart(), punch()];
    expect(downSequenceAt(log, 4)).toBeNull();
  });
});

describe("tiempos de la cuenta", () => {
  it("el árbitro dice 1 tras el instante de la caída y sube un número por segundo", () => {
    expect(countAtTime(0)).toBe(0);
    expect(countAtTime(COUNT_LEAD_MS - 1)).toBe(0);
    expect(countAtTime(COUNT_LEAD_MS)).toBe(1);
    expect(countAtTime(COUNT_LEAD_MS + COUNT_STEP_MS)).toBe(2);
    expect(countAtTime(1e9)).toBe(COUNT_MAX);
    expect(countTimeMs(1)).toBe(COUNT_LEAD_MS);
    expect(countTimeMs(10)).toBe(COUNT_LEAD_MS + 9 * COUNT_STEP_MS);
  });

  it("la caída se sostiene hasta el primer intento y cada intento hasta el siguiente", () => {
    const log = standingLog();
    expect(downHoldMs(log, 2)).toBe(countTimeMs(4));
    expect(downHoldMs(log, 3)).toBe(countTimeMs(8) - countTimeMs(4));
    expect(downHoldMs(log, 4)).toBeNull();
    expect(downHoldMs(log, 1)).toBeNull();
  });

  it("la cuenta sigue el tiempo transcurrido y se retoma en cada intento", () => {
    const log = standingLog();
    expect(downCountAt(log, 2, 0)?.count).toBe(0);
    expect(downCountAt(log, 2, COUNT_LEAD_MS)?.count).toBe(1);
    expect(downCountAt(log, 2, countTimeMs(3))?.count).toBe(3);
    expect(downCountAt(log, 3, 0)?.count).toBe(4);
    expect(downCountAt(log, 3, COUNT_STEP_MS * 2)?.count).toBe(6);
    expect(downCountAt(log, 3, 1e6)?.count).toBe(8);
    expect(downCountAt(log, 4, 0)).toMatchObject({ count: 8, settled: true });
  });

  it("el color pasa de ámbar a rojo", () => {
    expect(countColor(1)).toMatch(/^hsl\(45 /);
    expect(countColor(COUNT_MAX)).toMatch(/^hsl\(0 /);
    expect(countColor(5)).not.toBe(countColor(9));
  });

  it("cámara lenta en la levantada y el evento siguiente, no antes ni después", () => {
    const log = standingLog();
    expect(isSlowMoAt(log, 3)).toBe(false);
    expect(isSlowMoAt(log, 4)).toBe(true);
    expect(isSlowMoAt(log, 5)).toBe(true);
    expect(isSlowMoAt(log, 6)).toBe(false);
  });
});

describe("frases del árbitro y el público", () => {
  it("hay variantes y son deterministas", () => {
    const falls = new Set(Array.from({ length: 12 }, (_, i) => fallLines(i)[0]!.text));
    expect(falls.size).toBeGreaterThan(1);
    expect(fallLines(7)).toEqual(fallLines(7));
    expect(lineSeed(120, "fighter2")).toBe(lineSeed(120, "fighter2"));
    expect(lineSeed(120, "fighter2")).not.toBe(lineSeed(120, "fighter1"));
  });

  it("al levantarse el narrador menciona el público y la cuenta; el público también habla", () => {
    const texts = Array.from({ length: 4 }, (_, i) => standLines(i, 8));
    expect(texts.some((lines) => lines[0]!.text.includes("¡El público lo alienta!"))).toBe(true);
    for (const lines of texts) {
      expect(lines[0]!.kind).toBe("narrator");
      expect(lines[0]!.text).toContain("8");
      expect(lines[1]!.kind).toBe("crowd");
    }
    expect(staysLines(0, 4)[0]!.text).toContain("4");
  });

  it("durante la cuenta el público y el narrador se turnan en los números 1, 3, 5, 7 y 9", () => {
    expect(countCue(1, 0)!.kind).toBe("crowd");
    expect(countCue(4, 0)).toBeNull();
    const kinds = new Set([1, 3, 5, 7, 9].map((n) => countCue(n, 0)!.kind));
    expect(kinds).toEqual(new Set(["narrator", "crowd"]));
  });
});

describe("CountZoom", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("empuja un paso por segundo de cuenta hacia el boxeador caído", () => {
    render(<CountZoom side="b" count={3} speed={1}><span>ring</span></CountZoom>);
    const el = screen.getByTestId("count-zoom");
    expect(el.dataset.countZoomSide).toBe("b");
    expect(Number(el.dataset.countZoom)).toBeCloseTo(countZoomScale(3));
    expect(countZoomScale(10)).toBeLessThan(1.14);
    expect(el.style.transformOrigin).toContain("68%");
  });

  it("la transición se acorta con la velocidad", () => {
    render(<CountZoom side="a" count={2} speed={4}><span>ring</span></CountZoom>);
    expect(screen.getByTestId("count-zoom").dataset.countZoomMs).toBe(String(Math.round(COUNT_ZOOM_MS / 4)));
  });

  it("sin cuenta no hace zoom", () => {
    render(<CountZoom side={null} count={0} speed={1}><span>ring</span></CountZoom>);
    expect(screen.getByTestId("count-zoom").dataset.countZoom).toBeUndefined();
  });

  it("respeta prefers-reduced-motion", () => {
    vi.stubGlobal("matchMedia", vi.fn().mockImplementation((q: string) => ({
      matches: true, media: q, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
    render(<CountZoom side="a" count={5} speed={1}><span>ring</span></CountZoom>);
    expect(screen.getByTestId("count-zoom").dataset.countZoom).toBeUndefined();
  });
});

describe("MatchPlayer con una caída", () => {
  const vibrate = vi.fn();

  function mockReducedMotion(matches: boolean) {
    vi.stubGlobal("matchMedia", vi.fn().mockImplementation((query: string) => ({
      matches, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn(),
    })));
  }

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    useMatchStore.getState().reset();
    vibrate.mockClear();
    window.localStorage.removeItem("bm.reduceVibration");
    Object.defineProperty(navigator, "vibrate", { configurable: true, value: vibrate });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function advance(ms: number) {
    for (let t = 0; t < ms; t += 50) act(() => void vi.advanceTimersByTime(50));
  }

  function start(log: GameEvent[], at = 2, speed: 1 | 2 | 4 = 1) {
    render(<MatchPlayer eventLog={log} totalRounds={1} />);
    act(() => {
      useMatchStore.getState().setSeekIndex(at);
      useMatchStore.getState().setSpeed(speed);
      useMatchStore.getState().setPlaying(true);
    });
  }

  const seek = () => useMatchStore.getState().seekIndex;

  it("la pelea queda en pausa en la caída mientras corre la cuenta de 1 en 1", () => {
    start(standingLog());
    expect(screen.queryByTestId("referee-count")).not.toBeInTheDocument();

    advance(COUNT_LEAD_MS + 100);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", "1");
    expect(screen.getByText(/Pelea en pausa/)).toBeInTheDocument();

    advance(COUNT_STEP_MS);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", "2");
    advance(COUNT_STEP_MS);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", "3");
    expect(seek()).toBe(2);
    expect(screen.getByTestId("count-zoom").dataset.countZoom).toBeDefined();
  });

  it("vibra una vez por número y la vibración se puede desactivar", () => {
    start(standingLog());
    advance(COUNT_LEAD_MS + 100 + COUNT_STEP_MS * 2);
    const counts = vibrate.mock.calls.filter((c) => c[0] === 35);
    expect(counts).toHaveLength(3);
  });

  it("con la vibración desactivada no vibra en la cuenta", () => {
    window.localStorage.setItem("bm.reduceVibration", "1");
    start(standingLog());
    advance(COUNT_LEAD_MS + 100 + COUNT_STEP_MS * 2);
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("el botón de vibración guarda la preferencia", () => {
    render(<MatchPlayer eventLog={standingLog()} totalRounds={1} />);
    const btn = screen.getByRole("button", { name: /Vibración: sí/ });
    act(() => btn.click());
    expect(window.localStorage.getItem("bm.reduceVibration")).toBe("1");
    expect(screen.getByRole("button", { name: /Vibración: no/ })).toBeInTheDocument();
  });

  it("el intento fallido sigue la cuenta y al levantarse hay destello, cámara lenta y el público", () => {
    const log = standingLog();
    start(log);
    advance(countTimeMs(4) + 100);
    expect(seek()).toBe(3);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", "4");

    advance(countTimeMs(8) - countTimeMs(4));
    expect(seek()).toBe(4);
    expect(screen.queryByTestId("referee-count")).not.toBeInTheDocument();
    expect(screen.getByTestId("getup-flash")).toBeInTheDocument();
    expect(screen.getByTestId("slowmo-badge")).toBeInTheDocument();
    expect(screen.getByTestId("count-zoom").dataset.countZoom).toBeUndefined();
    const lines = screen.getAllByTestId("narrator-line");
    expect(lines.some((l) => l.dataset.kind === "crowd")).toBe(true);
    expect(lines.some((l) => l.textContent?.includes("8"))).toBe(true);
  });

  it("cámara lenta: la levantada dura el doble que un evento normal", () => {
    const log = standingLog();
    start(log, 4);
    const hold = eventHoldMs(log[4]);
    advance(hold + 200);
    expect(seek()).toBe(4);
    advance(hold);
    expect(seek()).toBe(5);
    advance(eventHoldMs(log[5]) * 2 + 200);
    expect(seek()).toBe(6);
  });

  it("a ×4 la cuenta corre cuatro veces más rápido", () => {
    start(standingLog(), 2, 4);
    advance((COUNT_LEAD_MS + 100) / 4 + 50);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", "1");
    advance(COUNT_STEP_MS / 4);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", "2");
    expect(screen.getByTestId("count-zoom").dataset.countZoomMs).toBe(String(Math.round(COUNT_ZOOM_MS / 4)));
  });

  it("con prefers-reduced-motion no hace zoom ni destello ni vibra, pero muestra la cuenta", () => {
    mockReducedMotion(true);
    start(standingLog());
    advance(COUNT_LEAD_MS + 100 + COUNT_STEP_MS);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", "2");
    expect(screen.getByTestId("count-zoom").dataset.countZoom).toBeUndefined();
    expect(vibrate).not.toHaveBeenCalled();
    advance(countTimeMs(8));
    expect(seek()).toBeGreaterThanOrEqual(4);
    expect(screen.queryByTestId("getup-flash")).not.toBeInTheDocument();
  });

  it("KO por cuenta: el 10 queda en pantalla como fuera", () => {
    tick = 0;
    const log = [roundStart(), punch(), knockdown(), failedGetup(4), failedGetup(7), countOut()];
    start(log);
    advance(countTimeMs(4) + (countTimeMs(7) - countTimeMs(4)) + (countTimeMs(10) - countTimeMs(7)) + 300);
    expect(seek()).toBe(5);
    expect(screen.getByTestId("referee-count")).toHaveAttribute("data-count", String(COUNT_MAX));
    expect(screen.getByText(/Fuera/)).toBeInTheDocument();
  });
});

describe("peleas reales con el motor nuevo", () => {
  it("cada caída termina en levantada, KO por cuenta, TKO o campana, y la cuenta nunca se pasa de 10", () => {
    for (const fight of [decisionFight(3), countOutFight(), tkoFight()]) {
      const log = fight.playback.events;
      log.forEach((e, i) => {
        if (e.type !== "KNOCKDOWN") return;
        const seq = downSequenceAt(log, i);
        if (seq) {
          expect(["stands", "out", "bell"]).toContain(seq.kind);
          expect(seq.endCount).toBeLessThanOrEqual(COUNT_MAX);
          for (let k = seq.start + 1; k < seq.end; k++) {
            expect(["punch_landed", "punch_missed", "punch_blocked"]).not.toContain(log[k]!.type);
          }
        }
      });
    }
  });

  it("la pelea guardada lleva la versión del motor", () => {
    expect(decisionFight(3).playback.engineVersion).toBeGreaterThanOrEqual(2);
  });
});
