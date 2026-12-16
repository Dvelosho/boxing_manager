import { describe, expect, it } from "vitest";
import { socialConfig } from "@boxing-manager/sim-core/social";
import { SERVER_TIMEZONE } from "@boxing-manager/sim-core/serverTime";
import {
  applyLikeToPublicGym,
  dayKeyForLike,
  likeFameLimits,
  likeTargetPath,
  validateLikeGymIds,
} from "../src/lib/likeGymLogic.js";

describe("likeGymLogic", () => {
  it("valida ids y bloquea self / NPC", () => {
    expect(
      validateLikeGymIds({ fromGymId: "a", toGymId: "a" }),
    ).toMatch(/propio/);
    expect(
      validateLikeGymIds({ fromGymId: "a", toGymId: "npc-social-01" }),
    ).toMatch(/reales/);
    expect(
      validateLikeGymIds({ fromGymId: "npc-social-00", toGymId: "b" }),
    ).toMatch(/reales/);
    expect(validateLikeGymIds({ fromGymId: "gym-a", toGymId: "gym-b" })).toBeNull();
  });

  it("arma la ruta likes/{day}/byGym/{from}/targets/{to}", () => {
    expect(likeTargetPath("2026-12-15", "g1", "g2")).toBe(
      "likes/2026-12-15/byGym/g1/targets/g2",
    );
  });

  it("usa America/Santiago para dayKey", () => {
    expect(SERVER_TIMEZONE).toBe("America/Santiago");
    // Fixed UTC instant → calendar day in Chile (UTC-3 in December).
    const key = dayKeyForLike(new Date("2026-12-15T06:30:00.000Z"));
    expect(key).toBe("2026-12-15");
  });

  it("acredita fama con tope diario (servidor)", () => {
    const { famePerLike, dailyFameCap } = likeFameLimits();
    expect(famePerLike).toBe(socialConfig.likes.famePerLike);
    expect(dailyFameCap).toBe(socialConfig.likes.dailyFameCap);

    const first = applyLikeToPublicGym({
      dayKey: "2026-12-15",
      fame: 0,
      likesTotal: 0,
    });
    expect(first.fameGranted).toBe(famePerLike);
    expect(first.likesTotal).toBe(1);

    let fame = first.fame;
    let likesTotal = first.likesTotal;
    let likeFameToday = first.likeFameToday;
    for (let i = 0; i < dailyFameCap + 2; i++) {
      const next = applyLikeToPublicGym({
        dayKey: "2026-12-15",
        fame,
        likesTotal,
        likeFameDate: "2026-12-15",
        likeFameToday,
      });
      fame = next.fame;
      likesTotal = next.likesTotal;
      likeFameToday = next.likeFameToday;
    }
    expect(likeFameToday).toBe(dailyFameCap);
  });
});
