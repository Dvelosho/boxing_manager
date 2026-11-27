import { useEffect, useRef } from "react";
import { Application, Graphics, Container, Text } from "pixi.js";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import {
  createAnimState,
  eventCues,
  PUNCH_ANIMS,
  tickAnim,
  type AnimState,
} from "./animations";
import { CORNER_PALETTE, FIGHTER_CORNER } from "../config/corners";
import { ANIM_FRAME_COUNTS } from "./sprites";

type FighterVisual = {
  name: string;
  side: "left" | "right";
  hpRatio: number;
  anim: AnimState;
  flash: number;
  bleed: boolean;
};

type Props = {
  event: GameEvent | null;
  fighterAName?: string;
  fighterBName?: string;
  className?: string;
};

/** Procedural pose offsets (px) while sprite sheets are placeholders. */
function poseFor(anim: AnimState): { lean: number; gloveX: number; gloveY: number } {
  const t = 1 - anim.frame / Math.max(1, ANIM_FRAME_COUNTS[anim.anim] - 1);
  if (PUNCH_ANIMS.has(anim.anim)) {
    const reach = { jab: 34, cross: 40, hook: 28, uppercut: 22 }[
      anim.anim as "jab" | "cross" | "hook" | "uppercut"
    ];
    const height = { jab: 72, cross: 70, hook: 76, uppercut: 60 + 24 * (1 - t) }[
      anim.anim as "jab" | "cross" | "hook" | "uppercut"
    ];
    return { lean: 8 * t, gloveX: 18 + reach * t, gloveY: height };
  }
  if (anim.anim === "stagger") return { lean: -8 * t, gloveX: 14, gloveY: 64 };
  if (anim.anim === "dodge") return { lean: -12 * t, gloveX: 12, gloveY: 78 };
  if (anim.anim === "block") return { lean: 0, gloveX: 12, gloveY: 82 };
  return { lean: 0, gloveX: 16, gloveY: 66 };
}

function batteryLow(): boolean {
  // Battery API optional; default false.
  return false;
}

/**
 * PixiJS ring renderer (ÉPICA 8 B.8).
 * Uses procedural graphics as sprite placeholders until /public/sprites assets land.
 */
