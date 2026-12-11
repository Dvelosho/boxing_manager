import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { BoxerFacePortrait } from "../src/components/boxers/BoxerFacePortrait";
import {
  FACE_TEMPLATES,
  faceForId,
  faceFromLegacyId,
  faceFromTemplate,
  faceKey,
} from "../src/data/boxerFaces";

describe("BoxerFacePortrait", () => {
  it("renderiza todas las plantillas", () => {
    for (const t of FACE_TEMPLATES) {
      const { unmount } = render(
        <BoxerFacePortrait face={faceFromTemplate(t.id)} testId="p" />,
      );
      const el = screen.getByTestId("p");
      expect(el).toHaveAttribute("role", "img");
      expect(el.querySelector("svg")).not.toBeNull();
      expect(el.getAttribute("data-face-id")).toBe(faceKey(faceFromTemplate(t.id)));
      unmount();
    }
  });

  it("sigue aceptando faceId legacy, boxerId y caras guardadas sin campos nuevos", () => {
    render(<BoxerFacePortrait faceId="cara-03" testId="legacy" />);
    expect(screen.getByTestId("legacy").getAttribute("data-face-id")).toBe(
      faceKey(faceFromLegacyId("cara-03")),
    );
    render(<BoxerFacePortrait boxerId="rival-9" size="sm" testId="derived" />);
    expect(screen.getByTestId("derived").getAttribute("data-face-id")).toBe(
      faceKey(faceForId("rival-9")),
    );
    render(
      <BoxerFacePortrait
        face={{ skin: "piel-clara", hair: "afro" }}
        size="lg"
        testId="partial"
      />,
    );
    expect(screen.getByTestId("partial").getAttribute("data-face-id")).toContain(
      "afro",
    );
  });

  it("usa ids de clipPath únicos por instancia", () => {
    const face = faceFromTemplate("t-novato");
    const { container } = render(
      <>
        <BoxerFacePortrait face={face} testId="a" />
        <BoxerFacePortrait face={face} testId="b" />
      </>,
    );
    const ids = [...container.querySelectorAll("clipPath")].map((c) => c.id);
    expect(ids).toHaveLength(2);
    expect(new Set(ids).size).toBe(2);
  });
});
