import { describe, expect, it } from "vitest";
import { estimateWinProbability } from "@boxing-manager/sim-core/winProbability";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import {
  tutorialFight1RequiredPlan,
  tutorialFight1RivalPlans,
  tutorialFight2RivalPlans,
  tutorialRecommendedGuard,
} from "../src/data/tutorialFlow";

const skills = {
  jab: 30,
  cross: 30,
  hook: 30,
  uppercut: 30,
  esquiva: 30,
  footwork_out: 30,
};

const learnedGuards = ["alta", "philly_shell", "peek_a_boo", "cruzada"];

function playerPlans(
  required: Record<string, { tactica: RoundPlan["tactica"]; guardia: string }>,
): RoundPlan[] {
  return ["1", "2", "3"].map((round) => ({
    postura: "orthodox",
    guardia: required[round]!.guardia,
    tactica: required[round]!.tactica,
    slot1: "jab",
    slot2: "cross",
    slot3: "hook",
    slot4: "uppercut",
    slot5: "esquiva",
    slot6: null,
    slot7: null,
    combo: null,
    pct1: 25,
    pct2: 25,
    pct3: 25,
    pct4: 25,
  }));
}

function estimate(
  player: RoundPlan[],
  rivalPlans: Record<string, RoundPlan>,
  rivalStyle: string,
) {
  const fighter = {
    fuerza: 35,
    agilidad: 35,
    vitalidad: 35,
    skills,
  };
  return estimateWinProbability(
    { ...fighter, style: "", plans: player },
    {
      ...fighter,
      style: rivalStyle,
      plans: ["1", "2", "3"].map((round) => rivalPlans[round]!),
    },
  ).winPercent;
}

describe("tutorial fight recommendations", () => {
  it.each(["estilista", "fajador", "contragolpeador"] as const)(
    "pelea 1: seguir la recomendación sube la victoria estimada contra %s",
    (style) => {
      const rival = {
        skills,
        learnedGuards: ["alta"],
      };
      const rivalPlans = tutorialFight1RivalPlans(3, rival);
      const required = tutorialFight1RequiredPlan(style, learnedGuards, 3);
      const recommended = estimate(playerPlans(required), rivalPlans, style);
      const wrong = estimate(
        playerPlans({
          "1": { tactica: "ofensiva", guardia: "cruzada" },
          "2": { tactica: "defensiva", guardia: "cruzada" },
          "3": { tactica: "ofensiva", guardia: "cruzada" },
        }),
        rivalPlans,
        style,
      );
      expect(recommended).toBeGreaterThan(wrong);
      expect(recommended).toBeGreaterThan(50);
    },
  );

  it("pelea 2: defensiva y la guardia recomendada superan el plan contrario", () => {
    const style = "estilista";
    const guardia = tutorialRecommendedGuard(style, learnedGuards);
    const rivalPlans = tutorialFight2RivalPlans(3, {
      skills,
      learnedGuards: ["alta"],
    });
    const recommended = estimate(
      playerPlans({
        "1": { tactica: "defensiva", guardia },
        "2": { tactica: "defensiva", guardia },
        "3": { tactica: "defensiva", guardia },
      }),
      rivalPlans,
      style,
    );
    const wrong = estimate(
      playerPlans({
        "1": { tactica: "ofensiva", guardia: "philly_shell" },
        "2": { tactica: "ofensiva", guardia: "philly_shell" },
        "3": { tactica: "ofensiva", guardia: "philly_shell" },
      }),
      rivalPlans,
      style,
    );
    expect(guardia).toBe("alta");
    expect(recommended).toBeGreaterThan(wrong);
    expect(recommended).toBeGreaterThan(50);
  });
});
