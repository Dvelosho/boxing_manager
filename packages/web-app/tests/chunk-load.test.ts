import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHUNK_RELOAD_KEY,
  clearChunkReloadFlag,
  importWithChunkRetry,
  isChunkLoadError,
  reloadOnceForChunkError,
} from "../src/lib/chunkLoad";

describe("chunkLoad helpers", () => {
  afterEach(() => {
    clearChunkReloadFlag();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("detecta errores típicos de chunk dinámico", () => {
    expect(
      isChunkLoadError(
        new TypeError(
          "Failed to fetch dynamically imported module: http://x/a.js",
        ),
      ),
    ).toBe(true);
    expect(
      isChunkLoadError(new Error("Loading chunk 7 failed")),
    ).toBe(true);
    expect(isChunkLoadError(new Error("boom"))).toBe(false);
  });

  it("reloadOnceForChunkError recarga una sola vez", () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });

    expect(reloadOnceForChunkError()).toBe(true);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe("1");
    expect(reload).toHaveBeenCalledTimes(1);

    expect(reloadOnceForChunkError()).toBe(false);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("importWithChunkRetry limpia la bandera tras un import ok", async () => {
    sessionStorage.setItem(CHUNK_RELOAD_KEY, "1");
    const mod = await importWithChunkRetry(async () => ({ ok: true }));
    expect(mod).toEqual({ ok: true });
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBeNull();
  });

  it("importWithChunkRetry dispara reload ante fallo de chunk", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { reload });

    const pending = importWithChunkRetry(async () => {
      throw new TypeError(
        "Failed to fetch dynamically imported module: http://x/chunk.js",
      );
    });

    await Promise.resolve();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(CHUNK_RELOAD_KEY)).toBe("1");
    // Promise stays pending until unload; abandon it for the test.
    void pending.catch(() => undefined);
  });
});
