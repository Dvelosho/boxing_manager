import { describe, expect, it } from "vitest";
import { addDays } from "@boxing-manager/sim-core/training";
import {
  trainingGapHref,
  trainingGapsForDate,
  weekCalendar,
} from "../src/data/calendarEvents";

const START = "2026-03-02";

describe("calendar training gaps", () => {
  it("trainingGapHref apunta a asignar entrenamiento del boxeador", () => {
    expect(trainingGapHref("b1", "2026-03-04")).toBe(
      "/entrenamiento?boxeador=b1&dia=2026-03-04",
    );
  });

  it("weekCalendar expone un gap por cada boxeador sin sesión", () => {
    const days = weekCalendar({
      gameDate: START,
      events: [],
      missions: [],
      story: { mafiaStatus: "none" },
      roster: [
        { id: "a", name: "Ana" },
        { id: "b", name: "Bruno" },
      ],
      trainingSchedule: [
        {
          boxerId: "a",
          gameDate: START,
          sessions: [{ type: "descanso" }],
          paid: 0,
        },
      ],
    });
    const today = days.find((d) => d.isToday)!;
    expect(today.trainingGaps).toHaveLength(1);
    expect(today.trainingGaps[0]).toMatchObject({
      boxerId: "b",
      name: "Bruno",
      href: trainingGapHref("b", START),
    });
    expect(today.items.filter((i) => i.kind === "training-gap")).toHaveLength(1);
  });

  it("un descanso explícito cuenta como sesión (sin badge)", () => {
    const gaps = trainingGapsForDate({
      date: START,
      events: [],
      roster: [{ id: "a", name: "Ana" }],
      trainingSchedule: [
        {
          boxerId: "a",
          gameDate: START,
          sessions: [{ type: "descanso" }],
          paid: 0,
        },
      ],
    });
    expect(gaps).toEqual([]);
  });

  it("días pasados listan gaps sin enlace de asignación", () => {
    const past = addDays(START, -1);
    const gaps = trainingGapsForDate({
      date: past,
      events: [],
      roster: [{ id: "a", name: "Ana" }],
      linkable: false,
    });
    expect(gaps).toEqual([
      expect.objectContaining({ boxerId: "a", name: "Ana", href: undefined }),
    ]);
  });
});
