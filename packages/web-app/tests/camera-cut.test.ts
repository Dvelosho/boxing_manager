import { describe, expect, it } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import {
  COMIC_CUT_HOLD_MS,
  EVENT_INTERVAL_MS,
} from "../src/config/fightTiming";
import { cameraCutForEvent } from "../src/utils/cameraCut";
import type { PlaybackVisual } from "../src/utils/fightPlayback";

function ev(
  type: GameEvent["type"],
  target: string,
  data: Record<string, unknown> = {},
  highlight: GameEvent["highlight"] = "none",
): GameEvent {
  return { type, tick: 0, target, data, highlight, category: "combat" };
}

describe("cameraCutForEvent", () => {
  it("KO y caída enfocan al boxeador caído con escala fuerte", () => {
    const ko = cameraCutForEvent(ev("KO", "fighter1"));
    expect(ko).toMatchObject({ side: "a" });
    expect(ko!.scale).toBeGreaterThan(1.3);
    const kd = cameraCutForEvent(ev("KNOCKDOWN", "fighter2", { attackerId: "fighter1" }));
    expect(kd).toMatchObject({ side: "b" });
    expect(kd!.scale).toBeGreaterThan(1.2);
  });

  it("contragolpe y golpes epic/critical cortan al que recibe", () => {
    const visuals: PlaybackVisual[] = [{ kind: "counter", side: "a" }];
    const counter = cameraCutForEvent(
      ev("punch_landed", "fighter2", { attackerId: "fighter1", visuals }),
    );
    expect(counter).toMatchObject({ side: "b" });
    const epic = cameraCutForEvent(
      ev("punch_landed", "fighter1", { attackerId: "fighter2" }, "epic"),
    );
    expect(epic).toMatchObject({ side: "a" });
  });

  it("golpes normales y anuncios de combo no cortan", () => {
    expect(
      cameraCutForEvent(ev("punch_landed", "fighter2", { attackerId: "fighter1" })),
    ).toBeNull();
    expect(cameraCutForEvent(ev("combo", "fighter1", { attackerId: "fighter1" }))).toBeNull();
    expect(cameraCutForEvent(null)).toBeNull();
  });

  it("el hold del corte cabe dentro del intervalo de evento", () => {
    expect(COMIC_CUT_HOLD_MS).toBeLessThan(EVENT_INTERVAL_MS);
  });
});
