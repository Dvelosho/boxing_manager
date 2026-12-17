#!/usr/bin/env node
/**
 * Generates the PLACEHOLDER combat art under public/sprites (simple shapes,
 * not final art) following the art contract of public/sprites/fighters/README.md:
 * one TexturePacker «JSON Hash» atlas per layer with 256×256 frames named
 * `<state>_<nn>.png`, feet pivot at (50%, 92%), plus the 4 ring layers.
 *
 *   pnpm --filter @boxing-manager/web-app art:placeholders
 *
 * No dependencies: a tiny rasteriser and PNG encoder (node:zlib).
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "sprites");
const FIGHTERS = join(ROOT, "fighters");
const RING = join(FIGHTERS, "ring");

// ---------------------------------------------------------------- PNG + raster

const CRC_TABLE = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(img) {
  const { width, height, data } = img;
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0;
    data.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function image(width, height) {
  return { width, height, data: Buffer.alloc(width * height * 4) };
}

function rgb(hex) {
  return [(hex >> 16) & 0xff, (hex >> 8) & 0xff, hex & 0xff];
}

/** Paints `color` (alpha `a`) with SDF coverage inside the box. */
function paint(img, box, sdf, color, alpha = 1) {
  const [r, g, b] = rgb(color);
  const x0 = Math.max(0, Math.floor(box[0]));
  const y0 = Math.max(0, Math.floor(box[1]));
  const x1 = Math.min(img.width - 1, Math.ceil(box[2]));
  const y1 = Math.min(img.height - 1, Math.ceil(box[3]));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const cov = Math.min(1, Math.max(0, 0.5 - sdf(x + 0.5, y + 0.5)));
      if (cov <= 0) continue;
      const a = cov * alpha;
      const i = (y * img.width + x) * 4;
      const da = img.data[i + 3] / 255;
      const oa = a + da * (1 - a);
      const mix = (src, dst) => Math.round((src * a + dst * da * (1 - a)) / oa);
      img.data[i] = mix(r, img.data[i]);
      img.data[i + 1] = mix(g, img.data[i + 1]);
      img.data[i + 2] = mix(b, img.data[i + 2]);
      img.data[i + 3] = Math.round(oa * 255);
    }
  }
}

function circle(img, [cx, cy], rad, color, alpha) {
  paint(img, [cx - rad - 1, cy - rad - 1, cx + rad + 1, cy + rad + 1],
    (x, y) => Math.hypot(x - cx, y - cy) - rad, color, alpha);
}

function ellipse(img, [cx, cy], rx, ry, color, alpha) {
  paint(img, [cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1],
    (x, y) => (Math.hypot((x - cx) / rx, (y - cy) / ry) - 1) * Math.min(rx, ry), color, alpha);
}

function capsule(img, [ax, ay], [bx, by], rad, color, alpha) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  paint(img,
    [Math.min(ax, bx) - rad - 1, Math.min(ay, by) - rad - 1, Math.max(ax, bx) + rad + 1, Math.max(ay, by) + rad + 1],
    (x, y) => {
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / len2));
      return Math.hypot(x - (ax + dx * t), y - (ay + dy * t)) - rad;
    }, color, alpha);
}

function rect(img, x, y, w, h, color, alpha) {
  paint(img, [x - 1, y - 1, x + w + 1, y + h + 1],
    (px, py) => Math.max(x - px, px - (x + w), y - py, py - (y + h)), color, alpha);
}

