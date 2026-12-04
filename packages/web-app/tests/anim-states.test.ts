import { describe, expect, it } from "vitest";
import {
  ANIM_STATES,
  FIGHTER_ANIMS,
  FRAME_MS,
  resolveAnim,
  type FighterAnim,
} from "../src/render/animStates";
import {
  advanceAnim,
  animDurationMs,
  applyCue,
  createAnimState,
  eventCues,
  followUp,
  tickAnim,
} from "../src/render/animations";

describe("contrato de estados de animación", () => {
  it("los 13 estados obligatorios usan los nombres del informe", () => {
    const required = FIGHTER_ANIMS.filter((a) => ANIM_STATES[a].required);
    expect(required).toEqual([
      "idle",
      "jab",
      "cross",
      "hook",
      "uppercut",
      "dodge",
      "block",
      "stagger",
      "wobble",
      "kd",
      "getup",
      "ko",
      "victory",
    ]);
    expect(ANIM_STATES.stagger.label).toBe("Golpeado");
    expect(ANIM_STATES.wobble.label).toBe("Tambaleo");
    expect(ANIM_STATES.kd.label).toBe("Caído");
  });

  it("toda cadena de respaldo termina en un estado existente sin ciclos infinitos", () => {
    const onlyIdle = (a: FighterAnim) => a === "idle";
    for (const anim of FIGHTER_ANIMS) {
      const r = resolveAnim(anim, () => true);
      expect(r).toEqual({ anim, lastFrameOnly: false });
      // With only idle available, nothing hangs; null means "use idle".
      const fallback = resolveAnim(anim, onlyIdle);
      expect(fallback === null || fallback.anim === "idle").toBe(true);
    }
  });

  it("los respaldos del informe: tambaleo → golpeado, en la lona → último cuadro de caído", () => {
    const has = (list: FighterAnim[]) => (a: FighterAnim) => list.includes(a);
    expect(resolveAnim("wobble", has(["idle", "stagger"]))).toEqual({ anim: "stagger", lastFrameOnly: false });
    expect(resolveAnim("down_loop", has(["idle", "kd"]))).toEqual({ anim: "kd", lastFrameOnly: true });
    expect(resolveAnim("ko", has(["idle", "kd"]))).toEqual({ anim: "kd", lastFrameOnly: false });
    expect(resolveAnim("guard_up", has(["idle", "block"]))?.anim).toBe("block");
    expect(resolveAnim("kd", has(["idle"]))).toBeNull();
  });
});

describe("avance de fotogramas", () => {
  it("un golpe muestra todos sus fotogramas y solo termina después del último (antes volvía a idle en el 2)", () => {
    let s = createAnimState("uppercut", 5);
    const seen = new Set<number>();
    let guard = 0;
    while (!s.done && guard++ < 200) {
      seen.add(s.frame);
      s = tickAnim(s, 1000 / 60);
    }
    expect([...seen].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(s.frame).toBe(4);
    expect(s.elapsedMs).toBeGreaterThanOrEqual(animDurationMs("uppercut", 5));
    expect(followUp(s)).toBe("idle");
  });

  it("una pose fija (1 fotograma) se mantiene el mínimo legible en vez de un solo cuadro", () => {
    const s = tickAnim(createAnimState("jab", 1), FRAME_MS * 1.5);
    expect(s.done).toBe(false);
    expect(tickAnim(s, ANIM_STATES.jab.minMs).done).toBe(true);
  });

  it("a ×4 (el llamador escala el tiempo) el golpe entra en un evento de 225 ms", () => {
    const real = 225;
    const s = tickAnim(createAnimState("uppercut"), real * 4);
    expect(s.done).toBe(true);
  });

  it("los bucles no terminan y las caídas se quedan en el último cuadro", () => {
    const idle = tickAnim(createAnimState("idle", 4), 5000);
    expect(idle.done).toBe(false);
    expect(followUp(idle)).toBeNull();
    const kd = tickAnim(createAnimState("kd", 4), 5000);
    expect(kd.frame).toBe(3);
    expect(followUp(kd)).toBeNull();
    const kdThenLoop = tickAnim(createAnimState("kd", 4, "down_loop"), 5000);
    expect(followUp(kdThenLoop)).toBe("down_loop");
  });

  it("la levantada encadena el tambaleo antes de volver a idle", () => {
    const s = tickAnim(createAnimState("getup", 5, "wobble"), 5000);
    expect(followUp(s)).toBe("wobble");
  });
});

describe("aplicar un cue al estado actual", () => {
  const frames = (a: FighterAnim) => ANIM_STATES[a].frames;

  it("un boxeador caído no hace golpes ni esquivas, sí se levanta o queda KO", () => {
    const down = createAnimState("kd");
    expect(applyCue(down, "jab", frames).anim).toBe("kd");
    expect(applyCue(down, "dodge", frames).anim).toBe("kd");
    expect(applyCue(down, "getup", frames).anim).toBe("getup");
    expect(applyCue(down, "defeat", frames).anim).toBe("kd");
  });

  it("el KO de un boxeador que ya estaba en la lona salta al cuadro final (no vuelve a caer)", () => {
    const ko = applyCue(createAnimState("down_loop"), "ko", frames);
    expect(ko.anim).toBe("ko");
    expect(ko.frame).toBe(ANIM_STATES.ko.frames - 1);
    const standingKo = applyCue(createAnimState("idle"), "ko", frames);
    expect(standingKo.frame).toBe(0);
  });

  it("usa la cantidad de fotogramas del arte cargado", () => {
    const s = applyCue(createAnimState("idle"), "hook", () => 1);
    expect(s.frames).toBe(1);
  });
});

describe("combo: secuencia de golpes sin flash", () => {
  const frames = (a: FighterAnim) => ANIM_STATES[a].frames;

  it("eventCues arma la cola de golpes del combo sin flash", () => {
    const cues = eventCues({
      type: "combo",
      target: "fighter1",
      highlight: "major",
      data: {
        attackerId: "fighter1",
        punches: ["jab", "cross", "hook"],
        name: "Uno-dos-gancho",
      },
    });
    expect(cues.a).toMatchObject({
      anim: "jab",
      queue: ["cross", "hook"],
      flash: false,
    });
    expect(cues.b.anim).toBeUndefined();
    expect(cues.a.flash).toBe(false);
  });

  it("advanceAnim reproduce jab → cross → hook y luego idle", () => {
    let s = applyCue(createAnimState("idle"), "jab", frames, null, ["cross", "hook"]);
    expect(s.anim).toBe("jab");
    s = tickAnim(s, animDurationMs("jab", s.frames));
    expect(followUp(s)).toBe("cross");
    s = advanceAnim(s, frames)!;
    expect(s.anim).toBe("cross");
    expect(s.queue).toEqual(["hook"]);
    s = tickAnim(s, animDurationMs("cross", s.frames));
    s = advanceAnim(s, frames)!;
    expect(s.anim).toBe("hook");
    expect(s.queue).toEqual([]);
    s = tickAnim(s, animDurationMs("hook", s.frames));
    s = advanceAnim(s, frames)!;
    expect(s.anim).toBe("idle");
  });
});
