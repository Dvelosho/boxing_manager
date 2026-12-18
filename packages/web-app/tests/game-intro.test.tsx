import { describe, expect, it, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GameIntro } from "../src/components/common/GameIntro";
import { hasSeenIntro } from "../src/utils/introPrefs";

describe("GameIntro", () => {
  beforeEach(() => {
    window.localStorage.removeItem("bm.introSeen");
    Object.defineProperty(HTMLMediaElement.prototype, "play", {
      configurable: true,
      writable: true,
      value: () => Promise.resolve(),
    });
  });

  it("muestra el video la primera vez y Saltar lo cierra", async () => {
    const user = userEvent.setup();
    render(<GameIntro />);
    expect(screen.getByTestId("game-intro")).toBeInTheDocument();
    expect(screen.getByTestId("game-intro-video")).toHaveAttribute(
      "src",
      "/video/Introduccion.mp4",
    );
    await user.click(screen.getByTestId("game-intro-skip"));
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
    expect(hasSeenIntro()).toBe(true);
  });

  it("no aparece si ya se vio", () => {
    window.localStorage.setItem("bm.introSeen", "1");
    render(<GameIntro />);
    expect(screen.queryByTestId("game-intro")).not.toBeInTheDocument();
  });
});
