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
  it("muestra más variantes y paletas", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    expect(screen.getByTestId("gym-logo-composer")).toBeInTheDocument();
    expect(screen.getByTestId("gym-logo-palettes")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Diamante/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Laurel/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Casco/i })).toBeInTheDocument();

    await user.click(screen.getByTestId("gym-logo-palette-rojo-ring"));
    const layer1 = screen.getByTestId("gym-logo-layer-1");
    const color = layer1.querySelector(
      '[data-testid="gym-logo-color-1"]',
    ) as HTMLInputElement;
    expect(color.value.toLowerCase()).toBe("#8b1a1a");
  });

  it("permite escala y rotación en capas 2 y 3", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Harness onChange={spy} />);

    await user.click(screen.getByRole("button", { name: /^Estrella$/i }));
    const scale2 = screen.getByTestId("gym-logo-scale-2") as HTMLInputElement;
    fireEvent.change(scale2, { target: { value: "1.25" } });
    const rot2 = screen.getByTestId("gym-logo-rotation-2") as HTMLInputElement;
    fireEvent.change(rot2, { target: { value: "45" } });

    expect(spy).toHaveBeenCalled();
    const last = spy.mock.calls.at(-1)![0] as GymLogoSpec;
    expect(last.layers[1]!.scale).toBe(1.25);
    expect(last.layers[1]!.rotation).toBe(45);

    await user.click(screen.getByRole("button", { name: /^Casco$/i }));
    const scale3 = screen.getByTestId("gym-logo-scale-3") as HTMLInputElement;
    fireEvent.change(scale3, { target: { value: "0.75" } });
    const rot3 = screen.getByTestId("gym-logo-rotation-3") as HTMLInputElement;
    fireEvent.change(rot3, { target: { value: "-30" } });
    const after3 = spy.mock.calls.at(-1)![0] as GymLogoSpec;
    expect(after3.layers[2]!.sourceId).toBe("headgear");
    expect(after3.layers[2]!.scale).toBe(0.75);
    expect(after3.layers[2]!.rotation).toBe(-30);
  });

  it("arrastra la capa activa y persiste offset (pointer / táctil)", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    render(<Harness onChange={spy} />);

    await user.click(screen.getByRole("button", { name: /^Estrella$/i }));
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

  it("un save antiguo sin offset se ve centrado (compat)", () => {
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
    expect(screen.getByTestId("gym-logo-offset-3")).toHaveTextContent(
      /Posición:\s*0%,\s*0%/,
    );
  });
});
