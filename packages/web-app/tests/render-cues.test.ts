import { describe, expect, it } from "vitest";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { eventCues, punchAnim } from "../src/render/animations";
import type { PlaybackVisual } from "../src/utils/fightPlayback";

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
    expect(cues.counter).toBe(false);
  });

  it("el golpe del jugador anima al jugador", () => {
    const cues = eventCues(ev("punch_landed", "fighter2", { attackerId: "fighter1", actionId: "uppercut" }));
    expect(cues.a.anim).toBe("uppercut");
    expect(cues.b.anim).toBe("stagger");
    expect(cues.impact).toBe("b");
  });

  it("al cuerpo: golpeado al cuerpo", () => {
    const cues = eventCues(
      ev("punch_landed", "fighter2", { attackerId: "fighter1", actionId: "hook_body", punchTarget: "body" }),
    );
    expect(cues.b.anim).toBe("hit_body");
  });

  it("contragolpe: el golpeado se tambalea y la pantalla tiembla un poco", () => {
    const visuals: PlaybackVisual[] = [{ kind: "counter", side: "a" }];
    const cues = eventCues(
      ev("punch_landed", "fighter2", { attackerId: "fighter1", actionId: "cross", visuals }),
    );
    expect(cues.a.anim).toBe("cross");
    expect(cues.b).toMatchObject({ anim: "wobble", flash: true });
    expect(cues.counter).toBe(true);
    expect(cues.shake).toBeGreaterThan(0);
    expect(cues.shake).toBeLessThan(1);
    expect(eventCues(ev("COUNTER_HIT", "fighter1", { attackerId: "fighter2" })).a.anim).toBe("wobble");
  });

  it("bloqueo y esquiva animan al defensor", () => {
    expect(eventCues(ev("punch_blocked", "fighter2", { attackerId: "fighter1", actionId: "jab" })).b.anim).toBe("block");
    const dodge = eventCues(ev("punch_missed", "fighter1", { attackerId: "fighter2", actionId: "cross", evaded: true }));
    expect(dodge.a.anim).toBe("dodge_pull");
    expect(dodge.b.anim).toBe("cross");
    expect(dodge.impact).toBeNull();
    const slip = eventCues(
      ev("punch_missed", "fighter2", {
        attackerId: "fighter1",
        actionId: "jab",
        evaded: true,
        defenseId: "esquiva_slip_izq",
      }),
    );
    expect(slip.b.anim).toBe("dodge_slip_l");
  });

  it("la caída tumba al boxeador que cae, sea A o B, y después queda en la lona", () => {
    const aDown = eventCues(ev("KNOCKDOWN", "fighter1", { attackerId: "fighter2", actionId: "gancho" }));
    expect(aDown.a).toMatchObject({ anim: "kd", next: "down_loop" });
    expect(aDown.b.anim).toBe("hook");
    expect(aDown.shake).toBe(1);
    const bDown = eventCues(ev("KNOCKDOWN", "fighter2", { attackerId: "fighter1", actionId: "directo" }));
    expect(bDown.b.anim).toBe("kd");
    expect(bDown.a.anim).toBe("cross");
  });

  it("la levantada, el tambaleo posterior y el KO afectan solo al caído", () => {
    expect(eventCues(ev("getup", "fighter1", { success: true })).a.anim).toBe("getup");
    expect(eventCues(ev("getup", "fighter1", { success: true })).b.anim).toBeUndefined();
    const visuals: PlaybackVisual[] = [{ kind: "stagger", side: "a" }];
    expect(eventCues(ev("getup", "fighter1", { success: true, visuals })).a).toMatchObject({
      anim: "getup",
      next: "wobble",
    });
    expect(eventCues(ev("getup", "fighter2", { success: false })).b.anim).toBe("down_loop");
    expect(eventCues(ev("KO", "fighter1")).a.anim).toBe("ko");
    expect(eventCues(ev("TKO", "fighter2")).b.anim).toBe("ko");
  });

  it("fin de la pelea: victoria para el ganador, derrota para el otro; empate sin poses", () => {
    const end = eventCues(ev("match_end", "match", { winner: "fighter2", method: "decision" }));
    expect(end.b.anim).toBe("victory");
    expect(end.a.anim).toBe("defeat");
    const draw = eventCues(ev("match_end", "match", { winner: "draw" }));
    expect(draw.a.anim).toBeUndefined();
    expect(draw.b.anim).toBeUndefined();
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
    expect(punchAnim("jab_fuerte")).toBe("jab");
    expect(punchAnim("cross")).toBe("cross");
    expect(punchAnim("directo")).toBe("cross");
    expect(punchAnim("cross_fuerte")).toBe("cross");
    expect(punchAnim("gancho")).toBe("hook");
    expect(punchAnim("hook_fuerte")).toBe("hook");
    expect(punchAnim("liver_shot")).toBe("hook");
    expect(punchAnim("uppercut")).toBe("uppercut");
    expect(punchAnim("uppercut_fuerte")).toBe("uppercut");
    expect(punchAnim("clinch_maul")).toBe("uppercut");
    expect(punchAnim("desconocido")).toBe("jab");
  });
});

describe("señales visuales (defensa y juego de pies)", () => {
  it("animan al boxeador que el evento principal deja libre", () => {
    const visuals: PlaybackVisual[] = [
      { kind: "defensive", side: "b", actionId: "guardia" },
      { kind: "defensive", side: "a", actionId: "esquiva" },
    ];
    const cues = eventCues(ev("punch_missed", "fighter2", { attackerId: "fighter1", actionId: "jab", visuals }));
    expect(cues.a.anim).toBe("jab");
    expect(cues.b.anim).toBe("guard_up");
  });

  it("el clinch junta a los dos y el juego de pies camina", () => {
    const clinch = eventCues(
      ev("phase_event", "match", { visuals: [{ kind: "defensive", side: "a", actionId: "clinch" }] }),
    );
    expect(clinch.a.anim).toBe("clinch");
    expect(clinch.b.anim).toBe("clinch");
    const walk = eventCues(
      ev("phase_event", "match", {
        ringDistance: "close",
        visuals: [{ kind: "footwork", side: "b", actionId: "footwork_in", from: "mid", to: "close" }],
      }),
    );
    expect(walk.b.anim).toBe("walk");
    expect(walk.distance).toBe("close");
  });

  it("sin distancia en el evento, media distancia", () => {
    expect(eventCues(ev("CUT", "fighter1")).distance).toBe("mid");
  });
});
