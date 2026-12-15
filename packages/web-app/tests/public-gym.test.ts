import { describe, expect, it } from "vitest";
import { PLAYABLE_WEIGHT_CLASS } from "@boxing-manager/sim-core/playableWeight";
import type { ManagerBoxer, ManagerGym } from "../src/data/types";
import {
  buildPublicGymCosmetic,
  publicGymDocToProfile,
} from "../src/lib/publicGym";

const gym: ManagerGym = {
  id: "gym-1",
  name: "Gym Norte",
  city: "Santiago",
  country: "Chile",
  logoUrl: null,
  logo: {
    layers: [
      { sourceId: "a", imageUrl: null, scale: 1, color: "#112233" },
      { sourceId: "b", imageUrl: null, scale: 1, color: "#abcdef" },
      { sourceId: "c", imageUrl: null, scale: 1, color: "#000000" },
    ],
  },
  createdAt: "2026-01-01T00:00:00.000Z",
};

const boxers = [
  {
    id: "b1",
    name: "Ana",
    nickname: "",
    weightClass: PLAYABLE_WEIGHT_CLASS,
    popularity: 4,
    wins: 1,
    losses: 0,
    draws: 0,
    isRival: false,
  },
] as unknown as ManagerBoxer[];

describe("publicGym denorm", () => {
  it("arma cosméticos sin fame/likes y convierte a perfil social", () => {
    const cosmetic = buildPublicGymCosmetic({
      uid: "uid-1",
      gym,
      boxers,
      updatedAt: "2026-12-15T12:00:00.000Z",
    });
    expect(cosmetic.ownerUid).toBe("uid-1");
    expect(cosmetic.name).toBe("Gym Norte");
    expect(cosmetic.mark).toBe("G");
    expect(cosmetic.palette?.primary).toBe("#112233");
    expect(cosmetic.featuredBoxers).toHaveLength(1);
    expect(cosmetic.weightClassesPresent).toEqual([PLAYABLE_WEIGHT_CLASS]);
    expect(cosmetic.nameNormalized).toBe("gym norte");
    expect(cosmetic).not.toHaveProperty("fame");
    expect(cosmetic).not.toHaveProperty("likesTotal");

    const profile = publicGymDocToProfile("gym-1", {
      ...cosmetic,
      fame: 7,
      likesTotal: 3,
    });
    expect(profile.kind).toBe("player");
    expect(profile.fame).toBe(7);
    expect(profile.likesReceived).toBe(3);
    expect(profile.boxers[0]!.name).toBe("Ana");
  });
});
