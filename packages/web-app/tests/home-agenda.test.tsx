import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { addDays } from "@boxing-manager/sim-core/training";
import { AppShell } from "../src/components/layout/AppShell";
import { HomePage } from "../src/components/home/HomePage";
import { EventPrepPage } from "../src/components/event/EventPrepPage";
import { useManagerStore } from "../src/stores/managerStore";
import { vi } from "vitest";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({
    user: { uid: "uid-agenda", email: "a@a.com", displayName: "Agenda" },
    loading: false,
    configured: true,
    error: null,
    clearError: vi.fn(),
    loginEmail: vi.fn(),
    registerEmail: vi.fn(),
    loginGoogle: vi.fn(),
    logout: vi.fn(),
  }),
}));

const START = "2026-03-02";

function seed() {
  localStorage.clear();
  useManagerStore.getState().clear();
  useManagerStore.getState().loadForUid("uid-agenda");
  useManagerStore.setState({ gameDate: START, gameTime: "08:00" });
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

describe("Inicio agenda / calendario / Dev", () => {
  it("muestra caja en el header y calendario con marcadores", () => {
    seed();
    useManagerStore.setState({
      gymState: { ...useManagerStore.getState().gymState, cash: 750 },
    });
    render(
      <MemoryRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("header-cash")).toHaveTextContent("$750");
    expect(screen.queryByTestId("home-cash")).not.toBeInTheDocument();
    expect(screen.getByTestId("week-calendar")).toBeInTheDocument();
    expect(screen.getByTestId("calendar-marker-2")).toHaveTextContent("−");
    expect(screen.getByTestId("dev-advance-day")).toBeInTheDocument();
  });

  it("Dev avanza un día y abre el lobby si hay pelea ese día", async () => {
    const user = userEvent.setup();
    const b = seed();
    const rival = useManagerStore.getState().rivals()[0]!;
    const tomorrow = addDays(START, 1);
    useManagerStore.getState().createEvent({
      date: tomorrow,
      time: "21:00",
      eventType: "friendly",
      boxerId: b.id,
      rivalId: rival.id,
    });
    render(
      <MemoryRouter initialEntries={["/"]}>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<HomePage />} />
            <Route
              path="/evento/:id/lobby"
              element={<div data-testid="event-lobby-page" />}
            />
            <Route path="/evento/:id/prep" element={<EventPrepPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    await user.click(screen.getByTestId("dev-advance-day"));
    expect(useManagerStore.getState().gameDate).toBe(tomorrow);
    expect(useManagerStore.getState().gameTime).toBe("21:00");
    expect(screen.getByTestId("event-lobby-page")).toBeInTheDocument();
  });

  it("tap en un día pasado sin sesión muestra falta de entrenamiento del boxeador", async () => {
    const user = userEvent.setup();
    const b = seed();
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("calendar-gaps-0")).toBeInTheDocument();
    const badge = screen.getByTestId(`calendar-gap-${addDays(START, -2)}-${b.id}`);
    expect(badge.getAttribute("aria-label") ?? "").toMatch(/falta entrenamiento/i);
    await user.click(screen.getByTestId("calendar-day-0"));
    expect(screen.getByTestId("calendar-item-training-gap")).toHaveTextContent(
      /falta entrenamiento/i,
    );
  });

  it("con 2 boxeadores sin sesión muestra 2 badges de falta", () => {
    seed();
    const b2 = useManagerStore.getState().addBoxer({
      name: "Ana Ruiz",
      nickname: "",
      weightClass: "Ligero",
      fuerza: 40,
      agilidad: 40,
      vitalidad: 40,
      style: "estilista",
      learnedGuards: ["alta"],
      skills: { jab: 10 },
      age: 23,
    });
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    const todayGaps = screen.getByTestId("calendar-gaps-2");
    expect(todayGaps.querySelectorAll("[data-boxer-id]")).toHaveLength(2);
    expect(
      screen.getByTestId(`calendar-gap-${START}-${b2.id}`),
    ).toBeInTheDocument();
  });

  it("muestra pelea en el día con combate y − si alguien puede entrenar", async () => {
    const b = seed();
    const rival = useManagerStore.getState().rivals()[0]!;
    const tomorrow = addDays(START, 1);
    useManagerStore.getState().createEvent({
      date: tomorrow,
      time: "21:00",
      eventType: "friendly",
      boxerId: b.id,
      rivalId: rival.id,
    });
    // Second free boxer keeps − available on fight day for the other fighter.
    useManagerStore.getState().addBoxer({
      name: "Libre",
      nickname: "",
      weightClass: "Ligero",
      fuerza: 40,
      agilidad: 40,
      vitalidad: 40,
      style: "estilista",
      learnedGuards: ["alta"],
      skills: { jab: 10 },
      age: 23,
    });
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("calendar-pelea-3")).toHaveTextContent(/pelea/i);
    expect(screen.getByTestId("calendar-marker-3")).toHaveTextContent("−");
    expect(screen.getByTestId("calendar-marker-2")).toHaveTextContent("−");
  });

  it("los mensajes del tutorial van antes de Noticias", () => {
    const b = seed();
    useManagerStore.setState((st) => ({
      tutorial: {
        ...st.tutorial,
        status: "active",
        phase: "manager_talk",
        boxerId: b.id,
        fightIds: ["ev-tut-1"],
      },
    }));
    render(
      <MemoryRouter>
        <Routes>
          <Route index element={<HomePage />} />
        </Routes>
      </MemoryRouter>,
    );
    const talk = screen.getByTestId("home-tutorial-manager-talk");
    const news = screen.getByTestId("home-news");
    expect(
      talk.compareDocumentPosition(news) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
