import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { MailDetailPage } from "../src/components/mail/MailDetailPage";
import { SocialCategoryEventsPage } from "../src/components/social/SocialCategoryEventsPage";
import { EventHubPage } from "../src/components/event/EventHubPage";
import { mailPath } from "../src/data/mailLabels";
import { useManagerStore } from "../src/stores/managerStore";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({
    user: { uid: "uid-tutorial-events", email: "t@t.com" },
    logout: vi.fn(),
  }),
}));

const store = () => useManagerStore.getState();

function seed() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-tutorial-events");
  store().setGym({
    name: "Gym Tutorial",
    city: "Santiago",
    country: "Chile",
    countryId: "CL",
    cityId: "santiago",
  });
  useManagerStore.setState({ gameDate: "2026-04-01" });
  return store().addBoxer({
    name: "Nico Rojas",
    nickname: "El Novato",
    weightClass: "welter",
    fuerza: 50,
    agilidad: 55,
    vitalidad: 48,
    style: "estilista",
    learnedGuards: ["alta", "philly_shell", "peek_a_boo", "cruzada"],
    learnedStances: ["orthodox", "southpaw"],
    skills: { jab: 35, cross: 32 },
    age: 20,
    heightCm: 175,
    tutorialChosenMoves: ["jab", "cross"],
  });
}

describe("tutorial: correo lleva a Eventos e inscripción", () => {
  beforeEach(() => seed());

  it("el primer correo enlaza a Eventos y no agenda la pelea", () => {
    const mail = store().mailbox.items.find((m) => m.kind === "tutorial")!;
    render(
      <MemoryRouter initialEntries={[mailPath(mail.id)]}>
        <Routes>
          <Route path="/correo/:id" element={<MailDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );
    const link = screen.getByTestId("tutorial-accept");
    expect(link).toHaveAttribute("href", "/social/categoria/welter/eventos");
    expect(link).toHaveTextContent("Ir a eventos");
    expect(store().tutorial.status).toBe("offered");
    expect(store().events).toHaveLength(0);
  });

  it("inscribirse en el torneo tutorial abre la ficha con Preparar pelea", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/social/categoria/welter/eventos"]}>
        <Routes>
          <Route
            path="/social/categoria/:weightClass/eventos"
            element={<SocialCategoryEventsPage />}
          />
          <Route path="/evento/:id" element={<EventHubPage />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("Tutorial de novatos")).toBeInTheDocument();
    expect(screen.queryByText("Ranking de peso")).not.toBeInTheDocument();
    expect(screen.queryByText("Eliminación directa")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Inscribir" }));

    expect(await screen.findByTestId("event-hub-page")).toBeInTheDocument();
    expect(screen.getByTestId("event-hub-prep")).toHaveTextContent(
      "Preparar pelea",
    );
    expect(store().tutorial.status).toBe("active");
    expect(store().events[0]?.tournamentId).toBe("tutorial-novatos");
  });
});
