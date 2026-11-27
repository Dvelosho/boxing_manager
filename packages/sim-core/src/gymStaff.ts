/**
 * Hiring and firing trainers, buying and upgrading facilities, and the
 * training bonuses they give. Builds on the gym's cash, level and popularity
 * (gym.ts); the catalogs and numbers live in staff.ts and its JSON files.
 *
 * Pure and deterministic: time only enters through game dates.
 */

import type { BonusSource } from "./bonuses.js";
import {
  gymConfig,
  purchaseBlock,
  shopBlockReason,
  spendCash,
  type GymState,
  type ShopBlock,
  type SpendResult,
} from "./gym.js";
import {
  accruedWage,
  facilityBonusSources,
  facilityDisplayName,
  facilityMaxLevel,
  getFacility,
  getTrainer,
  listTrainers,
  trainerBonusSource,
  trainerSlots,
  type FacilityDef,
  type TrainerDef,
} from "./staff.js";

/* -------------------------------- trainers ---------------------------- */

export type TrainerStatus = "hired" | "available" | "locked";

export type TrainerEntry = {
  def: TrainerDef;
  status: TrainerStatus;
  /** Why it cannot be hired right now (null when it can). */
  block: ShopBlock | null;
};

function hiredDefs(state: Pick<GymState, "trainers">, except?: string): TrainerDef[] {
  return state.trainers
    .filter((t) => t.id !== except)
    .map((t) => getTrainer(t.id))
    .filter((t): t is TrainerDef => t !== undefined);
}

/**
 * Null when `id` can be hired; otherwise why not. `replacing` is a trainer
 * that would be fired first, so their slot and specialty count as free.
 */
export function hireBlock(
  state: GymState,
  id: string,
  replacing?: string,
): ShopBlock | null {
  const def = getTrainer(id);
  if (!def) return { kind: "contratado" };
  if (state.trainers.some((t) => t.id === id)) return { kind: "contratado" };
  if (state.popularity < def.minGymPopularity) {
    return {
      kind: "popularidad",
      needed: def.minGymPopularity,
      have: state.popularity,
    };
  }
  const debt = purchaseBlock(state, 0);
  if (debt) return debt;
  const others = hiredDefs(state, replacing);
  const slots = trainerSlots(state.level);
  if (def.kind === "general") {
    if (others.filter((t) => t.kind === "general").length >= slots.general) {
      return { kind: "cupo-entrenador", trainer: "general" };
    }
    return null;
  }
  const specifics = others.filter((t) => t.kind === "specific");
  if (specifics.length >= slots.specific) {
    return { kind: "cupo-entrenador", trainer: "specific" };
  }
  if (specifics.some((t) => t.specialty === def.specialty)) {
    return { kind: "especialidad" };
  }
  return null;
}

/** Every catalog trainer with its state for this gym, best tier last. */
export function trainerEntries(state: GymState): TrainerEntry[] {
  return listTrainers().map((def) => {
    if (state.trainers.some((t) => t.id === def.id)) {
      return { def, status: "hired", block: { kind: "contratado" } };
    }
    const block = hireBlock(state, def.id);
    const locked = block?.kind === "popularidad";
    return { def, status: locked ? "locked" : "available", block };
  });
}

/** Hired trainer that would be replaced by hiring `id` (same kind/specialty), if any. */
export function replaceableTrainer(state: GymState, id: string): string | null {
  const def = getTrainer(id);
  if (!def) return null;
  const same = hiredDefs(state).find((t) =>
    def.kind === "general"
      ? t.kind === "general"
      : t.kind === "specific" && t.specialty === def.specialty,
  );
  return same?.id ?? null;
}

export function hireTrainer(state: GymState, id: string, date: string): SpendResult {
  const block = hireBlock(state, id);
  if (block) return { ok: false, reason: shopBlockReason(block) };
  return {
    ok: true,
    state: {
      ...state,
      trainers: [...state.trainers, { id, hiredOn: date, paidUntil: date }],
    },
  };
}

/** Fire a trainer; the days already worked are charged at the next close. */
export function fireTrainer(state: GymState, id: string, date: string): SpendResult {
  const hired = state.trainers.find((t) => t.id === id);
  const def = getTrainer(id);
  if (!hired || !def) return { ok: false, reason: "Ese entrenador no está contratado" };
  const owed = accruedWage(hired, date, gymConfig.week.days);
  return {
    ok: true,
    state: {
      ...state,
      trainers: state.trainers.filter((t) => t.id !== id),
      owedWages:
        owed > 0
          ? [
              ...state.owedWages,
              { trainerId: id, boxerName: def.name, amount: owed, date },
            ]
          : state.owedWages,
    },
  };
}

/** Fire `fireId` and hire `hireId` in one step; nothing changes if the hire is not allowed. */
export function replaceTrainer(
  state: GymState,
  fireId: string,
  hireId: string,
  date: string,
): SpendResult {
  if (!state.trainers.some((t) => t.id === fireId)) {
    return { ok: false, reason: "Ese entrenador no está contratado" };
  }
  const block = hireBlock(state, hireId, fireId);
  if (block) return { ok: false, reason: shopBlockReason(block) };
  const fired = fireTrainer(state, fireId, date);
  if (!fired.ok) return fired;
  return hireTrainer(fired.state, hireId, date);
}

/* ------------------------------- facilities --------------------------- */

export function facilityLevel(state: Pick<GymState, "facilities">, id: string): number {
  return state.facilities[id] ?? 0;
}

/** Null when the next level of a facility can be bought; otherwise why not. */
export function facilityBlock(state: GymState, id: string): ShopBlock | null {
  const def = getFacility(id);
  if (!def) return { kind: "maximo", item: "instalacion" };
  const level = facilityLevel(state, id);
  if (level >= facilityMaxLevel(def)) return { kind: "maximo", item: "instalacion" };
  const next = def.levels[level]!;
  if (state.level < next.minGymLevel) {
    return { kind: "nivel-gym", needed: next.minGymLevel };
  }
  return purchaseBlock(state, next.price);
}

/** Next level of a facility (null at the maximum). */
export function nextFacilityLevel(
  state: Pick<GymState, "facilities">,
  def: FacilityDef,
) {
  return def.levels[facilityLevel(state, def.id)] ?? null;
}

/** Buy a facility (level 1) or upgrade it by one level. */
export function upgradeFacility(state: GymState, id: string, date: string): SpendResult {
  const def = getFacility(id);
  if (!def) return { ok: false, reason: "Instalación desconocida" };
  const block = facilityBlock(state, id);
  if (block) return { ok: false, reason: shopBlockReason(block) };
  const next = nextFacilityLevel(state, def)!;
  const paid = spendCash(state, {
    kind: "compra",
    label: `${facilityLevel(state, id) === 0 ? "Compra" : "Mejora"}: ${facilityDisplayName(def, next.level)}`,
    amount: next.price,
    date,
  });
  if (!paid.ok) return paid;
  return {
    ok: true,
    state: {
      ...paid.state,
      facilities: { ...paid.state.facilities, [id]: next.level },
    },
  };
}

/* --------------------------------- bonuses ---------------------------- */

/** Every trainer and facility giving a training bonus right now. */
export function trainingBonusSources(
  state: Pick<GymState, "trainers" | "facilities">,
): BonusSource[] {
  return [
    ...hiredDefs(state).map(trainerBonusSource),
    ...facilityBonusSources(state.facilities),
  ];
}
