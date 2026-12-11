import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FightIntro } from "../src/components/match/FightIntro";
import { BoxerFacePortrait } from "../src/components/boxers/BoxerFacePortrait";
import { faceKey, normalizeFaceSpec } from "../src/data/boxerFaces";

afterEach(() => {
  vi.useRealTimers();
});

describe("FightIntro: cara del boxeador del jugador", () => {
  it("muestra la cara creada mientras el narrador presenta al jugador", () => {
    vi.useFakeTimers();
    const face = normalizeFaceSpec({ skin: "s3", hair: "h2" });
    render(
      <FightIntro
        player={{
          name: "Leo",
          corner: "azul",
          portrait: <BoxerFacePortrait face={face} testId="intro-face" />,
        }}
        rival={{ name: "Rival", corner: "roja" }}
        onDone={() => {}}
      />,
    );
    expect(screen.queryByTestId("fight-intro-portrait")).toBeNull();

    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(screen.getByTestId("fight-intro-line")).toHaveTextContent("Leo");
    expect(screen.getByTestId("intro-face")).toHaveAttribute(
      "data-face-id",
      faceKey(face),
    );

    act(() => {
      vi.advanceTimersByTime(2300);
    });
    expect(screen.getByTestId("fight-intro-line")).toHaveTextContent("Rival");
    expect(screen.queryByTestId("intro-face")).toBeNull();
  });
});
