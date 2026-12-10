import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import {
  APP_NAME,
  AppLogo,
  LOGO_COLORS,
  MBM_GLYPHS,
} from "../src/components/common/AppLogo";

const root = resolve(__dirname, "..");

describe("AppLogo (MBM)", () => {
  it.each(["stacked", "horizontal", "mark"] as const)(
    "variante %s es una imagen accesible con el nombre del juego",
    (variant) => {
      render(<AppLogo variant={variant} />);
      const logo = screen.getByRole("img", { name: APP_NAME });
      expect(logo).toHaveAttribute("data-variant", variant);
      expect(logo.querySelectorAll("path").length).toBeGreaterThanOrEqual(6);
    },
  );

  it("stacked y horizontal muestran el nombre completo bajo/junto a MBM", () => {
    const { container } = render(
      <>
        <AppLogo variant="stacked" testId="s" />
        <AppLogo variant="horizontal" testId="h" />
      </>,
    );
    expect(screen.getByTestId("s")).toHaveTextContent("MOCHERO BOXING MANAGER");
    expect(screen.getByTestId("h")).toHaveTextContent(/MOCHERO\s*BOXING MANAGER/);
    const ids = [...container.querySelectorAll("linearGradient")].map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("usa la paleta de la app", () => {
    const css = readFileSync(resolve(root, "src/styles/index.css"), "utf8");
    expect(css).toContain(`--color-brand: ${LOGO_COLORS.brand}`);
    expect(css).toContain(`--color-brand-dark: ${LOGO_COLORS.brandDark}`);
    expect(css).toContain(`--color-bg: ${LOGO_COLORS.bg}`);
    expect(css).toContain(`--color-text: ${LOGO_COLORS.text}`);
  });

  it("el favicon SVG usa los mismos glifos que el componente", () => {
    const svg = readFileSync(resolve(root, "public/icons/mbm-mark.svg"), "utf8");
    expect(svg).toContain(MBM_GLYPHS.m);
    expect(svg).toContain(MBM_GLYPHS.b);
    expect(svg).toContain(APP_NAME);
    const html = readFileSync(resolve(root, "index.html"), "utf8");
    expect(html).toContain("<title>Mochero Boxing Manager</title>");
    expect(html).toContain('href="/icons/mbm-mark.svg"');
  });
});
