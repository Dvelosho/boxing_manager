import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ErrorBoundary } from "../src/components/common/ErrorBoundary";
import { RouteFallback } from "../src/components/common/RouteFallback";

function Boom(): never {
  throw new Error("render boom");
}

describe("ErrorBoundary", () => {
  it("muestra mensaje en español y permite reintentar", async () => {
    const user = userEvent.setup();
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    const { rerender } = render(
      <ErrorBoundary scope="route">
        <Boom />
      </ErrorBoundary>,
    );

    expect(screen.getByTestId("error-boundary")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /No se pudo mostrar esta sección/i }),
    ).toBeInTheDocument();
    expect(screen.getByTestId("error-boundary-retry")).toBeInTheDocument();
    expect(screen.getByTestId("error-boundary-reload")).toBeInTheDocument();

    rerender(
      <ErrorBoundary scope="route">
        <p data-testid="recovered">ok</p>
      </ErrorBoundary>,
    );
    await user.click(screen.getByTestId("error-boundary-retry"));
    expect(screen.getByTestId("recovered")).toHaveTextContent("ok");

    spy.mockRestore();
  });

  it("RouteFallback es visible con marca y texto", () => {
    render(<RouteFallback label="Cargando prueba…" />);
    const el = screen.getByTestId("route-fallback");
    expect(el).toHaveTextContent(/Mochero Boxing Manager/i);
    expect(el).toHaveTextContent(/Cargando prueba/i);
    expect(el).toHaveTextContent(/preparando la pantalla/i);
  });
});
