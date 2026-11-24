import { describe, expect, it, vi, beforeEach } from "vitest";
import { haptic, setReduceVibration } from "../src/utils/haptic";

describe("haptic", () => {
  beforeEach(() => {
    setReduceVibration(false);
    window.localStorage.removeItem("bm.reduceVibration");
  });

  it("llama navigator.vibrate en patrones conocidos", () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: vibrate,
    });
    haptic("tap");
    haptic("impact");
    haptic("knockdown");
    haptic("ko");
    expect(vibrate).toHaveBeenCalled();
  });

  it("respeta reduce vibration", () => {
    const vibrate = vi.fn();
    Object.defineProperty(navigator, "vibrate", {
      configurable: true,
      value: vibrate,
    });
    setReduceVibration(true);
    haptic("tap");
    expect(vibrate).not.toHaveBeenCalled();
  });
});
