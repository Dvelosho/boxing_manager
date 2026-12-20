import { beforeEach, describe, expect, it } from "vitest";
import {
  markQuickBattleWatched,
  quickBattleShouldResumeFight,
  quickBattleWasWatched,
} from "../src/lib/quickBattleWatch";

describe("batalla rápida ya vista", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it("el lobby reabre la pelea solo mientras no se terminó de ver", () => {
    expect(quickBattleShouldResumeFight("fight", "qb-1")).toBe(true);
    markQuickBattleWatched("qb-1");
    expect(quickBattleWasWatched("qb-1")).toBe(true);
    expect(quickBattleShouldResumeFight("fight", "qb-1")).toBe(false);
    expect(quickBattleShouldResumeFight("prep", "qb-1")).toBe(false);
  });
});
