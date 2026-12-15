import { describe, expect, it } from "vitest";
import type { ManagerSnapshot } from "../src/data/types";
import {
  isEmptyProgress,
  resolveSaveSources,
  SAVE_CONFLICT_THRESHOLD_MS,
} from "../src/lib/saveResolve";

function snap(
  partial: Partial<ManagerSnapshot> & Pick<ManagerSnapshot, "uid" | "updatedAt">,
): ManagerSnapshot {
  return {
    version: 1,
    gym: null,
    boxers: [],
    events: [],
    gameDate: "2026-01-01",
    ...partial,
  };
}

const gym = {
  id: "gym-1",
  name: "Ring Sur",
  city: "Santiago",
  country: "Chile",
  logoUrl: null,
  createdAt: "2026-01-01T00:00:00.000Z",
};

describe("resolveSaveSources", () => {
  it("marca vacío sin gym", () => {
    expect(isEmptyProgress(snap({ uid: "u1", updatedAt: "2026-01-01T00:00:00.000Z" }))).toBe(
      true,
    );
    expect(
      isEmptyProgress(
        snap({
          uid: "u1",
          updatedAt: "2026-01-01T00:00:00.000Z",
          gym,
        }),
      ),
    ).toBe(false);
  });

  it("solo local con gym → upload migratedFromLocal", () => {
    const local = snap({
      uid: "u1",
      updatedAt: "2026-01-01T12:00:00.000Z",
      gym,
    });
    const r = resolveSaveSources(local, null);
    expect(r.kind).toBe("pick");
    if (r.kind !== "pick") return;
    expect(r.snapshot).toBe(local);
    expect(r.upload).toBe(true);
    expect(r.migratedFromLocal).toBe(true);
  });

  it("solo cloud → usa cloud sin upload", () => {
    const local = snap({ uid: "u1", updatedAt: "2026-01-01T10:00:00.000Z" });
    const cloud = snap({
      uid: "u1",
      updatedAt: "2026-01-01T12:00:00.000Z",
      gym,
    });
    const r = resolveSaveSources(local, cloud);
    expect(r).toEqual({ kind: "pick", snapshot: cloud, upload: false });
  });

  it("ambos con progreso y Δ≥umbral → conflicto", () => {
    const t0 = Date.parse("2026-01-01T12:00:00.000Z");
    const local = snap({
      uid: "u1",
      updatedAt: new Date(t0).toISOString(),
      gym: { ...gym, name: "Local Gym" },
    });
    const cloud = snap({
      uid: "u1",
      updatedAt: new Date(t0 + SAVE_CONFLICT_THRESHOLD_MS).toISOString(),
      gym: { ...gym, name: "Cloud Gym" },
    });
    const r = resolveSaveSources(local, cloud);
    expect(r.kind).toBe("conflict");
    if (r.kind !== "conflict") return;
    expect(r.conflict.local.gym?.name).toBe("Local Gym");
    expect(r.conflict.cloud.gym?.name).toBe("Cloud Gym");
  });

  it("ambos con progreso y Δ corto → gana el más reciente", () => {
    const local = snap({
      uid: "u1",
      updatedAt: "2026-01-01T12:00:00.000Z",
      gym: { ...gym, name: "Local" },
    });
    const cloud = snap({
      uid: "u1",
      updatedAt: "2026-01-01T12:02:00.000Z",
      gym: { ...gym, name: "Cloud" },
    });
    const r = resolveSaveSources(local, cloud);
    expect(r).toEqual({ kind: "pick", snapshot: cloud, upload: false });
  });
});
