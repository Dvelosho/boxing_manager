/**
 * Firestore security rules suite (requires emulator).
 * Run: pnpm --filter @boxing-manager/functions test:rules
 */
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
} from "firebase/firestore";

const __dirname = dirname(fileURLToPath(import.meta.url));
const rulesPath = resolve(__dirname, "../../../../firestore.rules");

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "boxingmanager-9334e",
    firestore: {
      rules: readFileSync(rulesPath, "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

afterAll(async () => {
  await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

describe("firestore.rules foundation", () => {
  it("saves: only the owner can read/write", async () => {
    const owner = testEnv.authenticatedContext("uid-a");
    const other = testEnv.authenticatedContext("uid-b");
    const ownerDb = owner.firestore();
    const otherDb = other.firestore();

    await assertSucceeds(
      setDoc(doc(ownerDb, "saves/uid-a"), {
        version: 1,
        engineVersion: 5,
        blob: "{}",
        updatedAt: "2026-12-15T00:00:00.000Z",
      }),
    );
    await assertFails(
      setDoc(doc(otherDb, "saves/uid-a"), {
        version: 1,
        engineVersion: 5,
        blob: "{}",
      }),
    );
    await assertSucceeds(getDoc(doc(ownerDb, "saves/uid-a")));
    await assertFails(getDoc(doc(otherDb, "saves/uid-a")));
  });

  it("likes and dailyEvents: client cannot write", async () => {
    const user = testEnv.authenticatedContext("uid-a");
    const db = user.firestore();

    await assertFails(
      setDoc(doc(db, "likes/2026-12-15"), { seed: true }),
    );
    await assertFails(
      setDoc(doc(db, "likes/2026-12-15/byGym/g1/targets/g2"), {
        fromUid: "uid-a",
      }),
    );
    await assertFails(
      setDoc(doc(db, "dailyEvents/2026-12-15"), { status: "open" }),
    );
    await assertFails(
      setDoc(doc(db, "dailyEvents/2026-12-15/bands/welter_10"), {
        status: "open",
      }),
    );
  });

  it("gyms: owner cannot bump fame or likesTotal", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "gyms/gym-1"), {
        ownerUid: "uid-a",
        name: "Gym A",
        fame: 0,
        likesTotal: 0,
      });
    });

    const owner = testEnv.authenticatedContext("uid-a");
    const db = owner.firestore();

    await assertSucceeds(updateDoc(doc(db, "gyms/gym-1"), { name: "Gym A2" }));
    await assertSucceeds(
      updateDoc(doc(db, "gyms/gym-1"), {
        featuredBoxers: [
          {
            id: "b1",
            name: "Ana",
            nickname: "",
            weightClass: "welter",
            popularity: 3,
            wins: 1,
            losses: 0,
            draws: 0,
          },
        ],
        logoUrl: null,
      }),
    );
    await assertFails(updateDoc(doc(db, "gyms/gym-1"), { fame: 99 }));
    await assertFails(updateDoc(doc(db, "gyms/gym-1"), { likesTotal: 5 }));
    await assertFails(
      updateDoc(doc(db, "gyms/gym-1"), { likeFameToday: 9 }),
    );
  });

  it("meta/server: authenticated read, no client write", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "meta/server"), {
        engineVersionMin: 5,
        maintenance: false,
      });
    });

    const user = testEnv.authenticatedContext("uid-a");
    const anon = testEnv.unauthenticatedContext();
    const db = user.firestore();

    await assertSucceeds(getDoc(doc(db, "meta/server")));
    await assertFails(getDoc(doc(anon.firestore(), "meta/server")));
    await assertFails(
      setDoc(doc(db, "meta/server"), { engineVersionMin: 1 }),
    );
    await assertFails(deleteDoc(doc(db, "meta/server")));
  });

  it("reports: no client access", async () => {
    const user = testEnv.authenticatedContext("uid-a");
    const db = user.firestore();
    await assertFails(
      setDoc(doc(db, "reports/r1"), {
        reporterUid: "uid-a",
        targetGymId: "gym-1",
        reason: "spam",
      }),
    );
    await assertFails(getDoc(doc(db, "reports/r1")));
  });

  it("rateLimits: no client access", async () => {
    const user = testEnv.authenticatedContext("uid-a");
    const db = user.firestore();
    await assertFails(
      setDoc(doc(db, "rateLimits/uid-a/reports/2026-12-15"), { count: 1 }),
    );
    await assertFails(
      getDoc(doc(db, "rateLimits/uid-a/reports/2026-12-15")),
    );
  });

  it("rewards: owner can read, nobody can write", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "rewards/uid-a/items/r1"), {
        cash: 50,
        fame: 1,
        status: "pending",
      });
    });
    const owner = testEnv.authenticatedContext("uid-a");
    const other = testEnv.authenticatedContext("uid-b");
    await assertSucceeds(
      getDoc(doc(owner.firestore(), "rewards/uid-a/items/r1")),
    );
    await assertFails(getDoc(doc(other.firestore(), "rewards/uid-a/items/r1")));
    await assertFails(
      setDoc(doc(owner.firestore(), "rewards/uid-a/items/r2"), {
        cash: 1,
        status: "pending",
      }),
    );
  });

  it("quick battle: signed-in read queue, participants read battle, nobody writes", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), "quickBattleQueue/uid-a"), {
        uid: "uid-a",
        weightClass: "welter",
      });
      await setDoc(doc(ctx.firestore(), "quickBattles/qb-1"), {
        id: "qb-1",
        a: { uid: "uid-a" },
        b: { uid: "uid-b" },
      });
      await setDoc(doc(ctx.firestore(), "quickBattlePlayers/uid-a"), {
        battleId: "qb-1",
      });
    });
    const a = testEnv.authenticatedContext("uid-a");
    const c = testEnv.authenticatedContext("uid-c");
    await assertSucceeds(getDoc(doc(a.firestore(), "quickBattleQueue/uid-a")));
    await assertSucceeds(getDoc(doc(c.firestore(), "quickBattleQueue/uid-a")));
    await assertSucceeds(getDoc(doc(a.firestore(), "quickBattles/qb-1")));
    await assertFails(getDoc(doc(c.firestore(), "quickBattles/qb-1")));
    await assertSucceeds(getDoc(doc(a.firestore(), "quickBattlePlayers/uid-a")));
    await assertFails(getDoc(doc(c.firestore(), "quickBattlePlayers/uid-a")));
    await assertFails(
      setDoc(doc(a.firestore(), "quickBattleQueue/uid-a"), { uid: "uid-a" }),
    );
  });

  it("eventLobbies: signed-in fighters can post short chat", async () => {
    const user = testEnv.authenticatedContext("uid-a");
    const other = testEnv.authenticatedContext("uid-b");
    const anon = testEnv.unauthenticatedContext();
    const db = user.firestore();

    await assertSucceeds(
      addDoc(collection(db, "eventLobbies/lobby-1/messages"), {
        uid: "uid-a",
        name: "Ana",
        text: "Listo",
        createdAt: serverTimestamp(),
      }),
    );
    await assertFails(
      addDoc(collection(other.firestore(), "eventLobbies/lobby-1/messages"), {
        uid: "uid-a",
        name: "Ana",
        text: "spoof",
        createdAt: serverTimestamp(),
      }),
    );
    await assertFails(
      addDoc(collection(db, "eventLobbies/lobby-1/messages"), {
        uid: "uid-a",
        name: "Ana",
        text: "x".repeat(201),
        createdAt: serverTimestamp(),
      }),
    );
    await assertFails(
      getDoc(doc(anon.firestore(), "eventLobbies/lobby-1")),
    );
  });
});
