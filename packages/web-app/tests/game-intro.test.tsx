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

const storeState = {
  boxers: [] as { id: string; isRival?: boolean; isOnboardingDemo?: boolean }[],
  onboarding: { demoFightDone: false, logoDone: false },
};

vi.mock("../src/auth/AuthContext", () => ({
  useAuth: () => ({
    user: authState.user,
    loading: false,
    configured: true,
  }),
}));

vi.mock("../src/stores/managerStore", () => ({
  useManagerStore: (
    selector: (s: {
      boxers: { id: string; isRival?: boolean; isOnboardingDemo?: boolean }[];
      onboarding: { demoFightDone: boolean; logoDone: boolean };
    }) => unknown,
  ) => selector(storeState),
}));

function renderIntro(path = "/boxeadores") {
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
    storeState.boxers = [{ id: "b1" }];
    storeState.onboarding = { demoFightDone: true, logoDone: true };
    Object.defineProperty(HTMLMediaElement.prototype, "play", {
      configurable: true,
      writable: true,
      value: () => Promise.resolve(),
    });
  });

  it("muestra el video cuando ya existe el primer boxeador", async () => {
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

  it("no aparece antes de la pelea de preparación", () => {
    storeState.boxers = [];
    storeState.onboarding = { demoFightDone: false, logoDone: false };
    renderIntro("/gimnasio/nuevo");
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
  });

  it("aparece después de la pelea de preparación y antes del primer boxeador", () => {
    storeState.boxers = [];
    storeState.onboarding = { demoFightDone: true, logoDone: false };
    renderIntro("/");
    expect(screen.getByTestId("game-intro")).toBeInTheDocument();
  });

  it("espera a que el jugador salga del resultado de la pelea previa", () => {
    storeState.boxers = [];
    storeState.onboarding = { demoFightDone: true, logoDone: false };
    renderIntro("/onboarding/pelea/resultado");
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
  });

  it("no aparece en el login", () => {
    authState.user = null;
    renderIntro("/login");
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
  });

  it("no aparece si esta cuenta ya la vio", () => {
    window.localStorage.setItem("bm.introSeen.u1", "1");
    renderIntro();
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
  });

  it("una cuenta nueva ve la intro aunque otra cuenta del mismo navegador ya la vio", () => {
    window.localStorage.setItem("bm.introSeen", "1");
    window.localStorage.setItem("bm.introSeen.otra", "1");
    renderIntro();
    expect(screen.getByTestId("game-intro")).toBeInTheDocument();
  });
});
