import { beforeAll, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { GymLogoComposer } from "../src/components/gym/GymLogoComposer";
import {
  emptyGymLogo,
  type GymLogoSpec,
} from "../src/data/gymLogo";

beforeAll(() => {
  if (typeof globalThis.PointerEvent !== "undefined") return;
  class TestPointerEvent extends MouseEvent {
    pointerId: number;
    constructor(
      type: string,
      props: MouseEventInit & { pointerId?: number } = {},
    ) {
      super(type, props);
      this.pointerId = props.pointerId ?? 0;
    }
  }
  globalThis.PointerEvent =
    TestPointerEvent as unknown as typeof PointerEvent;
});

function Harness({
  initial = emptyGymLogo(),
  onChange,
}: {
  initial?: GymLogoSpec;
  onChange?: (next: GymLogoSpec) => void;
}) {
  const [value, setValue] = useState(initial);
  return (
    <GymLogoComposer
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe("GymLogoComposer", () => {
  it("acordeón: al abrir una sección se cierran las demás", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByTestId("gym-logo-composer")).toBeInTheDocument();
    expect(screen.getByTestId("gym-logo-palettes")).toBeInTheDocument();
    expect(screen.queryByTestId("gym-logo-panel-figuras")).toBeNull();

    await user.click(screen.getByTestId("gym-logo-section-figuras-toggle"));
    expect(screen.getByTestId("gym-logo-panel-figuras")).toBeInTheDocument();
    expect(screen.queryByTestId("gym-logo-panel-paleta")).toBeNull();
    expect(
      screen.getByTestId("gym-logo-section-figuras-toggle"),
    ).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByTestId("gym-logo-section-paleta-toggle"),
    ).toHaveAttribute("aria-expanded", "false");

    await user.click(screen.getByTestId("gym-logo-section-emblemas-toggle"));
    expect(screen.queryByTestId("gym-logo-panel-figuras")).toBeNull();
    expect(screen.getByTestId("gym-logo-panel-emblemas")).toBeInTheDocument();

    await user.click(screen.getByTestId("gym-logo-section-emblemas-toggle"));
    expect(screen.queryByTestId("gym-logo-panel-emblemas")).toBeNull();
    // El escudo grande sigue visible con todo plegado.
    expect(screen.getByTestId("gym-logo-preview")).toBeInTheDocument();
  });

  it("paleta aplica colores a las tres capas", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Harness onChange={spy} />);

    await user.click(screen.getByTestId("gym-logo-palette-rojo-ring"));
    expect(screen.getByTestId("gym-logo-palette-rojo-ring")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByTestId("gym-logo-section-capas-toggle"));
    await user.click(screen.getByTestId("gym-logo-layer-tab-1"));
    const color = screen.getByTestId("gym-logo-color-1") as HTMLInputElement;
    expect(color.value.toLowerCase()).toBe("#8b1a1a");
  });

  it("carrusel compacto de figuras y emblemas (anterior / siguiente)", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Harness onChange={spy} />);

    await user.click(screen.getByTestId("gym-logo-section-figuras-toggle"));
    expect(screen.getByTestId("gym-logo-carousel-1-name")).toHaveTextContent(
      "Escudo",
    );
    await user.click(
      screen.getByRole("button", { name: /Figura base \(capa 1\): siguiente/i }),
    );
    expect(screen.getByTestId("gym-logo-carousel-1-name")).toHaveTextContent(
      "Círculo",
    );
    expect((spy.mock.calls.at(-1)![0] as GymLogoSpec).layers[0]!.sourceId).toBe(
      "circle",
    );
    await user.click(screen.getByTestId("gym-logo-carousel-1-prev"));
    await user.click(screen.getByTestId("gym-logo-carousel-1-prev"));
    expect(screen.getByTestId("gym-logo-carousel-1-name")).toHaveTextContent(
      "Vacío",
    );
    // Vuelve al final de la lista (circular).
    await user.click(screen.getByTestId("gym-logo-carousel-1-prev"));
    expect(screen.getByTestId("gym-logo-carousel-1-name")).toHaveTextContent(
      "Escudo redondo",
    );

    await user.click(screen.getByTestId("gym-logo-section-emblemas-toggle"));
    await user.click(screen.getByTestId("gym-logo-carousel-2-next"));
    expect(screen.getByTestId("gym-logo-carousel-2-name")).toHaveTextContent(
      "Estrella",
    );
    await user.click(screen.getByTestId("gym-logo-carousel-3-next"));
    expect(screen.getByTestId("gym-logo-carousel-3-name")).toHaveTextContent(
      "Guantes",
    );
    const last = spy.mock.calls.at(-1)![0] as GymLogoSpec;
    expect(last.layers[1]!.sourceId).toBe("star");
    expect(last.layers[2]!.sourceId).toBe("gloves");
    // No hay rejilla grande de botones por figura.
    expect(screen.queryByRole("button", { name: /^Laurel$/i })).toBeNull();
  });

  it("permite escala y rotación en capas 2 y 3", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Harness onChange={spy} />);

    await user.click(screen.getByTestId("gym-logo-section-capas-toggle"));
    await user.click(screen.getByTestId("gym-logo-layer-tab-2"));
    fireEvent.change(screen.getByTestId("gym-logo-scale-2"), {
      target: { value: "1.25" },
    });
    fireEvent.change(screen.getByTestId("gym-logo-rotation-2"), {
      target: { value: "45" },
    });
    const last = spy.mock.calls.at(-1)![0] as GymLogoSpec;
    expect(last.layers[1]!.scale).toBe(1.25);
    expect(last.layers[1]!.rotation).toBe(45);

    await user.click(screen.getByTestId("gym-logo-layer-tab-3"));
    fireEvent.change(screen.getByTestId("gym-logo-scale-3"), {
      target: { value: "0.75" },
    });
    fireEvent.change(screen.getByTestId("gym-logo-rotation-3"), {
      target: { value: "-30" },
    });
    const after3 = spy.mock.calls.at(-1)![0] as GymLogoSpec;
    expect(after3.layers[2]!.scale).toBe(0.75);
    expect(after3.layers[2]!.rotation).toBe(-30);
    // Elegir capa 3 en "Capas" la deja lista para arrastrar.
    expect(screen.getByTestId("gym-logo-move-layer-3")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await user.click(screen.getByTestId("gym-logo-layer-tab-1"));
    expect(screen.queryByTestId("gym-logo-rotation-1")).toBeNull();
  });

  it("arrastra la capa activa y persiste offset (pointer / táctil)", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Harness onChange={spy} />);

    await user.click(screen.getByTestId("gym-logo-section-emblemas-toggle"));
    await user.click(screen.getByTestId("gym-logo-carousel-2-next"));
    await user.click(screen.getByTestId("gym-logo-move-layer-2"));

    const preview = screen.getByTestId("gym-logo-preview");
    Object.defineProperty(preview, "getBoundingClientRect", {
      value: () => ({
        width: 100,
        height: 100,
        top: 0,
        left: 0,
        right: 100,
        bottom: 100,
        x: 0,
        y: 0,
        toJSON: () => ({}),
      }),
    });

    const handle = screen.getByTestId("gym-logo-drag-layer-2");
    handle.setPointerCapture = vi.fn();
    handle.releasePointerCapture = vi.fn();

    const down = new PointerEvent("pointerdown", {
      pointerId: 1,
      clientX: 50,
      clientY: 50,
      bubbles: true,
      cancelable: true,
    });
    const move = new PointerEvent("pointermove", {
      pointerId: 1,
      clientX: 70,
      clientY: 60,
      bubbles: true,
      cancelable: true,
    });
    const up = new PointerEvent("pointerup", {
      pointerId: 1,
      clientX: 70,
      clientY: 60,
      bubbles: true,
      cancelable: true,
    });
    await act(async () => {
      handle.dispatchEvent(down);
      handle.dispatchEvent(move);
      handle.dispatchEvent(up);
    });

    const last = spy.mock.calls.at(-1)![0] as GymLogoSpec;
    expect(last.layers[1]!.offsetX).toBe(20);
    expect(last.layers[1]!.offsetY).toBe(10);
    expect(screen.getByTestId("gym-logo-offset-2")).toHaveTextContent(
      /Posición:\s*20%,\s*10%/,
    );
  });

  it("un save antiguo sin offset se ve centrado (compat)", async () => {
    const user = userEvent.setup();
    const legacy: GymLogoSpec = {
      layers: [
        { sourceId: "shield", imageUrl: null, scale: 1, color: "#c4a35a" },
        { sourceId: "star", imageUrl: null, scale: 1, color: "#eee" },
        { sourceId: "gloves", imageUrl: null, scale: 1, color: "#fff" },
      ],
    };
    render(<Harness initial={legacy} />);
    expect(screen.getByTestId("gym-logo-offset-2")).toHaveTextContent(
      /Posición:\s*0%,\s*0%/,
    );
    await user.click(screen.getByTestId("gym-logo-move-layer-3"));
    expect(screen.getByTestId("gym-logo-offset-3")).toHaveTextContent(
      /Posición:\s*0%,\s*0%/,
    );
  });
});
