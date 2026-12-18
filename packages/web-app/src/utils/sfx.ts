/**
 * Combat SFX. Prefers Web Audio (decoded buffers, skip leading silence,
 * overlapping hits). Falls back to HTMLAudio when AudioContext is missing
 * (unit tests). Respects Configuración → Sonidos.
 */
import { AUDIO_PATHS, AUDIO_POOL_SIZE } from "../render/sprites";
import { getSoundsVolume, isSoundsEnabled } from "./audioPrefs";

export type SfxId = keyof typeof AUDIO_PATHS;

const SILENCE_THRESHOLD = 0.02;
const buffers = new Map<SfxId, AudioBuffer>();
const offsets = new Map<SfxId, number>();
let ctx: AudioContext | null = null;
let loading: Promise<void> | null = null;
let unlocked = false;

const pool: HTMLAudioElement[] = [];
let poolCursor = 0;

function AudioContextCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  return window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext || null;
}

function getCtx(): AudioContext | null {
  const Ctor = AudioContextCtor();
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  return ctx;
}

/** Seconds into the buffer where the clip actually becomes audible. */
export function firstAudibleOffset(buffer: AudioBuffer, threshold = SILENCE_THRESHOLD): number {
  const data = buffer.getChannelData(0);
  const pad = Math.floor(buffer.sampleRate * 0.004);
  for (let i = 0; i < data.length; i++) {
    if (Math.abs(data[i]!) >= threshold) {
      return Math.max(0, i - pad) / buffer.sampleRate;
    }
  }
  return 0;
}

async function decodePath(audioCtx: AudioContext, src: string): Promise<AudioBuffer | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const raw = await res.arrayBuffer();
    if (raw.byteLength < 32) return null;
    return await audioCtx.decodeAudioData(raw.slice(0));
  } catch {
    return null;
  }
}

async function ensureBuffers(): Promise<void> {
  const audioCtx = getCtx();
  if (!audioCtx) return;
  if (loading) return loading;
  loading = (async () => {
    const ids = Object.keys(AUDIO_PATHS) as SfxId[];
    await Promise.all(
      ids.map(async (id) => {
        if (buffers.has(id)) return;
        const buf = await decodePath(audioCtx, AUDIO_PATHS[id]);
        if (!buf) return;
        buffers.set(id, buf);
        offsets.set(id, firstAudibleOffset(buf));
      }),
    );
  })();
  return loading;
}

function nextHtmlSlot(): HTMLAudioElement | null {
  if (typeof window === "undefined" || typeof Audio === "undefined") return null;
  if (pool.length < AUDIO_POOL_SIZE) {
    const el = new Audio();
    el.preload = "auto";
    pool.push(el);
    return el;
  }
  const el = pool[poolCursor % pool.length]!;
  poolCursor = (poolCursor + 1) % pool.length;
  return el;
}

function playHtml(id: SfxId, volume: number): void {
  const src = AUDIO_PATHS[id];
  const el = nextHtmlSlot();
  if (!el || !src) return;
  try {
    el.pause();
    el.currentTime = 0;
    if (!el.src.endsWith(src)) el.src = src;
    el.volume = Math.min(1, Math.max(0, volume));
    void el.play().catch(() => undefined);
  } catch {
    /* ignore */
  }
}

function playBuffer(id: SfxId, volume: number): boolean {
  const audioCtx = getCtx();
  const buf = buffers.get(id);
  if (!audioCtx || !buf) return false;
  try {
    const src = audioCtx.createBufferSource();
    const gain = audioCtx.createGain();
    gain.gain.value = Math.min(1, Math.max(0, volume));
    src.buffer = buf;
    src.connect(gain);
    gain.connect(audioCtx.destination);
    const offset = offsets.get(id) ?? 0;
    src.start(0, Math.min(offset, Math.max(0, buf.duration - 0.02)));
    return true;
  } catch {
    return false;
  }
}

/** Resume audio after a user gesture (autoplay policies). */
export async function unlockAudio(): Promise<void> {
  unlocked = true;
  const audioCtx = getCtx();
  if (audioCtx && audioCtx.state === "suspended") {
    try {
      await audioCtx.resume();
    } catch {
      /* ignore */
    }
  }
  await ensureBuffers();
}

export function isAudioUnlocked(): boolean {
  return unlocked;
}

/** Play a one-shot cue. No-ops when sounds are off. */
export function playSfx(id: SfxId, volume = 0.9): void {
  if (!isSoundsEnabled()) return;
  if (!AUDIO_PATHS[id]) return;
  const scaled = volume * getSoundsVolume();
  if (scaled <= 0) return;
  if (!getCtx()) {
    playHtml(id, scaled);
    return;
  }
  if (playBuffer(id, scaled)) return;
  void unlockAudio().then(() => {
    if (!playBuffer(id, scaled)) playHtml(id, scaled);
  });
}

/** Warm the decoder so the first punch is not late. */
export function preloadSfx(): void {
  void ensureBuffers();
}
