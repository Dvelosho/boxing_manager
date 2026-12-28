import { describe, expect, it } from "vitest";
import { estimateWinProbability } from "@boxing-manager/sim-core/winProbability";
import type { RoundPlan } from "@boxing-manager/sim-core/types";
import {
  counterTactic,
  losingTactic,
  tutorialContrastGuard,
  tutorialFight1PrepCopy,
  tutorialFight1RequiredPlan,
  tutorialFight1RequiredTactics,
  tutorialFight1RivalPlans,
  tutorialFight1StartingTactic,
  tutorialFight2PrepCopy,
  tutorialFight2StartingGuard,
  tutorialFight2RivalPlans,
  tutorialFight3PrepCopy,
  tutorialFight3RivalPlans,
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
    "pelea 1: la táctica que contrarresta sube la victoria estimada contra %s",
    (style) => {
      const rival = {
        skills,
        learnedGuards: ["alta"],
      };
      const rivalPlans = tutorialFight1RivalPlans(3, rival);
      const tactics = tutorialFight1RequiredTactics(3);
      const required = {
        "1": { tactica: tactics["1"], guardia: "alta" },
        "2": { tactica: tactics["2"], guardia: "alta" },
        "3": { tactica: tactics["3"], guardia: "alta" },
      };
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
      void style;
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

  it("el texto de la pelea 2 enseña la guardia y el plan que sube el %", () => {
    const copy = tutorialFight2PrepCopy({
      rivalStyle: "estilista",
      learnedGuards,
    });
    expect(copy.intro).toMatch(/cuenta la guardia/);
    expect(copy.intro).toMatch(/táctica ofensiva en los 3 rounds/);
    expect(copy.intro).toMatch(/táctica defensiva y guardia alta/);
    expect(copy.intro).toMatch(/sube el % de victoria/);
  });

  it.each(["estilista", "fajador", "contragolpeador", "presionador"] as const)(
    "pelea 2: el plan del mensaje sube el % contra %s",
    (style) => {
      const recommendedGuard = tutorialRecommendedGuard(style, learnedGuards);
      const contrastGuard =
        tutorialContrastGuard(style, learnedGuards, recommendedGuard) ??
        recommendedGuard;
      const rivalPlans = tutorialFight2RivalPlans(3, {
        skills,
        learnedGuards: ["alta"],
      });
      const recommended = estimate(
        playerPlans({
          "1": { tactica: "defensiva", guardia: recommendedGuard },
          "2": { tactica: "defensiva", guardia: recommendedGuard },
          "3": { tactica: "defensiva", guardia: recommendedGuard },
        }),
        rivalPlans,
        style,
      );
      const weak = estimate(
        playerPlans({
          "1": { tactica: losingTactic("ofensiva"), guardia: contrastGuard },
          "2": { tactica: losingTactic("ofensiva"), guardia: contrastGuard },
          "3": { tactica: losingTactic("ofensiva"), guardia: contrastGuard },
        }),
        rivalPlans,
        style,
      );
      expect(recommended).toBeGreaterThan(weak);
    },
  );

  it("pelea 3: el mensaje pide la táctica que le gana a la del rival", () => {
    const copy = tutorialFight3PrepCopy({
      rivalStyle: "fajador",
      learnedGuards,
      rounds: 3,
    });
    const rivalPlans = tutorialFight3RivalPlans(3);
    expect(rivalPlans["1"]?.tactica).toBe("defensiva");
    expect(counterTactic(rivalPlans["1"]?.tactica)).toBe("normal");
    expect(copy.intro).toMatch(/táctica defensiva/);
    expect(copy.intro).toMatch(/usa táctica normal/);
    expect(copy.intro).toMatch(/sube el % de victoria/);
    expect(copy.intro).not.toMatch(/táctica ofensiva en esos rounds/);

    const recommendedGuard = tutorialRecommendedGuard("fajador", learnedGuards);
    const recommended = estimate(
      playerPlans({
        "1": { tactica: "normal", guardia: recommendedGuard },
        "2": { tactica: "normal", guardia: recommendedGuard },
        "3": { tactica: "ofensiva", guardia: recommendedGuard },
      }),
      rivalPlans,
      "fajador",
    );
    const oldTip = estimate(
      playerPlans({
        "1": { tactica: "ofensiva", guardia: "alta" },
        "2": { tactica: "ofensiva", guardia: "alta" },
        "3": { tactica: "normal", guardia: "alta" },
      }),
      rivalPlans,
      "fajador",
    );
    expect(recommended).toBeGreaterThan(oldTip);
  });

  it("pelea 1: el mensaje dice que la pelea se decide por la táctica", () => {
    const copy = tutorialFight1PrepCopy({
      rivalStyle: "fajador",
      learnedGuards,
      rounds: 3,
    });
    expect(copy.intro).toMatch(/se decide por la táctica/);
    expect(copy.intro).toMatch(/sube el % de victoria/);
    expect(copy.intro).not.toMatch(/guardia/i);
    expect(tutorialFight1RequiredPlan("fajador", learnedGuards, 3)["1"]?.tactica).toBe(
      "defensiva",
    );
    expect(tutorialFight1StartingTactic(1)).toBe("normal");
    expect(tutorialFight1StartingTactic(2)).toBe("defensiva");
    expect(tutorialFight1StartingTactic(3)).toBe("ofensiva");
  });

  it("pelea 2: empieza con una guardia distinta a la recomendada", () => {
    expect(tutorialFight2StartingGuard("estilista", learnedGuards)).toBe(
      "philly_shell",
    );
    expect(tutorialFight2StartingGuard("estilista", learnedGuards)).not.toBe(
      tutorialRecommendedGuard("estilista", learnedGuards),
    );
  });
});
