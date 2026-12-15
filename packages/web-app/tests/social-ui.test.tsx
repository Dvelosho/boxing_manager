import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import { AppShell } from "../src/components/layout/AppShell";
import { SocialCategoryPage } from "../src/components/social/SocialCategoryPage";
import { SocialGymProfilePage } from "../src/components/social/SocialGymProfilePage";
import { SocialHubPage } from "../src/components/social/SocialHubPage";
import { useManagerStore } from "../src/stores/managerStore";

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({ user: { uid: "u-social", email: "t@t.com" }, logout: vi.fn() }),
}));

const store = () => useManagerStore.getState();

function seed() {
  localStorage.clear();
  store().clear();
  store().loadForUid("uid-social-ui");
  store().setGym({ name: "Gym Social", city: "Santiago", country: "Chile" });
  store().skipTutorial();
  useManagerStore.setState({ gameDate: "2026-06-01", gameTime: "08:00" });
}

function addBoxer() {
  const boxer = store().addBoxer({
    name: "Ana Ruiz",
    nickname: "",
    weightClass: PLAYABLE_WEIGHT_CLASS,
    fuerza: 50,
    agilidad: 50,
    vitalidad: 50,
    style: "estilista",
    learnedGuards: ["alta"],
    skills: { jab: 20 },
    age: 22,
  });
  // First roster boxer re-offers the tutorial; dismiss so Social stays open.
  if (
    store().tutorial.status === "offered" ||
    store().tutorial.status === "active"
  ) {
    store().skipTutorial();
  }
  return boxer;
}

function renderSocial(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/social" element={<SocialHubPage />} />
          <Route
            path="/social/categoria/:weightClass"
            element={<SocialCategoryPage />}
          />
          <Route
            path="/social/categoria/:weightClass/eventos"
            element={<SocialCategoryPage events />}
          />
          <Route path="/social/gym/:gymId" element={<SocialGymProfilePage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("Social hub", () => {
  beforeEach(seed);

  it("lista categorías y gyms NPC; bloquea sin boxeador de la categoría", () => {
    renderSocial("/social");
    expect(screen.getByTestId("social-hub")).toBeInTheDocument();
    expect(
      screen.getByTestId(`social-class-locked-${PLAYABLE_WEIGHT_CLASS}`),
    ).toBeInTheDocument();
    expect(screen.getByTestId("social-gym-list").querySelectorAll("[data-testid^=social-gym-]").length).toBeGreaterThan(
      0,
    );
  });

  it("con boxeador abre la categoría y los eventos", async () => {
    const user = userEvent.setup();
    addBoxer();
    renderSocial("/social");
    await user.click(screen.getByTestId(`social-class-${PLAYABLE_WEIGHT_CLASS}`));
    expect(screen.getByTestId("social-category")).toBeInTheDocument();
    await user.click(screen.getByTestId("social-go-events"));
    expect(screen.getByTestId("events-tab")).toBeInTheDocument();
  });

  it("permite un like por gym al día", async () => {
    const user = userEvent.setup();
    addBoxer();
    renderSocial("/social");
    const likeBtn = screen.getAllByTestId(/^social-like-/)[0]!;
    const id = likeBtn.getAttribute("data-testid")!.replace("social-like-", "");
    const before = store().social.npcLikesReceived[id] ?? 0;
    await user.click(likeBtn);
    expect(store().social.npcLikesReceived[id]).toBe(before + 1);
    expect(screen.getByTestId(`social-like-${id}`)).toBeDisabled();
  });

  it("rellena con NPC hasta el umbral en modo local", () => {
    renderSocial("/social");
    const cards = screen
      .getByTestId("social-gym-list")
      .querySelectorAll("article[data-kind]");
    expect(cards.length).toBe(12);
    expect(
      screen.getByTestId("social-gym-list").querySelectorAll('[data-kind="npc"]')
        .length,
    ).toBe(12);
  });
});