/** Convex polygon (clockwise or not). */
function polygon(img, pts, color, alpha) {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const cx = xs.reduce((a, b) => a + b) / pts.length;
  const cy = ys.reduce((a, b) => a + b) / pts.length;
  const edges = pts.map((p, i) => {
    const q = pts[(i + 1) % pts.length];
    let nx = q[1] - p[1];
    let ny = p[0] - q[0];
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    if ((cx - p[0]) * nx + (cy - p[1]) * ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    return { p, nx, ny };
  });
  paint(img, [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1],
    (x, y) => Math.max(...edges.map((e) => (x - e.p[0]) * e.nx + (y - e.p[1]) * e.ny)), color, alpha);
}

function blit(dst, src, ox, oy) {
  for (let y = 0; y < src.height; y++) {
    src.data.copy(dst.data, ((oy + y) * dst.width + ox) * 4, y * src.width * 4, (y + 1) * src.width * 4);
  }
}

// ---------------------------------------------------------------- poses

const FRAME = 256;
const PIVOT = [0.5, 0.92];

const lerp = (a, b, t) => a + (b - a) * t;
const lerpPt = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const add = (p, dx, dy) => [p[0] + dx, p[1] + dy];

const JOINTS = ["head", "neck", "shL", "shR", "elL", "wrL", "elR", "wrR", "hip", "knL", "ftL", "knR", "ftR"];
const UPPER = new Set(["head", "neck", "shL", "shR", "elL", "wrL", "elR", "wrR"]);

/** L = lead side (towards the rival, right), R = rear. Feet at y 233 ≈ 92%. */
const STAND = {
  head: [140, 62], neck: [136, 84], shL: [142, 100], shR: [122, 100],
  elL: [162, 130], wrL: [170, 98], elR: [136, 132], wrR: [154, 90],
  hip: [128, 160], knL: [150, 196], ftL: [158, 233], knR: [106, 196], ftR: [98, 233],
};
const LYING = {
  head: [44, 214], neck: [64, 214], shL: [80, 210], shR: [80, 220],
  elL: [98, 196], wrL: [114, 204], elR: [84, 232], wrR: [100, 234],
  hip: [142, 218], knL: [182, 198], ftL: [222, 228], knR: [178, 208], ftR: [214, 234],
};
const LYING_KO = { ...LYING, elL: [74, 196], wrL: [60, 186], elR: [92, 238], wrR: [108, 242] };
const KNEEL = {
  head: [138, 98], neck: [134, 118], shL: [138, 130], shR: [120, 130],
  elL: [156, 160], wrL: [154, 192], elR: [132, 162], wrR: [142, 198],
  hip: [124, 190], knL: [152, 202], ftL: [160, 233], knR: [110, 231], ftR: [80, 233],
};

const mapPose = (pose, fn) => Object.fromEntries(JOINTS.map((j) => [j, fn(pose[j], j)]));
const blend = (a, b, t) => mapPose(a, (p, j) => lerpPt(p, b[j], t));
const shiftUpper = (pose, dx, dy) => mapPose(pose, (p, j) => (UPPER.has(j) ? add(p, dx, dy) : p));
const shiftAll = (pose, dx, dy) =>
  mapPose(pose, (p, j) => (j.startsWith("ft") ? p : j.startsWith("kn") ? add(p, dx / 2, dy / 2) : add(p, dx, dy)));
const set = (pose, parts) => ({ ...pose, ...parts });

/**
 * Full fight set for JUE-198: all required ANIM_STATES + optional that fit
 * one 2048² atlas (8×8 × 256). Omitted on purpose (fallback): walk, clinch,
 * guard_up, breathe, defeat — artist can add later; atlas budget is 64 frames.
 */
const STATES = {
  idle: [4, (f, n) => shiftAll(STAND, 0, -3 * Math.sin((2 * Math.PI * f) / n))],
  jab: [3, (f) => {
    const e = [0.3, 1, 0.35][f];
    return shiftUpper(set(STAND, { wrL: lerpPt(STAND.wrL, [228, 92], e), elL: lerpPt(STAND.elL, [200, 96], e) }), 5 * e, 0);
  }],
  cross: [4, (f) => {
    const e = [0.2, 0.75, 1, 0.35][f];
    return shiftUpper(set(STAND, {
      wrR: lerpPt(STAND.wrR, [230, 94], e), elR: lerpPt(STAND.elR, [196, 98], e),
      shR: lerpPt(STAND.shR, [138, 98], e), wrL: lerpPt(STAND.wrL, [158, 84], e),
    }), 9 * e, 0);
  }],
  hook: [4, (f) => {
    const e = [0.25, 0.8, 1, 0.35][f];
    return shiftUpper(set(STAND, { wrL: lerpPt(STAND.wrL, [208, 78], e), elL: lerpPt(STAND.elL, [190, 84], e) }), 6 * e, 0);
  }],
  uppercut: [5, (f) => {
    const e = [0.1, 0.4, 0.8, 1, 0.4][f];
    const wr = e < 0.4 ? lerpPt(STAND.wrR, [150, 142], e / 0.4) : lerpPt([150, 142], [194, 58], (e - 0.4) / 0.6);
    return shiftUpper(set(STAND, { wrR: wr, elR: lerpPt(STAND.elR, [174, 98], e) }), 6 * e, 6 * (1 - e) - 4 * e);
  }],
  dodge: [3, (f) => {
    const e = [0.5, 1, 0.6][f];
    const p = shiftAll(STAND, -16 * e, 14 * e);
    return set(p, { head: add(p.head, -4 * e, 0) });
  }],
  dodge_slip_l: [3, (f) => {
    const e = [0.5, 1, 0.5][f];
    const p = shiftUpper(STAND, -18 * e, 4 * e);
    return set(p, { head: add(p.head, -10 * e, 2 * e) });
  }],
  dodge_slip_r: [3, (f) => {
    const e = [0.5, 1, 0.5][f];
    const p = shiftUpper(STAND, 10 * e, 4 * e);
    return set(p, { head: add(p.head, 8 * e, 2 * e) });
  }],
  dodge_pull: [3, (f) => {
    const e = [0.4, 1, 0.5][f];
    const p = shiftAll(STAND, -12 * e, -2 * e);
    return set(p, { head: add(p.head, -6 * e, -4 * e), wrL: add(p.wrL, -8 * e, 0), wrR: add(p.wrR, -8 * e, 0) });
  }],
  block: [2, (f) => shiftUpper(set(STAND, {
    wrL: [160, 66], wrR: [152, 74], elL: [158, 108], elR: [146, 112], head: [138, 66],
  }), f === 1 ? -3 : 0, 0)],
  stagger: [3, (f) => {
    const e = [1, 0.7, 0.3][f];
    const p = shiftUpper(STAND, -8 * e, 0);
    return set(p, { head: add(p.head, -6 * e, -2 * e), wrL: add(p.wrL, 6 * e, -26 * e), wrR: add(p.wrR, -4 * e, -20 * e) });
  }],
  wobble: [4, (f, n) => {
    const sway = 8 * Math.sin((2 * Math.PI * f) / n);
    const p = shiftAll(STAND, sway, 8);
    return set(p, { wrL: add(p.wrL, -10, 26), wrR: add(p.wrR, -8, 34) });
  }],
  kd: [4, (f) => blend(STAND, LYING, [0.25, 0.55, 0.85, 1][f])],
  getup: [5, (f) => [blend(LYING, KNEEL, 0.5), KNEEL, blend(KNEEL, STAND, 0.4), blend(KNEEL, STAND, 0.75), STAND][f]],
  ko: [5, (f) => blend(STAND, LYING_KO, [0.2, 0.5, 0.8, 1, 1][f])],
  victory: [4, (f, n) => shiftAll(set(STAND, {
    wrL: [158, 20], elL: [156, 60], wrR: [126, 24], elR: [122, 62],
  }), 0, -4 * Math.abs(Math.sin((2 * Math.PI * f) / n)))],
  down_loop: [2, (f) => (f === 0 ? LYING : set(LYING, { head: add(LYING.head, 2, -8), neck: add(LYING.neck, 0, -5), wrL: [104, 222] }))],
  hit_body: [3, (f) => {
    const e = [1, 0.7, 0.35][f];
    const p = shiftUpper(STAND, 8 * e, 10 * e);
    return set(p, { head: add(p.head, 4 * e, 6 * e), wrL: [150, 138], wrR: [140, 142], elL: [150, 128], elR: [134, 136] });
  }],
};

const GREY = { skin: 0xe8e8e8, skinFar: 0xbdbdbd, trunks: 0xe6e6e6, trunksFar: 0xc2c2c2, glove: 0xf2f2f2, gloveFar: 0xc6c6c6 };

function eye(pose) {
  const [hx, hy] = pose.head;
  const angle = Math.atan2(hy - pose.neck[1], hx - pose.neck[0]) + Math.PI / 2;
  const [ox, oy] = [8, -3];
  return [hx + ox * Math.cos(angle) - oy * Math.sin(angle), hy + ox * Math.sin(angle) + oy * Math.cos(angle)];
}

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

const LAYERS = {
  piel(img, p) {
    capsule(img, p.hip, p.knR, 11, GREY.skinFar);
    capsule(img, p.knR, p.ftR, 9, GREY.skinFar);
    capsule(img, p.shR, p.elR, 8, GREY.skinFar);
    capsule(img, p.elR, p.wrR, 7, GREY.skinFar);
    capsule(img, p.hip, p.knL, 11, GREY.skin);
    capsule(img, p.knL, p.ftL, 9, GREY.skin);
    capsule(img, mid(p.shL, p.shR), p.hip, 20, GREY.skin);
    capsule(img, p.neck, mid(p.shL, p.shR), 9, GREY.skin);
    circle(img, p.head, 19, GREY.skin);
    capsule(img, p.shL, p.elL, 8, GREY.skin);
    capsule(img, p.elL, p.wrL, 7, GREY.skin);
  },
  pantalon(img, p) {
    const down = lerpPt(p.hip, mid(p.knL, p.knR), 0.35);
    capsule(img, lerpPt(p.hip, mid(p.shL, p.shR), 0.12), down, 21, GREY.trunks);
    capsule(img, p.hip, lerpPt(p.hip, p.knR, 0.55), 13, GREY.trunksFar);
    capsule(img, p.hip, lerpPt(p.hip, p.knL, 0.55), 13, GREY.trunks);
  },
  guantes(img, p) {
    circle(img, p.wrR, 13, GREY.gloveFar);
    circle(img, p.wrL, 14, GREY.glove);
  },
  "contorno-detalles"(img, p) {
    for (const [kn, ft] of [[p.knR, p.ftR], [p.knL, p.ftL]]) {
      capsule(img, lerpPt(kn, ft, 0.78), ft, 9, 0x2b2b2b);
      capsule(img, ft, add(ft, 12, 0), 6, 0x2b2b2b);
    }
    const waist = lerpPt(p.hip, mid(p.shL, p.shR), 0.12);
    capsule(img, add(waist, -14, 0), add(waist, 14, 0), 3, 0xffffff, 0.9);
    circle(img, eye(p), 2.6, 0x1a1a1a);
    capsule(img, lerpPt(p.elL, p.wrL, 0.55), lerpPt(p.elL, p.wrL, 0.7), 5, 0xffffff, 0.85);
  },
};

function buildAtlases() {
  const frames = [];
  for (const [state, [count, poseAt]] of Object.entries(STATES)) {
    for (let f = 0; f < count; f++) frames.push({ state, f, name: `${state}_${String(f).padStart(2, "0")}.png`, pose: poseAt(f, count) });
  }
  const cols = 8;
  const rows = Math.ceil(frames.length / cols);
  if (frames.length > 64) throw new Error(`${frames.length} frames do not fit a 2048×2048 atlas`);
  const out = [];
  for (const [layer, draw] of Object.entries(LAYERS)) {
    const atlas = image(cols * FRAME, rows * FRAME);
    const json = { frames: {}, animations: {}, meta: {} };
    frames.forEach((fr, i) => {
      const cell = image(FRAME, FRAME);
      draw(cell, fr.pose);
      const x = (i % cols) * FRAME;
      const y = Math.floor(i / cols) * FRAME;
      blit(atlas, cell, x, y);
      json.frames[fr.name] = {
        frame: { x, y, w: FRAME, h: FRAME },
        rotated: false,
        trimmed: false,
        spriteSourceSize: { x: 0, y: 0, w: FRAME, h: FRAME },
        sourceSize: { w: FRAME, h: FRAME },
        anchor: { x: PIVOT[0], y: PIVOT[1] },
      };
      (json.animations[fr.state] ??= []).push(fr.name);
    });
    const file = `boxer-media-${layer}`;
    json.meta = {
      app: "boxing-manager scripts/generate-placeholder-art.mjs (PLACEHOLDER)",
      image: `${file}.png`,
      format: "RGBA8888",
      size: { w: atlas.width, h: atlas.height },
      scale: "1",
    };
    writeFileSync(join(FIGHTERS, `${file}.png`), encodePng(atlas));
    writeFileSync(join(FIGHTERS, `${file}.json`), `${JSON.stringify(json, null, 1)}\n`);
    out.push(file);
  }
  return { files: out, frames: frames.length };
}

// ---------------------------------------------------------------- ring

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

function buildRing() {
  const W = 1280;
  const H = 720;
  const fondo = image(W, H);
  rect(fondo, 0, 0, W, H, 0x120c06);
  for (let i = 0; i < 4; i++) rect(fondo, 0, 120 + i * 70, W, 34, 0x1b130a);
  for (const x of [240, 640, 1040]) polygon(fondo, [[x - 30, 0], [x + 30, 0], [x + 190, 520], [x - 190, 520]], 0xfff1c9, 0.06);
  for (const x of [240, 640, 1040]) circle(fondo, [x, 12], 26, 0xfff6dd, 0.9);
  writeFileSync(join(RING, "ring-fondo.png"), encodePng(fondo));

  const publico = image(W, 360);
  const rand = seeded(7);
  for (let row = 0; row < 3; row++) {
    const y = 150 + row * 70;
    const shade = [0x2a1f13, 0x241a10, 0x1d150c][row];
    for (let x = -20 + row * 18; x < W + 40; x += 46 + rand() * 12) {
      const hy = y + rand() * 10;
      ellipse(publico, [x, hy + 52], 30, 34, shade);
      circle(publico, [x, hy], 17, shade);
    }
  }
  writeFileSync(join(RING, "ring-publico.png"), encodePng(publico));

  const lona = image(W, H);
  for (let i = 0; i < 3; i++) capsule(lona, [92, 250 + i * 48], [1188, 250 + i * 48], 2.5, 0x9a2222);
  polygon(lona, [[80, 380], [1200, 380], [1280, 560], [0, 560]], 0xa07a2c);
  polygon(lona, [[300, 410], [980, 410], [1060, 530], [220, 530]], 0xb08a3a, 0.6);
  circle(lona, [640, 470], 52, 0xffffff, 0.12);
  rect(lona, 0, 560, W, 160, 0x2a1a0c);
  rect(lona, 0, 560, W, 8, 0x3d2812);
  rect(lona, 70, 210, 24, 350, 0xd8d8d8);
  rect(lona, 1186, 210, 24, 350, 0xd8d8d8);
  for (let i = 0; i < 3; i++) {
    rect(lona, 64, 240 + i * 48, 36, 22, 0x1565c0);
    rect(lona, 1180, 240 + i * 48, 36, 22, 0xd32f2f);
  }
  writeFileSync(join(RING, "ring-lona.png"), encodePng(lona));

  const cuerdas = image(W, H);
  for (let i = 0; i < 3; i++) {
    const y = 580 + i * 44;
    capsule(cuerdas, [0, y], [W, y], 6, 0xc62828);
    capsule(cuerdas, [0, y - 2], [W, y - 2], 1.5, 0xff8a80, 0.8);
  }
  writeFileSync(join(RING, "ring-cuerdas.png"), encodePng(cuerdas));
  return ["ring/ring-fondo.png", "ring/ring-publico.png", "ring/ring-lona.png", "ring/ring-cuerdas.png"];
}

// ---------------------------------------------------------------- manifest

mkdirSync(RING, { recursive: true });
const atlases = buildAtlases();
const ring = buildRing();
const TINTS = { piel: "skin", pantalon: "trunks", guantes: "corner", "contorno-detalles": "none" };
const manifest = {
  contract: 1,
  placeholder: true,
  frameSize: [FRAME, FRAME],
  pivot: PIVOT,
  figureHeight: 200,
  head: [STAND.head[0] + 6, STAND.head[1] - 12],
  layers: atlases.files.map((file) => {
    const name = file.replace("boxer-media-", "");
    return { name, tint: TINTS[name] ?? "none", atlas: `${file}.json` };
  }),
  ring: {
    fondo: ring[0],
    publico: ring[1],
    lona: ring[2],
    cuerdas: ring[3],
  },
};
writeFileSync(join(FIGHTERS, "fighters.json"), `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`placeholder art: ${atlases.files.length} layers × ${atlases.frames} frames, ${ring.length} ring layers → ${FIGHTERS}`);
