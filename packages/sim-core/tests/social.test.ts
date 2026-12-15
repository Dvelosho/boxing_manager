import { describe, expect, it } from "vitest";
import { PLAYABLE_WEIGHT_CLASS } from "../src/playableWeight.js";
import {
  accessibleSocialWeightClasses,
  canEnterSocialWeightClass,
  canLikeGym,
  creditPublicGymLikeFame,
  defaultSocialEventsPath,
  emptySocialState,
  featuredBoxers,
  fillSocialHubProfiles,
  getNpcGym,
  isNpcSocialGymId,
  likeGym,
  listNpcGyms,
  normalizeGymName,
  normalizeSocialState,
  npcGymProfiles,
  openSocialWeightClasses,
  playerSocialProfile,
  receivePlayerLike,
  socialConfig,
  socialEventsPath,
  socialKnownGymIds,
  syncNpcDailyLikes,
} from "../src/social.js";

const SEED = "uid:gym-test";
const D0 = "2026-06-01";
const D1 = "2026-06-02";

describe("social weight classes", () => {
  it("abre solo la categoría jugable cuando openWeightClasses está vacío", () => {
    expect(openSocialWeightClasses()).toEqual([PLAYABLE_WEIGHT_CLASS]);
  });

  it("solo deja entrar si hay un boxeador propio de esa categoría", () => {
    const roster = [
      { id: "b1", weightClass: PLAYABLE_WEIGHT_CLASS },
      { id: "r1", weightClass: "ligero", isRival: true },
    ];
    expect(canEnterSocialWeightClass(roster, PLAYABLE_WEIGHT_CLASS)).toBe(true);
    expect(canEnterSocialWeightClass(roster, "ligero")).toBe(false);
    expect(accessibleSocialWeightClasses(roster)).toEqual([PLAYABLE_WEIGHT_CLASS]);
    expect(accessibleSocialWeightClasses([])).toEqual([]);
  });

  it("arma la ruta de eventos por categoría", () => {
    expect(socialEventsPath("welter")).toBe("/social/categoria/welter/eventos");
    expect(
      defaultSocialEventsPath([{ id: "b1", weightClass: PLAYABLE_WEIGHT_CLASS }]),
    ).toBe(socialEventsPath(PLAYABLE_WEIGHT_CLASS));
  });
});

describe("npc gyms", () => {
  it("genera la misma lista con la misma semilla", () => {
    const a = listNpcGyms(SEED);
    const b = listNpcGyms(SEED);
    expect(a).toHaveLength(socialConfig.npcGyms.count);
    expect(a).toEqual(b);
    expect(a[0]!.kind).toBe("npc");
    expect(a[0]!.ownerPlayerId).toBeNull();
    expect(a[0]!.logo).not.toBeNull();
    expect(a[0]!.boxers.length).toBeGreaterThan(0);
  });

  it("cambia con otra semilla", () => {
    const a = listNpcGyms(SEED);
    const b = listNpcGyms("otro");
    expect(a.map((g) => g.boxers.map((x) => x.name).join())).not.toEqual(
      b.map((g) => g.boxers.map((x) => x.name).join()),
    );
  });

  it("aplica contadores de likes del estado", () => {
    const id = listNpcGyms(SEED)[0]!.id;
    const social = {
      ...emptySocialState(),
      npcLikesReceived: { [id]: 4 },
    };
    expect(npcGymProfiles(SEED, social)[0]!.likesReceived).toBe(4);
    expect(getNpcGym(SEED, id)?.name).toBe(listNpcGyms(SEED)[0]!.name);
  });
});

