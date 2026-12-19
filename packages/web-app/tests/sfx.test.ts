import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { playSfx } from "../src/utils/sfx";
import { setSoundsEnabled } from "../src/utils/audioPrefs";
import { AUDIO_PATHS } from "../src/render/sprites";
import {
  BATTLE_MUSIC_PATH,
  isFightMusicRoute,
  setBattleMusicActive,
  setMusicFightSilent,
  setMusicSessionReady,
  syncMusicPlayback,
} from "../src/utils/music";
import { hasSeenIntro, markIntroSeen } from "../src/utils/introPrefs";

class FakeAudio {
  static instances: FakeAudio[] = [];
  src = "";
  volume = 1;
  currentTime = 0;
  preload = "";
  loop = false;
  play = vi.fn(async () => undefined);
  pause = vi.fn();

  constructor(src = "") {
    this.src = src;
    FakeAudio.instances.push(this);
  }
}

describe("playSfx", () => {
  const OriginalAudio = globalThis.Audio;
  const originalCtx = globalThis.AudioContext;

  beforeEach(() => {
    window.localStorage.clear();
    FakeAudio.instances = [];
    // @ts-expect-error test stub
    globalThis.Audio = FakeAudio;
    // Force the HTML fallback path used when Web Audio is missing.
    // @ts-expect-error test stub
    globalThis.AudioContext = undefined;
    setSoundsEnabled(true);
  });

  afterEach(() => {
    globalThis.Audio = OriginalAudio;
    globalThis.AudioContext = originalCtx;
  });

  it("no reproduce si Sonidos está apagado", () => {
    setSoundsEnabled(false);
    playSfx("punch");
    expect(FakeAudio.instances).toHaveLength(0);
  });

  it("usa punchf, block y evasion con los paths correctos", () => {
    playSfx("punchf");
    playSfx("block", 1);
    playSfx("evasion", 1);
    expect(FakeAudio.instances).toHaveLength(3);
    expect(FakeAudio.instances[0]?.src).toBe(AUDIO_PATHS.punchf);
    expect(FakeAudio.instances[1]?.src).toBe(AUDIO_PATHS.block);
    expect(FakeAudio.instances[2]?.src).toBe(AUDIO_PATHS.evasion);
    expect(FakeAudio.instances[1]?.volume).toBe(1);
    expect(FakeAudio.instances[2]?.volume).toBe(1);
    expect(FakeAudio.instances[0]?.play).toHaveBeenCalled();
  });

  it("expone evasion y punchf en AUDIO_PATHS", () => {
    expect(AUDIO_PATHS.punchf).toBe("/audio/punchf.mp3");
    expect(AUDIO_PATHS.punch).toBe("/audio/punch.mp3");
    expect(AUDIO_PATHS.block).toBe("/audio/block.mp3");
    expect(AUDIO_PATHS.evasion).toBe("/audio/evasion.mp3");
  });
});

describe("música e intro", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("detecta rutas de pelea para silenciar la música", () => {
    expect(isFightMusicRoute("/evento/abc/pelea")).toBe(true);
    expect(isFightMusicRoute("/evento/abc/repeticion")).toBe(true);
    expect(isFightMusicRoute("/entrenamiento")).toBe(false);
  });

  it("reproduce battle.mp3 en la pelea y la detiene al terminar", async () => {
    const OriginalAudio = globalThis.Audio;
    FakeAudio.instances = [];
    // @ts-expect-error test stub
    globalThis.Audio = FakeAudio;
    setMusicSessionReady(true);
    setMusicFightSilent(true);
    setBattleMusicActive(true);
    await syncMusicPlayback();
    const battle = FakeAudio.instances.find((a) => a.src === BATTLE_MUSIC_PATH);
    expect(battle).toBeTruthy();
    expect(battle?.loop).toBe(true);
    expect(battle?.play).toHaveBeenCalled();
    setBattleMusicActive(false);
    await syncMusicPlayback();
    expect(battle?.pause).toHaveBeenCalled();
    expect(battle?.currentTime).toBe(0);
    setMusicFightSilent(false);
    setMusicSessionReady(false);
    globalThis.Audio = OriginalAudio;
  });

  it("marca la intro como vista", () => {
    expect(hasSeenIntro()).toBe(false);
    markIntroSeen();
    expect(hasSeenIntro()).toBe(true);
  });
});
