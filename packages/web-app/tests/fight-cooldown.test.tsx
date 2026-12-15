import { beforeEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import { BoxersPage } from "../src/components/boxers/BoxersPage";
import { EventPrepPage } from "../src/components/event/EventPrepPage";
import { SocialCategoryPage } from "../src/components/social/SocialCategoryPage";
import { EVENTS_PATH } from "../src/data/navigation";
import { useManagerStore } from "../src/stores/managerStore";
import { passDays } from "./helpers/time";

const START = "2026-03-02";
const store = () => useManagerStore.getState();

function setup() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-cooldown");
  useManagerStore.setState({
    gameDate: START,
    gymState: { ...store().gymState, asOf: START, weekStart: START, lastActivityDate: START },
  });
  return store().addBoxer({
    name: "Leo Díaz",
    nickname: "Rayo",
    weightClass: PLAYABLE_WEIGHT_CLASS,
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta", "baja"],
    skills: { jab: 20, cross: 30 },
    age: 22,
  });
}

function schedule(boxerId: string, date: string) {
  return store().createEvent({
    date,
    eventType: "friendly",
    boxerId,
    rivalId: store().rivals()[0]!.id,
  });
}

function fightNow(boxerId: string) {
  const ev = schedule(boxerId, store().gameDate);
  store().finishEvent(ev.id, { outcome: "win", summary: "", finishedAt: "x" });
  return ev;
}

const listing = {
  id: "amistosa",
  kind: "amistosa",
  label: "Pelea amistosa",
  description: "",
  eventType: "friendly" as const,
  rounds: 4,
  eligible: true,
  locked: false,
  lockReason: null,
} as unknown as Parameters<ReturnType<typeof store>["enrollInListing"]>[0]["listing"];

function renderBoxers(path = "/boxeadores") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/boxeadores" element={<BoxersPage />} />
        <Route
          path="/social/categoria/:weightClass/eventos"
          element={<SocialCategoryPage events />}
        />
        <Route path="/evento/:id/prep" element={<EventPrepPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("descanso entre peleas", () => {
  beforeEach(() => {
    setup();
  });

  it("un boxeador sin peleas (o de un guardado antiguo) no tiene descanso", () => {
    const b = store().boxers.find((x) => !x.isRival)!;
    expect(b.lastBoutDate).toBeUndefined();
    expect(() => schedule(b.id, START)).not.toThrow();
  });

  it("registra la fecha de la pelea y bloquea 3 días de juego", async () => {
    const b = store().boxers.find((x) => !x.isRival)!;
    fightNow(b.id);
    expect(store().getBoxer(b.id)!.lastBoutDate).toBe(START);
    expect(() => schedule(b.id, "2026-03-20")).toThrow(
      "Descansa 3 días más (disponible el 2026-03-05).",
    );
    passDays(2);
    const blocked = await store().enrollInListing({
      listing,
      boxerId: b.id,
      rivalId: store().rivals()[0]!.id,
    });
    expect(blocked.ok).toBe(false);
    if (blocked.ok) throw new Error("expected block");
    expect(blocked.reason).toMatch(/^Descansa 1 día más/);
    passDays(1);
    expect(() => schedule(b.id, store().gameDate)).not.toThrow();
  });

  it("no deja agendar dos peleas a menos de 3 días entre sí", () => {
    const b = store().boxers.find((x) => !x.isRival)!;
    schedule(b.id, "2026-03-10");
    expect(() => schedule(b.id, "2026-03-12")).toThrow(/Ya tiene una pelea el 2026-03-10/);
    expect(() => schedule(b.id, "2026-03-13")).not.toThrow();
  });

  it("no termina una pelea agendada antes de cumplir el descanso", () => {
    const b = store().boxers.find((x) => !x.isRival)!;
    const legacy = schedule(b.id, START);
    useManagerStore.setState({
      boxers: store().boxers.map((x) => (x.id === b.id ? { ...x, lastBoutDate: START } : x)),
    });
    store().finishEvent(legacy.id, { outcome: "win", summary: "", finishedAt: "x" });
    expect(store().getEvent(legacy.id)!.status).not.toBe("done");
  });

  it("las peleas del tutorial no se bloquean ni dejan descanso", () => {
    const b = store().boxers.find((x) => !x.isRival)!;
    const ev = schedule(b.id, START);
    useManagerStore.setState({
      tutorial: { ...store().tutorial, fightIds: [ev.id] },
      boxers: store().boxers.map((x) => (x.id === b.id ? { ...x, lastBoutDate: undefined } : x)),
    });
    store().finishEvent(ev.id, { outcome: "win", summary: "", finishedAt: "x" });
    expect(store().getEvent(ev.id)!.status).toBe("done");
    expect(store().getBoxer(b.id)!.lastBoutDate).toBeUndefined();
  });

  it("la tarjeta y la inscripción muestran cuándo estará disponible", () => {
    const b = store().boxers.find((x) => !x.isRival)!;
    fightNow(b.id);
    const { unmount } = renderBoxers();
    const card = screen.getByTestId(`roster-card-${b.id}`);
    expect(within(card).getByTestId(`fight-rest-${b.id}`)).toHaveTextContent(
      "Descansa 3 días más (disponible el 2026-03-05).",
    );
    unmount();

    renderBoxers(EVENTS_PATH);
    expect(screen.getByTestId(`fight-rest-${b.id}`)).toHaveTextContent("Descansa 3 días más");
    const listings = screen.getAllByTestId(/^event-listing-/);
    expect(listings.length).toBeGreaterThan(0);
    for (const l of listings) expect(l).toHaveAttribute("data-locked", "true");
  });

  it("sin descanso pendiente no aparece el indicador", () => {
    const b = store().boxers.find((x) => !x.isRival)!;
    fightNow(b.id);
    passDays(3);
    renderBoxers();
    expect(screen.queryByTestId(`fight-rest-${b.id}`)).toBeNull();
  });
});
