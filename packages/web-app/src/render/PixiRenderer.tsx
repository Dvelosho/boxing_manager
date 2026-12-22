import { useEffect, useRef } from "react";
import { Application, Container, Graphics, Sprite, Text, type Texture } from "pixi.js";
import type { CombatDistance, GameEvent } from "@boxing-manager/sim-core/types";
import {
  advanceAnim,
  applyCue,
  createAnimState,
  eventCues,
  PUNCH_ANIMS,
  tickAnim,
  type AnimState,
} from "./animations";
import { ANIM_STATES, DOWN_ANIMS, type FighterAnim } from "./animStates";
import { loadCombatArt, type CombatArt } from "./artLoader";
import { FIGHTER_ART_BASE, FIGHTER_PIXEL_DEMO_BASE } from "./sprites";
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
import {
  actionLines,
  hitStopMsFor,
  impactIntensity,
  KO_WHITEOUT_MS,
  SHAKE_DECAY_MS,
  shakeFromImpact,
  smearForPunch,
  spawnImpactParticles,
  type ComicActionBurst,
  type ComicFxParticle,
  type ComicSmear,
} from "./comicFx";
import { CORNER_PALETTE, FIGHTER_CORNER } from "../config/corners";
import { DEFAULT_FIGHTER_IDS, opponentOf, sideOfFighter, type Side } from "../utils/corners";
import { playSfx } from "../utils/sfx";

type FighterVisual = {
  name: string;
  anim: AnimState;
  flash: number;
  bleed: boolean;
  /** Feet x as a fraction of the width. */
  x: number;
  /** Extra off-screen slide on KO (fraction of width, away from centre). */
  exitX: number;
};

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
  /** When false, combat SFX stay silent (paused / fight intro). */
  audible?: boolean;
  /** Demo pixel boxer instead of the comic rig. */
  pixelDemo?: boolean;
  className?: string;
};

const SIDES: readonly Side[] = ["a", "b"];
const FACING: Record<Side, 1 | -1> = { a: 1, b: -1 };
/** Real ms for a boxer to cover most of a distance change at ×1. */
const MOVE_MS = 160;

/**
 * PixiJS ring renderer (ÉPICA 8 B.8). Final layered art from
 * /sprites/fighters/fighters.json when `placeholder` is false; otherwise the
 * flat comic procedural rig (and procedural for any missing state).
 */
