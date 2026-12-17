import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { playSfx } from "../src/utils/sfx";
import { setSoundsEnabled } from "../src/utils/audioPrefs";
import { AUDIO_PATHS } from "../src/render/sprites";

class FakeAudio {
  static instances: FakeAudio[] = [];
  src = "";
  volume = 1;
  currentTime = 0;
  preload = "";
  play = vi.fn(async () => undefined);
  pause = vi.fn();

  constructor() {
    FakeAudio.instances.push(this);
  }
}

describe("playSfx", () => {
  const OriginalAudio = globalThis.Audio;

  beforeEach(() => {
    window.localStorage.clear();
    FakeAudio.instances = [];
    // @ts-expect-error test stub
    globalThis.Audio = FakeAudio;
    setSoundsEnabled(true);
  });

  afterEach(() => {
    globalThis.Audio = OriginalAudio;
  });

  it("no reproduce si Sonidos está apagado", () => {
    setSoundsEnabled(false);
    playSfx("punch");
    expect(FakeAudio.instances).toHaveLength(0);
  });

  it("usa punchf y block con los paths correctos", () => {
    playSfx("punchf");
    playSfx("block");
    expect(FakeAudio.instances).toHaveLength(2);
    expect(FakeAudio.instances[0]?.src).toBe(AUDIO_PATHS.punchf);
    expect(FakeAudio.instances[1]?.src).toBe(AUDIO_PATHS.block);
    expect(FakeAudio.instances[0]?.play).toHaveBeenCalled();
  });

  it("expone punchf en AUDIO_PATHS", () => {
    expect(AUDIO_PATHS.punchf).toBe("/audio/punchf.mp3");
    expect(AUDIO_PATHS.punch).toBe("/audio/punch.mp3");
    expect(AUDIO_PATHS.block).toBe("/audio/block.mp3");
  });
});
