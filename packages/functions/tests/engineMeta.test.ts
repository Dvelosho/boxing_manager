import { describe, expect, it, vi } from "vitest";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import {
  ensureMetaServer,
  META_SERVER_PATH,
} from "../src/lib/engineMeta.js";
import type { Firestore } from "firebase-admin/firestore";

function fakeDb(initial: Record<string, unknown> | null) {
  let stored: Record<string, unknown> | null = initial
    ? { ...initial }
    : null;
  const set = vi.fn(
    async (
      payload: Record<string, unknown>,
      opts?: { merge?: boolean },
    ) => {
      if (opts?.merge && stored) {
        stored = { ...stored, ...payload };
      } else {
        stored = { ...payload };
      }
    },
  );
  const get = vi.fn(async () => ({
    exists: stored != null,
    data: () => (stored == null ? undefined : { ...stored }),
  }));
  const doc = vi.fn((path: string) => {
    expect(path).toBe(META_SERVER_PATH);
    return { get, set };
  });
  return {
    db: { doc } as unknown as Firestore,
    set,
    readStored: () => stored,
  };
}

describe("ensureMetaServer", () => {
  it("creates meta/server when missing", async () => {
    const { db, set, readStored } = fakeDb(null);
    const result = await ensureMetaServer(db);
    expect(result.engineVersionMin).toBe(ENGINE_VERSION);
    expect(result.maintenance).toBe(false);
    expect(set).toHaveBeenCalledOnce();
    expect(readStored()?.engineVersionMin).toBe(ENGINE_VERSION);
  });

  it("bumps engineVersionMin when cloud is behind", async () => {
    const { db, set, readStored } = fakeDb({
      engineVersionMin: 1,
      maintenance: false,
    });
    const result = await ensureMetaServer(db);
    expect(result.engineVersionMin).toBe(ENGINE_VERSION);
    expect(set).toHaveBeenCalledOnce();
    expect(readStored()?.engineVersionMin).toBe(ENGINE_VERSION);
  });

  it("does not lower an existing higher minimum", async () => {
    const higher = ENGINE_VERSION + 10;
    const { db, set } = fakeDb({
      engineVersionMin: higher,
      maintenance: true,
    });
    const result = await ensureMetaServer(db);
    expect(result.engineVersionMin).toBe(higher);
    expect(result.maintenance).toBe(true);
    expect(set).not.toHaveBeenCalled();
  });
});