export function PixiRenderer({
  event,
  fighterAName = "Tú",
  fighterBName = "Rival",
  className = "",
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const appRef = useRef<Application | null>(null);
  const stateRef = useRef<{
    a: FighterVisual;
    b: FighterVisual;
    shake: number;
    particles: { x: number; y: number; vx: number; vy: number; life: number }[];
  }>({
    a: {
      name: fighterAName,
      side: "left",
      hpRatio: 1,
      anim: createAnimState("idle"),
      flash: 0,
      bleed: false,
    },
    b: {
      name: fighterBName,
      side: "right",
      hpRatio: 1,
      anim: createAnimState("idle"),
      flash: 0,
      bleed: false,
    },
    shake: 0,
    particles: [],
  });

  useEffect(() => {
    stateRef.current.a.name = fighterAName;
    stateRef.current.b.name = fighterBName;
  }, [fighterAName, fighterBName]);

  useEffect(() => {
    if (!event) return;
    const s = stateRef.current;
    const cues = eventCues(event);
    if (cues.reset) {
      s.a.bleed = false;
      s.b.bleed = false;
    }
    for (const side of ["a", "b"] as const) {
      const cue = cues[side];
      const fighter = s[side];
      // A boxer on the canvas only leaves the knockdown pose by getting up
      // or at the next bell.
      const staysDown =
        fighter.anim.anim === "kd" && cue.anim !== "getup" && cue.anim !== "idle";
      if (cue.anim && !staysDown) {
        fighter.anim = createAnimState(cue.anim, cue.anim === "idle");
      }
      if (cue.flash) fighter.flash = 1;
      if (cue.bleed) fighter.bleed = true;
    }
    if (cues.impact) {
      const x = cues.impact === "a" ? 0.36 : 0.64;
      s.particles.push(
        { x, y: 0.45, vx: -0.002, vy: -0.004, life: 1 },
        { x, y: 0.45, vx: 0.002, vy: -0.003, life: 1 },
        { x, y: 0.45, vx: 0, vy: -0.005, life: 1 },
      );
    }
    s.shake = Math.max(s.shake, cues.shake);
  }, [event]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let destroyed = false;
    const app = new Application({
      background: "#1a1208",
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      resizeTo: host,
    });
    appRef.current = app;
    const canvas = app.view as unknown as HTMLCanvasElement;
    host.appendChild(canvas);

    const root = new Container();
    app.stage.addChild(root);

    const ring = new Graphics();
    const fighters = new Graphics();
    const fx = new Graphics();
    const labels = new Container();
    root.addChild(ring, fighters, fx, labels);

    const nameA = new Text(fighterAName, {
      fontFamily: "Oswald, sans-serif",
      fontSize: 14,
      fill: CORNER_PALETTE[FIGHTER_CORNER.a].pixi,
    });
    const nameB = new Text(fighterBName, {
      fontFamily: "Oswald, sans-serif",
      fontSize: 14,
      fill: CORNER_PALETTE[FIGHTER_CORNER.b].pixi,
    });
    labels.addChild(nameA, nameB);

    const targetFps = batteryLow() ? 30 : 60;
    app.ticker.maxFPS = targetFps;

    const drawFighter = (
      g: Graphics,
      baseX: number,
      y: number,
      color: number,
      flash: number,
      anim: AnimState,
      facing: 1 | -1,
    ) => {
      const down = anim.anim === "kd";
      const pose = poseFor(anim);
      const x = baseX + pose.lean * facing;
      const h = down ? 28 : 70;
      const w = down ? 70 : 36;
      g.beginFill(color, 1 - flash * 0.4);
      if (flash > 0.2) g.beginFill(0xffffff, flash);
      g.drawRoundedRect(x - w / 2, y - h, w, h, 6);
      g.endFill();
      // head
      if (!down) {
        g.beginFill(0xf0d0a0);
        g.drawCircle(x, y - h - 12, 14);
        g.endFill();
        g.beginFill(color);
        g.drawCircle(x + pose.gloveX * facing, y - pose.gloveY, 7);
        g.endFill();
      }
    };

    app.ticker.add((delta) => {
      if (destroyed) return;
      const dt = (1000 / 60) * delta;
      const s = stateRef.current;
      const w = app.screen.width;
      const h = app.screen.height;

      s.a.anim = tickAnim(s.a.anim, dt);
      s.b.anim = tickAnim(s.b.anim, dt);
      s.a.flash = Math.max(0, s.a.flash - dt / 250);
      s.b.flash = Math.max(0, s.b.flash - dt / 250);
      s.shake = Math.max(0, s.shake - dt / 400);
      s.particles = s.particles
        .map((p) => ({
          ...p,
          x: p.x + p.vx * delta,
          y: p.y + p.vy * delta,
          life: p.life - dt / 400,
        }))
        .filter((p) => p.life > 0);

      const shakeX = s.shake > 0 ? (Math.random() - 0.5) * 12 * s.shake : 0;
      const shakeY = s.shake > 0 ? (Math.random() - 0.5) * 8 * s.shake : 0;
      root.position.set(shakeX, shakeY);

      ring.clear();
      // canvas floor
      ring.beginFill(0x8b6914);
      ring.drawRect(0, h * 0.55, w, h * 0.45);
      ring.endFill();
      // ropes
      ring.lineStyle(4, 0xd32f2f);
      for (let i = 0; i < 3; i++) {
        const y = h * 0.35 + i * 18;
        ring.moveTo(w * 0.08, y);
        ring.lineTo(w * 0.92, y);
      }
      // posts
      ring.lineStyle(0);
      ring.beginFill(0x333344);
      ring.drawRect(w * 0.06, h * 0.3, 10, h * 0.4);
      ring.drawRect(w * 0.92, h * 0.3, 10, h * 0.4);
      ring.endFill();

      fighters.clear();
      const groundY = h * 0.72;
      drawFighter(fighters, w * 0.32, groundY, 0x1565c0, s.a.flash, s.a.anim, 1);
      drawFighter(fighters, w * 0.68, groundY, 0xd32f2f, s.b.flash, s.b.anim, -1);

      for (const [fighter, x] of [
        [s.a, w * 0.32],
        [s.b, w * 0.68],
      ] as const) {
        if (!fighter.bleed || fighter.anim.anim === "kd") continue;
        fighters.beginFill(0xb00020);
        fighters.drawCircle(x + 6, groundY - 84, 4);
        fighters.drawRect(x + 4, groundY - 84, 3, 12);
        fighters.endFill();
      }

      fx.clear();
      for (const p of s.particles) {
        fx.beginFill(0xffeb3b, p.life);
        fx.drawCircle(p.x * w, p.y * h, 4 * p.life);
        fx.endFill();
      }

      nameA.text = s.a.name;
      nameB.text = s.b.name;
      nameA.position.set(w * 0.32 - nameA.width / 2, groundY + 8);
      nameB.position.set(w * 0.68 - nameB.width / 2, groundY + 8);

      // return to idle when one-shot ends
      if (!s.a.anim.loop && s.a.anim.frame >= 2 && s.a.anim.anim !== "kd") {
        s.a.anim = createAnimState("idle");
      }
      if (!s.b.anim.loop && s.b.anim.frame >= 2 && s.b.anim.anim !== "kd") {
        s.b.anim = createAnimState("idle");
      }
    });

    return () => {
      destroyed = true;
      app.destroy(true, { children: true });
      appRef.current = null;
      if (host.contains(canvas)) {
        host.removeChild(canvas);
      }
    };
  }, [fighterAName, fighterBName]);

  return (
    <div
      ref={hostRef}
      className={`relative aspect-video w-full overflow-hidden rounded-sm bg-ring-ropes ${className}`}
      data-testid="pixi-renderer"
      aria-label="Ring de combate"
    />
  );
}
