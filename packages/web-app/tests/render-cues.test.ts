import { describe, expect, it } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { eventCues, punchAnim } from "../src/render/animations";

function ev(
  type: GameEvent["type"],
  target: string,
  data: Record<string, unknown> = {},
): GameEvent {
  return { type, tick: 0, target, data, highlight: "none", category: "combat" };
}

describe("animaciones según quién ataca", () => {
  it("el golpe del rival anima al rival y sacude al jugador", () => {
    const cues = eventCues(ev("punch_landed", "fighter1", { attackerId: "fighter2", actionId: "hook" }));
    expect(cues.b.anim).toBe("hook");
    expect(cues.a).toMatchObject({ anim: "stagger", flash: true });
    expect(cues.impact).toBe("a");
  });

  it("el golpe del jugador anima al jugador", () => {
    const cues = eventCues(ev("punch_landed", "fighter2", { attackerId: "fighter1", actionId: "uppercut" }));
    expect(cues.a.anim).toBe("uppercut");
    expect(cues.b.anim).toBe("stagger");
    expect(cues.impact).toBe("b");
  });

  it("bloqueo y esquiva animan al defensor", () => {
    expect(eventCues(ev("punch_blocked", "fighter2", { attackerId: "fighter1", actionId: "jab" })).b.anim).toBe("block");
    const dodge = eventCues(ev("punch_missed", "fighter1", { attackerId: "fighter2", actionId: "cross", evaded: true }));
    expect(dodge.a.anim).toBe("dodge");
    expect(dodge.b.anim).toBe("cross");
    expect(dodge.impact).toBeNull();
  });

  it("la caída tumba al boxeador que cae, sea A o B", () => {
    const aDown = eventCues(ev("KNOCKDOWN", "fighter1", { attackerId: "fighter2", actionId: "gancho" }));
    expect(aDown.a.anim).toBe("kd");
    expect(aDown.b.anim).toBe("hook");
    expect(aDown.shake).toBe(1);
    const bDown = eventCues(ev("KNOCKDOWN", "fighter2", { attackerId: "fighter1", actionId: "directo" }));
    expect(bDown.b.anim).toBe("kd");
    expect(bDown.a.anim).toBe("cross");
  });

  it("la levantada y el KO afectan solo al caído", () => {
    expect(eventCues(ev("getup", "fighter1", { success: true })).a.anim).toBe("getup");
    expect(eventCues(ev("getup", "fighter1", { success: true })).b.anim).toBeUndefined();
    expect(eventCues(ev("getup", "fighter2", { success: false })).b.anim).toBe("kd");
    expect(eventCues(ev("KO", "fighter1")).a.anim).toBe("kd");
    expect(eventCues(ev("TKO", "fighter2")).b.anim).toBe("kd");
  });

  it("el corte sangra al herido y el round nuevo limpia", () => {
    const cut = eventCues(ev("CUT", "fighter2"));
    expect(cut.b.bleed).toBe(true);
    expect(cut.a.bleed).toBeUndefined();
    const start = eventCues(ev("round_start", "match", { round: 2 }));
    expect(start.reset).toBe(true);
    expect(start.a.anim).toBe("idle");
  });

  it("cada golpe usa su animación", () => {
    expect(punchAnim("jab")).toBe("jab");
    expect(punchAnim("jab_body")).toBe("jab");
    expect(punchAnim("cross")).toBe("cross");
    expect(punchAnim("directo")).toBe("cross");
    expect(punchAnim("gancho")).toBe("hook");
    expect(punchAnim("liver_shot")).toBe("hook");
    expect(punchAnim("uppercut")).toBe("uppercut");
    expect(punchAnim("desconocido")).toBe("jab");
  });
});
