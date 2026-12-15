import { describe, expect, it } from "vitest";
import {
  backupFilename,
  parseManagerBackup,
} from "../src/lib/saveBackup";

describe("parseManagerBackup", () => {
  it("acepta snapshot version 1 del mismo uid", () => {
    const raw = {
      version: 1,
      uid: "user-a",
      gym: null,
      boxers: [],
      events: [],
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const r = parseManagerBackup(raw, "user-a");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.snapshot.uid).toBe("user-a");
  });

  it("rechaza otra cuenta o versión", () => {
    expect(
      parseManagerBackup(
        { version: 1, uid: "other", updatedAt: "2026-01-01T00:00:00.000Z" },
        "user-a",
      ).ok,
    ).toBe(false);
    expect(
      parseManagerBackup(
        { version: 2, uid: "user-a", updatedAt: "2026-01-01T00:00:00.000Z" },
        "user-a",
      ).ok,
    ).toBe(false);
  });
});

describe("backupFilename", () => {
  it("incluye uid corto y fecha", () => {
    expect(backupFilename("abcdefghij", new Date("2026-12-15T15:00:00.000Z"))).toBe(
      "mochero-partida-abcdefgh-2026-12-15.json",
    );
  });
});
