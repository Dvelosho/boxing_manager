import { useEffect, useRef } from "react";
import { Application, Graphics, Container, Text } from "pixi.js";
import type { GameEvent } from "@boxing-manager/sim-core/types";
import { createAnimState, tickAnim, type AnimState } from "./animations";
import { CORNER_PALETTE, FIGHTER_CORNER } from "../config/corners";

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
    if (event.type === "punch_landed") {
      const target = event.target;
      if (target === "fighter2" || target.includes("b") || target.includes("2")) {
        s.b.flash = 1;
        s.b.anim = createAnimState("stagger", false);
        s.a.anim = createAnimState("jab", false);
      } else {
        s.a.flash = 1;
        s.a.anim = createAnimState("stagger", false);
        s.b.anim = createAnimState("jab", false);
      }
      s.particles.push(
        { x: 0.5, y: 0.45, vx: -0.002, vy: -0.004, life: 1 },
        { x: 0.5, y: 0.45, vx: 0.002, vy: -0.003, life: 1 },
        { x: 0.5, y: 0.45, vx: 0, vy: -0.005, life: 1 },
      );
    }
    if (event.type === "KNOCKDOWN" || event.highlight === "knockdown") {
      s.shake = 1;
      s.b.anim = createAnimState("kd", false);
    }
    if (event.highlight === "epic" || event.highlight === "critical") {
      s.shake = Math.max(s.shake, 0.7);
    }
    if (event.type === "CUT" || event.data?.visual === "cut") {
      s.a.bleed = true;
    }
    if (event.type === "getup") {
      s.b.anim = createAnimState("getup", false);
    }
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
      x: number,
      y: number,
      color: number,
      flash: number,
      down: boolean,
    ) => {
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
      const aDown = s.a.anim.anim === "kd";
      const bDown = s.b.anim.anim === "kd";
      drawFighter(fighters, w * 0.32, groundY, 0x1565c0, s.a.flash, aDown);
      drawFighter(fighters, w * 0.68, groundY, 0xd32f2f, s.b.flash, bDown);

      if (s.a.bleed || s.b.bleed) {
        fighters.beginFill(0x8b0000, 0.25);
        fighters.drawRect(0, 0, w, h);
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
