import { useEffect, useRef } from "react";
import { Application, Container, Graphics, Sprite, Text, type Texture } from "pixi.js";
import type { CombatDistance, GameEvent } from "@boxing-manager/sim-core/types";
import {
  advanceAnim,
  applyCue,
  createAnimState,
  eventCues,
  tickAnim,
  type AnimState,
} from "./animations";
import { ANIM_STATES, DOWN_ANIMS, type FighterAnim } from "./animStates";
import { loadCombatArt, type CombatArt } from "./artLoader";
import { drawProceduralFighter, proceduralHead, proceduralPose } from "./proceduralFighter";
import { cornerColor, DEFAULT_SKIN, layerTint, towardsWhite } from "./fighterTints";
import {
  approach,
  FIGHTER_X,
  FIGURE_HEIGHT,
  fighterTargetX,
  GROUND_Y,
  PROCEDURAL_REF_HEIGHT,
} from "./ringLayout";
import { CORNER_PALETTE, FIGHTER_CORNER } from "../config/corners";
import type { Side } from "../utils/corners";

type FighterVisual = {
  name: string;
  anim: AnimState;
  flash: number;
  bleed: boolean;
  /** Feet x as a fraction of the width. */
  x: number;
};

type Particle = { x: number; y: number; vx: number; vy: number; life: number; size: number };

type Props = {
  event: GameEvent | null;
  /** Position of `event` in the log; a jump (seek) resets the poses. */
  eventKey?: number;
  fighterAName?: string;
  fighterBName?: string;
  /** Playback rate (×1 / ×2 / ×4, slow motion included): animations keep pace. */
  speed?: number;
  /** Screen shake allowed (off with prefers-reduced-motion or vibration off). */
  shake?: boolean;
  /** prefers-reduced-motion: no particles, no crowd bounce, poses snap. */
  reducedMotion?: boolean;
  className?: string;
};

const SIDES: readonly Side[] = ["a", "b"];
const FACING: Record<Side, 1 | -1> = { a: 1, b: -1 };
/** Real ms for a boxer to cover most of a distance change at ×1. */
const MOVE_MS = 160;

/**
 * PixiJS ring renderer (ÉPICA 8 B.8). Draws the art from
 * /sprites/fighters/fighters.json when present (layered, tinted, mirrored for
 * the red corner) and the procedural figures for whatever is missing.
 */
