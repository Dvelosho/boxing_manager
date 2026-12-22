#!/usr/bin/env python3
"""Build the pixel-demo fight atlas from art-src/pixel-art-boxer-demo.

The demo pack ships one horizontal strip per animation, 68x61 frames, full
color, facing right. The fight renderer reads a TexturePacker JSON atlas, so
this script slices the strips the demo includes and writes:

  public/sprites/fighters/pixel-demo/boxer.png
  public/sprites/fighters/pixel-demo/boxer.json
  public/sprites/fighters/pixel-demo/fighters.json

Knockdown has 6 frames: 0-3 fall and stay down, 4-5 stand back up.
Missing states (hook, uppercut, dodge, victory) stay absent so the renderer
uses the existing fallbacks.
"""

from __future__ import annotations

import json
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "art-src" / "pixel-art-boxer-demo" / "Separate Animations"
OUT = ROOT / "public" / "sprites" / "fighters" / "pixel-demo"
FRAME_W = 68
FRAME_H = 61


def read_png(path: Path) -> tuple[int, int, list[bytes]]:
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit(f"not a png: {path}")
    pos = 8
    width = height = None
    idat = b""
    color = None
    while pos < len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        kind = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if kind == b"IHDR":
            width, height, bit, color, _comp, _filt, inter = struct.unpack(">IIBBBBB", chunk)
            if bit != 8 or color != 6 or inter != 0:
                raise SystemExit(f"expected 8-bit RGBA: {path}")
        elif kind == b"IDAT":
            idat += chunk
        elif kind == b"IEND":
            break
    if width is None or height is None:
        raise SystemExit(f"missing IHDR: {path}")
    raw = zlib.decompress(idat)
    bpp = 4
    stride = width * bpp
    rows: list[bytes] = []
    i = 0
    prev = bytearray(stride)

    def paeth(a: int, b: int, c: int) -> int:
        p = a + b - c
        pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
        if pa <= pb and pa <= pc:
            return a
        if pb <= pc:
            return b
        return c

    for _y in range(height):
        filt = raw[i]
        i += 1
        row = bytearray(raw[i : i + stride])
        i += stride
        if filt == 1:
            for x in range(stride):
                left = row[x - bpp] if x >= bpp else 0
                row[x] = (row[x] + left) & 255
        elif filt == 2:
            for x in range(stride):
                row[x] = (row[x] + prev[x]) & 255
        elif filt == 3:
            for x in range(stride):
                left = row[x - bpp] if x >= bpp else 0
                row[x] = (row[x] + ((left + prev[x]) // 2)) & 255
        elif filt == 4:
            for x in range(stride):
                a = row[x - bpp] if x >= bpp else 0
                b = prev[x]
                c = prev[x - bpp] if x >= bpp else 0
                row[x] = (row[x] + paeth(a, b, c)) & 255
        elif filt != 0:
            raise SystemExit(f"unsupported png filter {filt} in {path}")
        rows.append(bytes(row))
        prev = row
    return width, height, rows


def write_png(path: Path, width: int, height: int, rows: list[bytes]) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + row for row in rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    path.write_bytes(
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    )


def strip_frames(name: str) -> list[list[bytes]]:
    width, height, rows = read_png(SRC / name)
    if height != FRAME_H or width % FRAME_W != 0:
        raise SystemExit(f"{name}: expected multiples of {FRAME_W}x{FRAME_H}, got {width}x{height}")
    frames = []
    for i in range(width // FRAME_W):
        frames.append([row[i * FRAME_W * 4 : (i + 1) * FRAME_W * 4] for row in rows])
    return frames


def main() -> None:
    idle = strip_frames("idle.png")
    jab = strip_frames("jab.png")
    cross = strip_frames("cross.png")
    block = strip_frames("block.png")
    damage = strip_frames("damage-1.png")
    walk = strip_frames("forward-walk.png")
    knockdown = strip_frames("knockdown.png")
    if len(knockdown) != 6:
        raise SystemExit(f"knockdown should have 6 frames, got {len(knockdown)}")

    # state -> frames. Several game states share a demo strip.
    clips: list[tuple[str, list[list[bytes]]]] = [
        ("idle", idle),
        ("jab", jab),
        ("cross", cross),
        ("block", block),
        ("stagger", damage),
        ("wobble", damage),
        ("hit_body", damage),
        ("walk", walk),
        ("kd", knockdown[0:4]),
        ("down_loop", knockdown[2:4]),
        ("ko", knockdown[1:4]),
        ("getup", knockdown[4:6]),
    ]

    cols = max(len(frames) for _state, frames in clips)
    atlas_w = cols * FRAME_W
    atlas_h = len(clips) * FRAME_H
    blank = bytes(FRAME_W * 4)
    atlas_rows = [bytearray(atlas_w * 4) for _ in range(atlas_h)]
    frames_json: dict[str, object] = {}
    animations: dict[str, list[str]] = {}

    for row_i, (state, frames) in enumerate(clips):
        names = []
        for col, frame in enumerate(frames):
            x = col * FRAME_W
            y = row_i * FRAME_H
            for fy, row in enumerate(frame):
                dest = atlas_rows[y + fy]
                dest[x * 4 : (x + FRAME_W) * 4] = row
            name = f"{state}_{col:02d}.png"
            names.append(name)
            frames_json[name] = {
                "frame": {"x": x, "y": y, "w": FRAME_W, "h": FRAME_H},
                "rotated": False,
                "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": FRAME_W, "h": FRAME_H},
                "sourceSize": {"w": FRAME_W, "h": FRAME_H},
            }
        animations[state] = names
        # silence unused blank if a short row leaves empty cells
        _ = blank

    OUT.mkdir(parents=True, exist_ok=True)
    write_png(OUT / "boxer.png", atlas_w, atlas_h, [bytes(row) for row in atlas_rows])
    atlas = {
        "frames": frames_json,
        "animations": animations,
        "meta": {
            "app": "boxing-manager scripts/build-pixel-demo-art.py",
            "image": "boxer.png",
            "format": "RGBA8888",
            "size": {"w": atlas_w, "h": atlas_h},
            "scale": "1",
        },
    }
    (OUT / "boxer.json").write_text(json.dumps(atlas, indent=1) + "\n", encoding="utf-8")
    manifest = {
        "contract": 1,
        "placeholder": False,
        "frameSize": [FRAME_W, FRAME_H],
        "pivot": [0.5, 0.92],
        "figureHeight": 40,
        "head": [30, 23],
        "layers": [{"name": "boxer", "tint": "none", "atlas": "boxer.json"}],
        "ring": {
            "fondo": "/sprites/fighters/ring/ring-fondo.png",
            "publico": "/sprites/fighters/ring/ring-publico.png",
            "lona": "/sprites/fighters/ring/ring-lona.png",
            "cuerdas": "/sprites/fighters/ring/ring-cuerdas.png",
        },
    }
    (OUT / "fighters.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUT} ({atlas_w}x{atlas_h}, {sum(len(v) for v in animations.values())} frames)")


if __name__ == "__main__":
    main()