export function PixiRenderer({
  event,
  eventKey,
  fighterAName = "Tú",
  fighterBName = "Rival",
  speed = 1,
  shake = true,
  reducedMotion = false,
  audible = true,
  pixelDemo = false,
  className = "",
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const artRef = useRef<CombatArt | null>(null);
  const optsRef = useRef({ speed, shake, reducedMotion, audible });
  optsRef.current = { speed, shake, reducedMotion, audible };
  const stateRef = useRef<{
    a: FighterVisual;
    b: FighterVisual;
    distance: CombatDistance;
    shake: number;
    crowd: number;
    /** Pending impacts to spawn FX on the next ticker frame. */
    impacts: { side: Side; counter: boolean; intensity: number }[];
    particles: ComicFxParticle[];
    smears: ComicSmear[];
    actionBursts: ComicActionBurst[];
    /** Real ms of frozen fighter animation left (hit-stop). */
    hitStopMs: number;
    /** KO white flash 0–1. */
    koWhiteout: number;
    /** Side sliding off-canvas after KO, if any. */
    koExitSide: Side | null;
    lastKey: number | null;
  }>({
    a: {
      name: fighterAName,
      anim: createAnimState("idle"),
      flash: 0,
      bleed: false,
      x: FIGHTER_X.mid.a,
      exitX: 0,
    },
    b: {
      name: fighterBName,
      anim: createAnimState("idle"),
      flash: 0,
      bleed: false,
      x: FIGHTER_X.mid.b,
      exitX: 0,
    },
    distance: "mid",
    shake: 0,
    crowd: 0,
    impacts: [],
    particles: [],
    smears: [],
    actionBursts: [],
    hitStopMs: 0,
    koWhiteout: 0,
    koExitSide: null,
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
        s[side].exitX = 0;
      }
      s.koWhiteout = 0;
      s.koExitSide = null;
      s.hitStopMs = 0;
      s.particles = [];
      s.smears = [];
      s.actionBursts = [];
    }
    const cues = eventCues(event);
    if (cues.reset) {
      s.a.bleed = false;
      s.b.bleed = false;
      s.a.exitX = 0;
      s.b.exitX = 0;
      s.koExitSide = null;
      s.koWhiteout = 0;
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

    const intensity = impactIntensity({
      damage: event.data?.damage,
      counter: cues.counter,
      cueShake: cues.shake,
      highlight: event.highlight,
    });
    if (cues.impact) {
      s.impacts.push({ side: cues.impact, counter: cues.counter, intensity });
      const reduced = optsRef.current.reducedMotion;
      s.hitStopMs = Math.max(s.hitStopMs, hitStopMsFor(intensity, reduced));
      s.shake = Math.max(s.shake, shakeFromImpact(intensity, cues.shake));
      const attacker = opponentOf(cues.impact);
      const punch = cues[attacker].anim;
      if (punch && PUNCH_ANIMS.has(punch) && !reduced) {
        const smear = smearForPunch(punch, intensity);
        if (smear) {
          s.smears.push({
            side: attacker,
            facing: FACING[attacker],
            length: smear.length,
            gloveY: smear.gloveY,
            life: smear.life,
          });
        }
      }
      const heavy =
        cues.counter ||
        intensity >= 1 ||
        punch === "cross" ||
        punch === "hook" ||
        punch === "uppercut";
      if (optsRef.current.audible && !jumped) playSfx(heavy ? "punchf" : "punch");
    } else {
      s.shake = Math.max(s.shake, cues.shake);
      if (optsRef.current.audible && !jumped) {
        if (event.type === "punch_blocked") playSfx("block", 1);
        else if (event.data?.evaded === true) playSfx("evasion", 1);
      }
    }
    if (event.type === "round_start" && optsRef.current.audible && !jumped) {
      playSfx("bell", 0.75);
    }
    if (cues.shake >= 1) s.crowd = 1;

    if (event.type === "KO" || event.type === "TKO") {
      const downed = sideOfFighter(event.target, DEFAULT_FIGHTER_IDS);
      if (downed) {
        s.koExitSide = downed;
        if (!optsRef.current.reducedMotion) s.koWhiteout = 1;
        s.shake = Math.max(s.shake, 1);
        s.crowd = 1;
      }
    }
    // framesOf reads a ref; re-run on a new event or when playback becomes audible
    // so the opening bell is not lost under the fight intro.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event, eventKey, audible]);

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
    const whiteout = new Graphics();
    whiteout.alpha = 0;
    const labels = new Container();
    root.addChild(ringBack, shadows, fighterNodes.a.root, fighterNodes.b.root, cuerdas, fx, labels);
    // Whiteout sits above the shaken root so the KO flash covers the whole view.
    app.stage.addChild(whiteout);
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
      // Placeholder atlases stay available for future final art, but the comic
      // stick-fight rig is the live look while `placeholder: true`.
      const useSprites = Boolean(art.fighter && art.fighter.manifest.placeholder !== true);
      artRef.current = {
        fighter: useSprites ? art.fighter : null,
        ring: art.ring,
      };
      artReady = true;
      laidOut = { w: 0, h: 0 };
      const fighter = artRef.current.fighter;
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
        // Show procedural immediately when we skip placeholder sprites.
        if (!fighter) node.procedural.visible = true;
      }
    };
    void loadCombatArt(pixelDemo ? FIGHTER_PIXEL_DEMO_BASE : FIGHTER_ART_BASE).then((art) => {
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
      const exit = v.exitX * w * facing;
      node.root.position.set(v.x * w + exit, h * GROUND_Y);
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
      const s = stateRef.current;
      const w = app.screen.width;
      const h = app.screen.height;
      if (w !== laidOut.w || h !== laidOut.h) layoutRing(w, h);

      // Hit-stop freezes fighter animation clocks only; FX / shake keep ticking.
      const frozen = s.hitStopMs > 0 && !reduced;
      if (frozen) s.hitStopMs = Math.max(0, s.hitStopMs - realMs);
      const dt = frozen ? 0 : realMs * rate;

      const clinch = s.a.anim.anim === "clinch" || s.b.anim.anim === "clinch";
      for (const side of SIDES) {
        const v = s[side];
        if (dt > 0) {
          v.anim = tickAnim(v.anim, dt);
          const advanced = advanceAnim(v.anim, framesOf);
          if (advanced) v.anim = advanced;
        }
        v.flash = Math.max(0, v.flash - realMs / 250);
        if (!frozen) {
          v.x = approach(
            v.x,
            fighterTargetX(side, s.distance, clinch),
            reduced ? 1 : Math.min(1, dt / MOVE_MS),
          );
        }
        if (s.koExitSide === side && !reduced) {
          v.exitX = Math.min(1.2, v.exitX + realMs / 450);
        }
      }
      s.shake = Math.max(0, s.shake - realMs / SHAKE_DECAY_MS);
      s.crowd = Math.max(0, s.crowd - realMs / 900);
      if (s.koWhiteout > 0) {
        s.koWhiteout = Math.max(0, s.koWhiteout - realMs / KO_WHITEOUT_MS);
      }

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
        const exit = s[side].exitX * w * FACING[side];
        shadows.drawEllipse(s[side].x * w + exit, h * GROUND_Y, h * 0.09, h * 0.022);
        shadows.endFill();
      }
      drawFighter("a", w, h);
      drawFighter("b", w, h);

      const unit = h / PROCEDURAL_REF_HEIGHT;
      for (const impact of s.impacts) {
        if (reduced) continue;
        const head = headAt(impact.side, w, h);
        const cx = head.x;
        const cy = head.y + 8 * unit;
        const seed = (s.lastKey ?? 0) + impact.intensity * 10;
        s.particles.push(
          ...spawnImpactParticles(cx, cy, impact.intensity, impact.counter, unit, seed),
        );
        const facing = FACING[opponentOf(impact.side)];
        s.actionBursts.push({
          x: cx,
          y: cy,
          facing,
          lines: actionLines(impact.intensity, facing, seed),
          life: 1,
          unit,
        });
      }
      s.impacts = [];

      s.particles = s.particles
        .map((p) => ({
          ...p,
          x: p.x + p.vx * realMs,
          y: p.y + p.vy * realMs,
          life: p.life - realMs / (p.kind === "poly" ? 180 : 320),
          rotation: p.rotation + realMs * 0.004,
        }))
        .filter((p) => p.life > 0)
        .slice(0, 24);

      s.smears = s.smears
        .map((sm) => ({ ...sm, life: sm.life - realMs / 140 }))
        .filter((sm) => sm.life > 0);
      s.actionBursts = s.actionBursts
        .map((b) => ({ ...b, life: b.life - realMs / 160 }))
        .filter((b) => b.life > 0);

      fx.clear();
      for (const side of SIDES) {
        const v = s[side];
        if (!v.bleed || DOWN_ANIMS.has(v.anim.anim)) continue;
        const head = headAt(side, w, h);
        fx.beginFill(0xb00020);
        fx.drawCircle(head.x + FACING[side] * 6 * unit, head.y - 2 * unit, 4 * unit);
        fx.drawRect(head.x + FACING[side] * 4 * unit, head.y - 2 * unit, 3 * unit, 12 * unit);
        fx.endFill();
      }

      for (const sm of s.smears) {
        if (reduced) continue;
        const feetX = s[sm.side].x * w + s[sm.side].exitX * w * sm.facing;
        const feetY = h * GROUND_Y;
        const gloveX = feetX + sm.facing * (18 + sm.length * (1 - sm.life * 0.3)) * unit;
        const gloveY = feetY - sm.gloveY * unit;
        const trail = sm.length * sm.life * unit;
        fx.beginFill(0xffeb3b, 0.35 * sm.life);
        fx.drawEllipse(gloveX - sm.facing * trail * 0.35, gloveY, trail * 0.55, 5 * unit * sm.life);
        fx.endFill();
        fx.beginFill(0xffffff, 0.55 * sm.life);
        fx.drawCircle(gloveX, gloveY, 5 * unit);
        fx.endFill();
      }

      for (const burst of s.actionBursts) {
        if (reduced) continue;
        for (const line of burst.lines) {
          fx.lineStyle(line.width * burst.life, 0xfff59d, 0.75 * burst.life);
          fx.moveTo(burst.x + line.x1 * burst.unit, burst.y + line.y1 * burst.unit);
          fx.lineTo(burst.x + line.x2 * burst.unit, burst.y + line.y2 * burst.unit);
        }
        fx.lineStyle(0);
      }

      for (const p of s.particles) {
        if (p.kind === "poly" && p.points && p.points.length > 2) {
          const cos = Math.cos(p.rotation);
          const sin = Math.sin(p.rotation);
          const scale = 0.65 + 0.55 * p.life;
          const verts = p.points.map((pt) => ({
            x: p.x + (pt.x * cos - pt.y * sin) * scale,
            y: p.y + (pt.x * sin + pt.y * cos) * scale,
          }));
          fx.beginFill(0xffeb3b, 0.85 * p.life);
          fx.drawPolygon(verts);
          fx.endFill();
        } else {
          fx.beginFill(0xffeb3b, p.life);
          fx.drawCircle(p.x, p.y, p.size * p.life);
          fx.endFill();
        }
      }

      whiteout.clear();
      if (s.koWhiteout > 0) {
        whiteout.beginFill(0xffffff, Math.min(1, s.koWhiteout * 1.1));
        whiteout.drawRect(0, 0, w, h);
        whiteout.endFill();
        whiteout.alpha = 1;
      } else {
        whiteout.alpha = 0;
      }

      nameA.text = s.a.name;
      nameB.text = s.b.name;
      const exitA = s.a.exitX * w * FACING.a;
      const exitB = s.b.exitX * w * FACING.b;
      nameA.position.set(s.a.x * w + exitA - nameA.width / 2, h * GROUND_Y + 8);
      nameB.position.set(s.b.x * w + exitB - nameB.width / 2, h * GROUND_Y + 8);
      nameA.alpha = s.koExitSide === "a" ? Math.max(0, 1 - s.a.exitX) : 1;
      nameB.alpha = s.koExitSide === "b" ? Math.max(0, 1 - s.b.exitX) : 1;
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
    // pixelDemo remounts the canvas so the other art pack can load.
    // Other props reach the running app through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pixelDemo]);

  return (
    <div
      ref={hostRef}
      className={`relative aspect-video w-full overflow-hidden rounded-sm bg-ring-ropes ${className}`}
      data-testid="pixi-renderer"
      aria-label="Ring de combate"
    />
  );
}