export function PixiRenderer({
  event,
  eventKey,
  fighterAName = "Tú",
  fighterBName = "Rival",
  speed = 1,
  shake = true,
  reducedMotion = false,
  className = "",
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<CombatArt | null>(null);
  const optsRef = useRef({ speed, shake, reducedMotion });
  optsRef.current = { speed, shake, reducedMotion };
  const stateRef = useRef<{
    a: FighterVisual;
    b: FighterVisual;
    distance: CombatDistance;
    shake: number;
    crowd: number;
    impacts: { side: Side; counter: boolean }[];
    particles: Particle[];
    lastKey: number | null;
  }>({
    a: { name: fighterAName, anim: createAnimState("idle"), flash: 0, bleed: false, x: FIGHTER_X.mid.a },
    b: { name: fighterBName, anim: createAnimState("idle"), flash: 0, bleed: false, x: FIGHTER_X.mid.b },
    distance: "mid",
    shake: 0,
    crowd: 0,
    impacts: [],
    particles: [],
    lastKey: null,
  });

  const framesOf = (anim: FighterAnim) =>
    artRef.current?.fighter?.frameCount(anim) ?? ANIM_STATES[anim].frames;

  useEffect(() => {
    stateRef.current.a.name = fighterAName;
    stateRef.current.b.name = fighterBName;
  }, [fighterAName, fighterBName]);

  useEffect(() => {
    if (!event) return;
    const s = stateRef.current;
    const jumped =
      eventKey !== undefined && s.lastKey !== null && Math.abs(eventKey - s.lastKey) > 1;
    s.lastKey = eventKey ?? null;
    if (jumped) {
      for (const side of SIDES) {
        s[side].anim = createAnimState("idle", framesOf("idle"));
        s[side].bleed = false;
      }
    }
    const cues = eventCues(event);
    if (cues.reset) {
      s.a.bleed = false;
      s.b.bleed = false;
    }
    for (const side of SIDES) {
      const cue = cues[side];
      const fighter = s[side];
      fighter.anim = applyCue(
        fighter.anim,
        cue.anim,
        framesOf,
        cue.next ?? null,
        cue.queue ?? [],
      );
      // Combo announce must not flash; only explicit hit flashes.
      if (cue.flash) fighter.flash = 1;
      if (cue.bleed) fighter.bleed = true;
    }
    s.distance = cues.distance;
    if (cues.impact) s.impacts.push({ side: cues.impact, counter: cues.counter });
    s.shake = Math.max(s.shake, cues.shake);
    if (cues.shake >= 1) s.crowd = 1;
    // framesOf reads a ref; only a new event should re-run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, eventKey]);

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
    const canvas = app.view as unknown as HTMLCanvasElement;
    if (!host.contains(canvas)) host.appendChild(canvas);
    app.ticker.maxFPS = 60;

    /** Guard against 0×0 canvas after intro→fight mount (desktop black screen). */
    const forceResize = () => {
      if (destroyed) return;
      const w = Math.max(1, Math.floor(host.clientWidth));
      const h = Math.max(1, Math.floor(host.clientHeight));
      if (w > 1 && h > 1) {
        app.renderer.resize(w, h);
      }
    };
    forceResize();
    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => forceResize()) : null;
    ro?.observe(host);
    const resizeRaf = requestAnimationFrame(() => {
      forceResize();
      requestAnimationFrame(forceResize);
    });

    const root = new Container();
    app.stage.addChild(root);

    const ringBack = new Container();
    const fondo = new Sprite();
    const publico = new Sprite();
    const lona = new Sprite();
    const ringShapes = new Graphics();
    ringBack.addChild(fondo, publico, lona, ringShapes);
    const shadows = new Graphics();
    const fighterNodes: Record<Side, { root: Container; procedural: Graphics; layers: Sprite[] }> = {
      a: { root: new Container(), procedural: new Graphics(), layers: [] },
      b: { root: new Container(), procedural: new Graphics(), layers: [] },
    };
    for (const side of SIDES) fighterNodes[side].root.addChild(fighterNodes[side].procedural);
    const cuerdas = new Sprite();
    const fx = new Graphics();
    const labels = new Container();
    root.addChild(ringBack, shadows, fighterNodes.a.root, fighterNodes.b.root, cuerdas, fx, labels);
    for (const sprite of [fondo, publico, lona, cuerdas]) sprite.visible = false;

    const nameA = new Text(stateRef.current.a.name, {
      fontFamily: "Oswald, sans-serif",
      fontSize: 14,
      fill: CORNER_PALETTE[FIGHTER_CORNER.a].pixi,
    });
    const nameB = new Text(stateRef.current.b.name, {
      fontFamily: "Oswald, sans-serif",
      fontSize: 14,
      fill: CORNER_PALETTE[FIGHTER_CORNER.b].pixi,
    });
    labels.addChild(nameA, nameB);

    let laidOut = { w: 0, h: 0 };
    const layoutRing = (w: number, h: number) => {
      const ring = artRef.current?.ring ?? {};
      const place = (sprite: Sprite, texture: Texture | undefined, fit: "cover" | "band") => {
        sprite.visible = Boolean(texture);
        if (!texture) return;
        sprite.texture = texture;
        if (fit === "cover") {
          sprite.position.set(0, 0);
          sprite.width = w;
          sprite.height = h;
        } else {
          // Crowd strip: full width, bottom edge on the canvas line.
          const scale = w / texture.width;
          sprite.scale.set(scale);
          sprite.position.set(0, h * 0.6 - texture.height * scale);
        }
      };
      place(fondo, ring.fondo, "cover");
      place(publico, ring.publico, "band");
      place(lona, ring.lona, "cover");
      place(cuerdas, ring.cuerdas, "cover");

      ringShapes.clear();
      if (!ring.lona) {
        ringShapes.beginFill(0x8b6914);
        ringShapes.drawRect(0, h * 0.55, w, h * 0.45);
        ringShapes.endFill();
        ringShapes.beginFill(0x333344);
        ringShapes.drawRect(w * 0.06, h * 0.3, 10, h * 0.4);
        ringShapes.drawRect(w * 0.92, h * 0.3, 10, h * 0.4);
        ringShapes.endFill();
      }
      if (!ring.cuerdas) {
        ringShapes.lineStyle(4, 0xd32f2f);
        for (let i = 0; i < 3; i++) {
          const y = h * 0.35 + i * 18;
          ringShapes.moveTo(w * 0.08, y);
          ringShapes.lineTo(w * 0.92, y);
        }
        ringShapes.lineStyle(0);
      }
      laidOut = { w, h };
    };

    /** Hide old square/head procedural figures until layered art is ready. */
    let artReady = false;
    for (const side of SIDES) {
      fighterNodes[side].procedural.visible = false;
      fighterNodes[side].root.visible = false;
    }

    const attachArt = (art: CombatArt) => {
      artRef.current = art;
      artReady = true;
      laidOut = { w: 0, h: 0 };
      const fighter = art.fighter;
      for (const side of SIDES) {
        const node = fighterNodes[side];
        node.root.visible = true;
        for (const sprite of node.layers) sprite.destroy();
        node.layers = (fighter?.layers ?? []).map(() => {
          const sprite = new Sprite();
          sprite.anchor.set(fighter!.manifest.pivot[0], fighter!.manifest.pivot[1]);
          sprite.visible = false;
          node.root.addChild(sprite);
          return sprite;
        });
      }
    };
    void loadCombatArt().then((art) => {
      if (!destroyed) attachArt(art);
    });

    /** World position of a boxer's head (sparks, blood). */
    const headAt = (side: Side, w: number, h: number) => {
      const v = stateRef.current[side];
      const fx0 = v.x * w;
      const fy0 = h * GROUND_Y;
      const facing = FACING[side];
      const fighter = artRef.current?.fighter;
      if (fighter) {
        const m = fighter.manifest;
        const scale = (h * FIGURE_HEIGHT) / m.figureHeight;
        if (DOWN_ANIMS.has(v.anim.anim)) {
          return { x: fx0 + facing * m.figureHeight * 0.35 * scale, y: fy0 - 16 * scale };
        }
        return {
          x: fx0 + facing * (m.head[0] - m.pivot[0] * m.frameSize[0]) * scale,
          y: fy0 + (m.head[1] - m.pivot[1] * m.frameSize[1]) * scale,
        };
      }
      const scale = h / PROCEDURAL_REF_HEIGHT;
      const head = proceduralHead(proceduralPose(v.anim));
      return { x: fx0 + facing * head.x * scale, y: fy0 + head.y * scale };
    };

    const drawFighter = (side: Side, w: number, h: number) => {
      const v = stateRef.current[side];
      const node = fighterNodes[side];
      const facing = FACING[side];
      node.root.position.set(v.x * w, h * GROUND_Y);
      if (!artReady) {
        node.procedural.visible = false;
        for (const sprite of node.layers) sprite.visible = false;
        return;
      }
      const fighter = artRef.current?.fighter;
      if (fighter) {
        const scale = (h * FIGURE_HEIGHT) / fighter.manifest.figureHeight;
        node.root.scale.set(scale * facing, scale);
        node.procedural.visible = false;
        const resolved = fighter.resolve(v.anim.anim);
        fighter.layers.forEach((layer, i) => {
          const sprite = node.layers[i];
          if (!sprite) return;
          const frames = layer.frames[resolved.anim];
          if (!frames || frames.length === 0) {
            sprite.visible = false;
            return;
          }
          const index = resolved.lastFrameOnly
            ? frames.length - 1
            : Math.min(
                frames.length - 1,
                Math.floor((v.anim.frame * frames.length) / Math.max(1, v.anim.frames)),
              );
          sprite.texture = frames[index]!;
          sprite.tint = towardsWhite(layerTint(layer.tint, side), v.flash * 0.8);
          sprite.visible = true;
        });
        return;
      }
      // Offline / missing-atlas fallback only — never shown during the art load flash.
      const scale = h / PROCEDURAL_REF_HEIGHT;
      node.root.scale.set(scale * facing, scale);
      node.procedural.visible = true;
      node.procedural.clear();
      drawProceduralFighter(
        node.procedural,
        v.anim,
        { body: cornerColor(side), skin: DEFAULT_SKIN },
        v.flash,
      );
    };

    app.ticker.add(() => {
      if (destroyed) return;
      const realMs = app.ticker.deltaMS;
      const { speed: rate, shake: shakeOn, reducedMotion: reduced } = optsRef.current;
      const dt = realMs * rate;
      const s = stateRef.current;
      const w = app.screen.width;
      const h = app.screen.height;
      if (w !== laidOut.w || h !== laidOut.h) layoutRing(w, h);

      const clinch = s.a.anim.anim === "clinch" || s.b.anim.anim === "clinch";
      for (const side of SIDES) {
        const v = s[side];
        v.anim = tickAnim(v.anim, dt);
        const advanced = advanceAnim(v.anim, framesOf);
        if (advanced) v.anim = advanced;
        v.flash = Math.max(0, v.flash - realMs / 250);
        v.x = approach(
          v.x,
          fighterTargetX(side, s.distance, clinch),
          reduced ? 1 : Math.min(1, dt / MOVE_MS),
        );
      }
      s.shake = Math.max(0, s.shake - realMs / 400);
      s.crowd = Math.max(0, s.crowd - realMs / 900);

      const shakeX = shakeOn && s.shake > 0 ? (Math.random() - 0.5) * 12 * s.shake : 0;
      const shakeY = shakeOn && s.shake > 0 ? (Math.random() - 0.5) * 8 * s.shake : 0;
      root.position.set(shakeX, shakeY);
      if (publico.visible && publico.texture) {
        const bounce = reduced ? 0 : Math.abs(Math.sin(s.crowd * Math.PI * 4)) * 4 * s.crowd;
        const scale = w / publico.texture.width;
        publico.y = h * 0.6 - publico.texture.height * scale - bounce;
      }

      shadows.clear();
      for (const side of SIDES) {
        shadows.beginFill(0x000000, 0.28);
        shadows.drawEllipse(s[side].x * w, h * GROUND_Y, h * 0.09, h * 0.022);
        shadows.endFill();
      }
      drawFighter("a", w, h);
      drawFighter("b", w, h);

      for (const impact of s.impacts) {
        if (reduced) continue;
        const head = headAt(impact.side, w, h);
        const count = impact.counter ? 6 : 3;
        for (let i = 0; i < count; i++) {
          const angle = -Math.PI / 2 + (i - (count - 1) / 2) * 0.5;
          const speedPx = (impact.counter ? 0.28 : 0.2) * (h / PROCEDURAL_REF_HEIGHT);
          s.particles.push({
            x: head.x,
            y: head.y + 10,
            vx: Math.cos(angle) * speedPx,
            vy: Math.sin(angle) * speedPx,
            life: 1,
            size: impact.counter ? 5 : 4,
          });
        }
      }
      s.impacts = [];
      s.particles = s.particles
        .map((p) => ({
          ...p,
          x: p.x + p.vx * realMs,
          y: p.y + p.vy * realMs,
          life: p.life - realMs / 400,
        }))
        .filter((p) => p.life > 0);

      fx.clear();
      for (const side of SIDES) {
        const v = s[side];
        if (!v.bleed || DOWN_ANIMS.has(v.anim.anim)) continue;
        const head = headAt(side, w, h);
        const unit = h / PROCEDURAL_REF_HEIGHT;
        fx.beginFill(0xb00020);
        fx.drawCircle(head.x + FACING[side] * 6 * unit, head.y - 2 * unit, 4 * unit);
        fx.drawRect(head.x + FACING[side] * 4 * unit, head.y - 2 * unit, 3 * unit, 12 * unit);
        fx.endFill();
      }
      for (const p of s.particles) {
        fx.beginFill(0xffeb3b, p.life);
        fx.drawCircle(p.x, p.y, p.size * p.life);
        fx.endFill();
      }

      nameA.text = s.a.name;
      nameB.text = s.b.name;
      nameA.position.set(s.a.x * w - nameA.width / 2, h * GROUND_Y + 8);
      nameB.position.set(s.b.x * w - nameB.width / 2, h * GROUND_Y + 8);
    });

    return () => {
      destroyed = true;
      cancelAnimationFrame(resizeRaf);
      ro?.disconnect();
      app.destroy(true, { children: true });
      if (host.contains(canvas)) {
        host.removeChild(canvas);
      }
    };
    // The Pixi app lives for the whole fight; props reach it through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={hostRef}
      className={`relative aspect-video w-full overflow-hidden rounded-sm bg-ring-ropes ${className}`}
      data-testid="pixi-renderer"
      aria-label="Ring de combate"
    />
  );
}
