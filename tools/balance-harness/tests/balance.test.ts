import { describe, expect, it } from "vitest";
import { createRng } from "@boxing-manager/sim-core";
import {
  allStylePairs,
  hashMatchSeeds,
  pairwiseWinrate,
  runBalanceTests,
  STYLES,
  type StyleId,
} from "../src/runBalanceTests.js";

describe("balance harness determinism", () => {
  it("100 seeds × 2 runs → identical hash", () => {
    const seedRng = createRng(0xded111);
    const seeds: number[] = [];
    for (let i = 0; i < 100; i++) {
      seeds.push((seedRng.next() * 0x100000000) >>> 0);
    }

    const a = hashMatchSeeds(seeds, "estilista", "fajador", 3);
    const b = hashMatchSeeds(seeds, "estilista", "fajador", 3);
    expect(a).toBe(b);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe("balance harness style balance", () => {
  it("no style has winrate > 60% against another", () => {
    // Directed cross-style sample (large enough for a soft balance gate)
    const report = runBalanceTests({
      totalSims: 3600, // ~400 per ordered pair across 9 pairs
      masterSeed: 0xba1a11ce,
      rounds: 3,
    });

    expect(report.totalSims).toBe(3600);
    expect(report.csvRows.length).toBe(allStylePairs().length);
    expect(report.csvRows[0]).toMatchObject({
      style1: expect.any(String),
      style2: expect.any(String),
      wins1: expect.any(Number),
      wins2: expect.any(Number),
      avgRound: expect.any(Number),
      avgActions: expect.any(Number),
      avgPrecision: expect.any(Number),
      avgDamage: expect.any(Number),
    });

    for (const a of STYLES) {
      for (const b of STYLES) {
        if (a === b) continue;
        const wr = pairwiseWinrate(report, a as StyleId, b as StyleId);
        expect(
          wr,
          `${a} vs ${b} winrate ${wr} should be ≤ 0.60`,
        ).toBeLessThanOrEqual(0.6);
      }
    }
  });
});
