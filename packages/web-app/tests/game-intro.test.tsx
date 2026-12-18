import { describe, expect, it, beforeEach, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { GameIntro } from "../src/components/common/GameIntro";
import { hasSeenIntro } from "../src/utils/introPrefs";

const authState = {
  user: { uid: "u1", email: "t@t.com", displayName: "Tester" } as {
    uid: string;
  } | null,
};

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({
    user: authState.user,
    loading: false,
    configured: true,
  }),
}));

vi.mock("../src/stores/managerStore", () => ({
  useManagerStore: (selector: (s: { gym: null }) => unknown) =>
    selector({ gym: null }),
}));

function renderIntro(path = "/gimnasio/nuevo") {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <GameIntro />
    </MemoryRouter>,
  );
}

describe("GameIntro", () => {
  beforeEach(() => {
    window.localStorage.clear();
    authState.user = { uid: "u1", email: "t@t.com", displayName: "Tester" };
    Object.defineProperty(HTMLMediaElement.prototype, "play", {
      configurable: true,
      writable: true,
      value: () => Promise.resolve(),
    });
  });

  it("muestra el video tras crear la cuenta, antes del gimnasio", async () => {
    const user = userEvent.setup();
    renderIntro();
    expect(screen.getByTestId("game-intro")).toBeInTheDocument();
    expect(screen.getByTestId("game-intro-video")).toHaveAttribute(
      "src",
      "/video/Introduccion.mp4",
    );
    expect(screen.getByTestId("game-intro-video")).toHaveAttribute(
      "poster",
      "/video/Introduccion.jpg",
    );
    await user.click(screen.getByTestId("game-intro-skip"));
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
    expect(hasSeenIntro("u1")).toBe(true);
  });

  it("no aparece en el login", () => {
    authState.user = null;
    renderIntro("/login");
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
  });

  it("no aparece si ya se vio", () => {
    window.localStorage.setItem("bm.introSeen.u1", "1");
    renderIntro();
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
  });
});
