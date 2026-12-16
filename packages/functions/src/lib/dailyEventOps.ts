/**
 * Firestore Admin operations for daily velada bands.
 */
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { ENGINE_VERSION } from "@boxing-manager/sim-core";
import {
  bandPath,
  closeDailyBand,
  dailyEventConfigOrThrow,
  dayKeyForDaily,
  entrantPath,
  fightPath,
  parseBandKey,
  rewardPath,
  rewardsForHumanEntrants,
  settleDailyBand,
  type DailyBandStatus,
  type DailyEntrantDoc,
  type DailyFighterSnapshot,
  type DailyFightDoc,
} from "./dailyEventLogic.js";

export async function listOpenBandIds(
  db: Firestore,
  dayKey: string,
): Promise<string[]> {
  const snap = await db.collection(`dailyEvents/${dayKey}/bands`).get();
  return snap.docs
    .filter((d) => (d.data().status as DailyBandStatus) === "open")
    .map((d) => d.id);
}

export async function listClosedBandIds(
  db: Firestore,
  dayKey: string,
): Promise<string[]> {
  const snap = await db.collection(`dailyEvents/${dayKey}/bands`).get();
  return snap.docs
    .filter((d) => {
      const status = d.data().status as DailyBandStatus;
      return status === "closed";
    })
    .map((d) => d.id);
}

export async function loadEntrants(
  db: Firestore,
  dayKey: string,
  bandKey: string,
): Promise<DailyEntrantDoc[]> {
  const snap = await db
    .collection(`${bandPath(dayKey, bandKey)}/entrants`)
    .get();
  return snap.docs.map((d) => d.data() as DailyEntrantDoc);
}

export async function closeBandInFirestore(
  db: Firestore,
  dayKey: string,
  bandKey: string,
): Promise<{ closed: boolean; reason?: string }> {
  const config = dailyEventConfigOrThrow();
  const bandRef = db.doc(bandPath(dayKey, bandKey));
  const bandSnap = await bandRef.get();
  if (!bandSnap.exists) return { closed: false, reason: "missing" };
  const data = bandSnap.data()!;
  if (data.status !== "open") return { closed: false, reason: "not-open" };

  const parsed = parseBandKey(bandKey);
  if (!parsed) return { closed: false, reason: "bad-band" };

  const entrants = await loadEntrants(db, dayKey, bandKey);
  if (entrants.length === 0) {
    await bandRef.set(
      {
        status: "settled",
        updatedAt: new Date().toISOString(),
        empty: true,
      },
      { merge: true },
    );
    return { closed: true };
  }

  const closed = closeDailyBand({
    dayKey,
    bandKey,
    valorBandMin:
      typeof data.valorBandMin === "number"
        ? data.valorBandMin
        : parsed.valorBandMin,
    valorBandMax:
      typeof data.valorBandMax === "number"
        ? data.valorBandMax
        : parsed.valorBandMin + (config.valorBandWidth ?? 10),
    entrants,
  });

  const batch = db.batch();
  batch.set(
    bandRef,
    {
      status: "closed" satisfies DailyBandStatus,
      matches: closed.tournament.matches,
      entrantsSummary: closed.tournament.entrants,
      npcFill: closed.npcSnapshots,
      bracketSeed: closed.tournament.id,
      engineVersion: ENGINE_VERSION,
      closedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      maxEntrants: config.maxEntrants,
    },
    { merge: true },
  );
  for (const fight of closed.fights) {
    batch.set(db.doc(fightPath(dayKey, bandKey, fight.matchId)), fight, {
      merge: true,
    });
  }
  await batch.commit();
  return { closed: true };
}

export async function settleBandInFirestore(
  db: Firestore,
  dayKey: string,
  bandKey: string,
): Promise<{ settled: boolean; reason?: string }> {
  const bandRef = db.doc(bandPath(dayKey, bandKey));
  const bandSnap = await bandRef.get();
  if (!bandSnap.exists) return { settled: false, reason: "missing" };
  const data = bandSnap.data()!;
  if (data.status === "settled") return { settled: false, reason: "already" };
  if (data.status !== "closed") return { settled: false, reason: "not-closed" };

  const entrants = await loadEntrants(db, dayKey, bandKey);
  const fightsSnap = await db
    .collection(`${bandPath(dayKey, bandKey)}/fights`)
    .get();
  const fights = fightsSnap.docs.map((d) => d.data() as DailyFightDoc);

  const fighterMap = new Map<string, DailyFighterSnapshot>();
  for (const e of entrants) fighterMap.set(e.boxerId, e.fighter);
  const npcFill = Array.isArray(data.npcFill)
    ? (data.npcFill as DailyFighterSnapshot[])
    : [];
  for (const n of npcFill) fighterMap.set(n.boxerId, n);

  const tournament = {
    id: `daily-${dayKey}-${bandKey}`,
    configId: dailyEventConfigOrThrow().id,
    status: "in_progress" as const,
    openedOn: dayKey,
    registrationDeadline: dayKey,
    entrants: Array.isArray(data.entrantsSummary)
      ? data.entrantsSummary
      : [
          ...entrants.map((e) => ({
            boxerId: e.boxerId,
            isNpc: false,
            enrolledOn: dayKey,
            feePaid: 0,
            status: "active" as const,
          })),
          ...npcFill.map((n) => ({
            boxerId: n.boxerId,
            isNpc: true,
            enrolledOn: dayKey,
            feePaid: 0,
            status: "active" as const,
          })),
        ],
    matches: Array.isArray(data.matches) ? data.matches : [],
    dayKey,
    valorBandMin: data.valorBandMin,
    valorBandMax: data.valorBandMax,
  };

  const settled = settleDailyBand({
    tournament,
    fights,
    fighterMap,
    dayKey,
  });

  const rewards = rewardsForHumanEntrants({
    dayKey,
    bandKey,
    tournament: settled.tournament,
    entrants,
  });

  const batch = db.batch();
  batch.set(
    bandRef,
    {
      status: "settled" satisfies DailyBandStatus,
      matches: settled.tournament.matches,
      entrantsSummary: settled.tournament.entrants,
      settledAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      engineVersion: ENGINE_VERSION,
    },
    { merge: true },
  );
  for (const fight of settled.fights) {
    batch.set(db.doc(fightPath(dayKey, bandKey, fight.matchId)), fight, {
      merge: true,
    });
  }
  await batch.commit();

  // Rewards: create once; never reset a claimed doc.
  for (const r of rewards) {
    const ref = db.doc(rewardPath(r.uid, r.rewardId));
    const existing = await ref.get();
    if (!existing.exists) {
      await ref.set(r.doc);
    }
  }

  return { settled: true };
}

export async function runCloseForDay(
  db: Firestore,
  dayKey: string = dayKeyForDaily(),
): Promise<{ dayKey: string; closed: string[] }> {
  const ids = await listOpenBandIds(db, dayKey);
  const closed: string[] = [];
  for (const bandKey of ids) {
    const res = await closeBandInFirestore(db, dayKey, bandKey);
    if (res.closed) closed.push(bandKey);
  }
  return { dayKey, closed };
}

export async function runSettleForDay(
  db: Firestore,
  dayKey: string = dayKeyForDaily(),
): Promise<{ dayKey: string; settled: string[] }> {
  const ids = await listClosedBandIds(db, dayKey);
  const settled: string[] = [];
  for (const bandKey of ids) {
    const res = await settleBandInFirestore(db, dayKey, bandKey);
    if (res.settled) settled.push(bandKey);
  }
  return { dayKey, settled };
}

export { bandPath, entrantPath, FieldValue };
