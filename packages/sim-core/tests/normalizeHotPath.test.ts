import { describe, expect, it } from "vitest";
import {
  DEFAULT_REST_TICKS_BETWEEN_ROUNDS,
  DEFAULT_ROUND_PLAN_POSTURA,
  DEFAULT_TICK_DURATION_MS,
  DEFAULT_TICKS_PER_ROUND,
  MatchConfigSchema,
  RoundPlanSchema,
  matchConfigFromParts,
  normalizeRoundPlan,
} from "../src/types.js";

describe("normalizeRoundPlan", () => {
  it("matches RoundPlanSchema.parse for partial plans (no Zod in hot path)", () => {
    const partial = {
      guardia: "alta",
      slot1: "jab" as string | null,
      slot2: null as string | null,
      slot3: null as string | null,
    };
    expect(normalizeRoundPlan(partial)).toEqual(RoundPlanSchema.parse(partial));
  });

  it("freezes postura to orthodox and remaps legacy slot aliases", () => {
    const normalized = normalizeRoundPlan({
      postura: "southpaw",
      guardia: "philly_shell",
      slot1: "directo",
      slot2: "gancho",
      slot3: "jab",
      slot4: null,
      slot5: "esquiva",
      slot6: "guardia",
      slot7: null,
      combo: "jab_cross",
      tactica: "ofensiva",
    });
    expect(normalized.postura).toBe(DEFAULT_ROUND_PLAN_POSTURA);
    expect(normalized.slot1).toBe("cross");
    expect(normalized.slot2).toBe("hook");
    expect(normalized).toEqual(
      RoundPlanSchema.parse({
        postura: "southpaw",
        guardia: "philly_shell",
        slot1: "directo",
        slot2: "gancho",
        slot3: "jab",
        slot4: null,
        slot5: "esquiva",
        slot6: "guardia",
        slot7: null,
        combo: "jab_cross",
        tactica: "ofensiva",
      }),
    );
  });

  it("is idempotent on already-normalized plans", () => {
    const full = RoundPlanSchema.parse({
      postura: "southpaw",
      guardia: "philly_shell",
      slot1: "jab",
      slot2: "cross",
      slot3: "hook",
      slot4: "uppercut",
      slot5: "esquiva",
      slot6: "guardia",
      slot7: null,
      combo: "jab_cross",
      tactica: "ofensiva",
    });
    expect(normalizeRoundPlan(full)).toEqual(full);
  });
});

describe("matchConfigFromParts", () => {
  it("matches MatchConfigSchema.parse defaults for rounds+seed", () => {
    const input = { rounds: 3, seed: 42 };
    expect(matchConfigFromParts(input)).toEqual(MatchConfigSchema.parse(input));
    expect(matchConfigFromParts(input).ticksPerRound).toBe(DEFAULT_TICKS_PER_ROUND);
    expect(matchConfigFromParts(input).tickDurationMs).toBe(DEFAULT_TICK_DURATION_MS);
    expect(matchConfigFromParts(input).restTicksBetweenRounds).toBe(
      DEFAULT_REST_TICKS_BETWEEN_ROUNDS,
    );
  });
});