describe("likes", () => {
  it("migra saves sin social", () => {
    expect(normalizeSocialState(undefined)).toEqual(emptySocialState());
    expect(normalizeSocialState({ likesReceived: 3 }).likesReceived).toBe(3);
  });

  it("un like por gym por día y fama al recibir", () => {
    const playerId = "gym-player";
    const npcId = listNpcGyms(SEED)[0]!.id;
    const known = socialKnownGymIds(SEED, playerId);

    expect(
      canLikeGym({
        social: emptySocialState(),
        fromGymId: playerId,
        targetGymId: playerId,
        gameDate: D0,
        knownGymIds: known,
      })?.kind,
    ).toBe("self");

    const liked = likeGym({
      social: emptySocialState(),
      fromGymId: playerId,
      targetGymId: npcId,
      playerGymId: playerId,
      gameDate: D0,
      knownGymIds: known,
    });
    expect(liked.ok).toBe(true);
    if (!liked.ok) return;
    expect(liked.targetKind).toBe("npc");
    expect(liked.social.npcLikesReceived[npcId]).toBe(1);
    expect(liked.fameGranted).toBe(0);

    const again = likeGym({
      social: liked.social,
      fromGymId: playerId,
      targetGymId: npcId,
      playerGymId: playerId,
      gameDate: D0,
      knownGymIds: known,
    });
    expect(again.ok).toBe(false);

    const nextDay = likeGym({
      social: liked.social,
      fromGymId: playerId,
      targetGymId: npcId,
      playerGymId: playerId,
      gameDate: D1,
      knownGymIds: known,
    });
    expect(nextDay.ok).toBe(true);
    if (!nextDay.ok) return;
    expect(nextDay.social.npcLikesReceived[npcId]).toBe(2);
  });

  it("respeta el tope diario de fama por likes recibidos", () => {
    let social = emptySocialState();
    let totalFame = 0;
    const cap = socialConfig.likes.dailyFameCap;
    for (let i = 0; i < cap + 5; i++) {
      const res = receivePlayerLike(social, D0);
      social = res.social;
      totalFame += res.fameGranted;
    }
    expect(totalFame).toBe(cap);
    expect(social.likesReceived).toBe(cap + 5);
    expect(social.likeFameToday).toBe(cap);

    const next = receivePlayerLike(social, D1);
    expect(next.fameGranted).toBe(socialConfig.likes.famePerLike);
  });

  it("sincroniza likes NPC de forma determinista una vez al día", () => {
    const playerId = "gym-player";
    const a = syncNpcDailyLikes({
      social: emptySocialState(),
      seedKey: SEED,
      gameDate: D0,
      playerGymId: playerId,
    });
    const b = syncNpcDailyLikes({
      social: emptySocialState(),
      seedKey: SEED,
      gameDate: D0,
      playerGymId: playerId,
    });
    expect(a.social.npcLikesReceived).toEqual(b.social.npcLikesReceived);
    expect(a.playerLikesGained).toBe(b.playerLikesGained);

    const again = syncNpcDailyLikes({
      social: a.social,
      seedKey: SEED,
      gameDate: D0,
      playerGymId: playerId,
    });
    expect(again.playerLikesGained).toBe(0);
    expect(again.playerFameGained).toBe(0);
  });

  it("nunca otorga likes NPC → jugador (fama solo servidor)", () => {
    expect(socialConfig.npcDailyLikes.chanceToLikePlayer).toBe(0);
    const playerId = "gym-player";
    for (const day of [D0, D1, "2026-07-01", "2026-12-15"]) {
      const synced = syncNpcDailyLikes({
        social: emptySocialState(),
        seedKey: SEED + day,
        gameDate: day,
        playerGymId: playerId,
      });
      expect(synced.playerLikesGained).toBe(0);
      expect(synced.playerFameGained).toBe(0);
      expect(synced.social.likesReceived).toBe(0);
    }
  });
});

describe("hub fill + public fame", () => {
  it("rellena con NPC hasta el umbral y excluye el gym propio", () => {
    expect(socialConfig.npcSocialFill).toBe(true);
    expect(socialConfig.npcSocialFillTarget).toBe(12);
    const npcs = listNpcGyms(SEED);
    const real = [
      playerSocialProfile(
        {
          id: "real-1",
          name: "A",
          fame: 1,
          ownerPlayerId: "u1",
          boxers: [],
        },
        emptySocialState(),
      ),
      playerSocialProfile(
        {
          id: "mine",
          name: "Yo",
          fame: 2,
          ownerPlayerId: "me",
          boxers: [],
        },
        emptySocialState(),
      ),
    ];
    const filled = fillSocialHubProfiles({
      realGyms: real,
      npcGyms: npcs,
      excludeGymId: "mine",
    });
    expect(filled.every((g) => g.id !== "mine")).toBe(true);
    expect(filled[0]!.id).toBe("real-1");
    expect(filled).toHaveLength(socialConfig.npcSocialFillTarget);
    expect(filled.filter((g) => g.kind === "npc").length).toBe(
      socialConfig.npcSocialFillTarget - 1,
    );
  });

  it("identifica ids NPC y acredita fama pública con tope diario", () => {
    expect(isNpcSocialGymId("npc-social-00")).toBe(true);
    expect(isNpcSocialGymId("gym-abc")).toBe(false);
    expect(normalizeGymName("  Café  Norte ")).toBe("cafe norte");

    let state = {
      fame: 10,
      likesTotal: 0,
      likeFameDate: null as string | null,
      likeFameToday: 0,
    };
    const cap = socialConfig.likes.dailyFameCap;
    let granted = 0;
    for (let i = 0; i < cap + 3; i++) {
      const next = creditPublicGymLikeFame({
        dayKey: D0,
        ...state,
      });
      granted += next.fameGranted;
      state = {
        fame: next.fame,
        likesTotal: next.likesTotal,
        likeFameDate: next.likeFameDate,
        likeFameToday: next.likeFameToday,
      };
    }
    expect(granted).toBe(cap);
    expect(state.likesTotal).toBe(cap + 3);
  });
});

describe("profiles", () => {
  it("arma el perfil del gym jugador con boxeadores destacados", () => {
    const social = { ...emptySocialState(), likesReceived: 7 };
    const profile = playerSocialProfile(
      {
        id: "g1",
        name: "Mi Gym",
        fame: 12,
        ownerPlayerId: "uid-1",
        boxers: [
          {
            id: "b1",
            name: "Ana",
            nickname: "",
            weightClass: PLAYABLE_WEIGHT_CLASS,
            popularity: 5,
            wins: 1,
            losses: 0,
            draws: 0,
          },
          {
            id: "b2",
            name: "Ben",
            nickname: "Rayo",
            weightClass: PLAYABLE_WEIGHT_CLASS,
            popularity: 20,
            wins: 4,
            losses: 1,
            draws: 0,
          },
        ],
      },
      social,
    );
    expect(profile.kind).toBe("player");
    expect(profile.ownerPlayerId).toBe("uid-1");
    expect(profile.likesReceived).toBe(7);
    expect(profile.boxers[0]!.name).toBe("Ben");
    expect(featuredBoxers(profile.boxers, 1)[0]!.id).toBe("b2");
  });
});
