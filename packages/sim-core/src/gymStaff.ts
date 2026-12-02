/**
 * Hiring and firing trainers, buying and upgrading facilities, and the
 * training bonuses they give. Builds on the gym's cash, level and popularity
 * (gym.ts); the catalogs and numbers live in staff.ts and its JSON files.
 *
 * Pure and deterministic: time only enters through game dates.
 */

import type { BonusSource } from "./bonuses.js";
import {
  AREA_STAFF_LABEL,
  AREA_STAFF_WAGE,
  gymConfig,
  purchaseBlock,
  shopBlockReason,
  spendCash,
  type AreaStaffRole,
  type GymState,
  type ShopBlock,
  type SpendResult,
} from "./gym.js";
import {
  accruedWage,
  facilityBonusSources,
  facilityBuildWeeks,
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
import { addDays, daysBetween } from "./training.js";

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

/** Pending construction job for a facility, if any. */
export function facilityConstruction(
  state: Pick<GymState, "construction">,
  id: string,
) {
  return state.construction.find(
    (j) => j.kind === "facility" && j.facilityId === id,
  );
}

const AREA_ID_BY_UNLOCK: Record<
  NonNullable<FacilityDef["unlocksHiring"]>,
  string
> = {
  kinesiologo: "kinesiologia",
  nutricionista: "nutricion",
  marketing: "marketing",
};

/** True when the area is owned and not waiting on its first activation. */
export function areaIsActive(
  state: Pick<GymState, "facilities" | "construction">,
  unlocks: NonNullable<FacilityDef["unlocksHiring"]>,
): boolean {
  const areaId = AREA_ID_BY_UNLOCK[unlocks];
  if ((state.facilities[areaId] ?? 0) < 1) return false;
  const pending = facilityConstruction(state, areaId);
  return !pending || pending.targetLevel > 1;
}

/** Null when the next level of a facility can be bought; otherwise why not. */
export function facilityBlock(state: GymState, id: string): ShopBlock | null {
  const def = getFacility(id);
  if (!def) return { kind: "maximo", item: "instalacion" };
  const pending = facilityConstruction(state, id);
  if (pending) return { kind: "en-obras", readyOn: pending.readyOn };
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
  const weeks = facilityBuildWeeks(def, next.level);
  const label = facilityDisplayName(def, next.level);
  const paid = spendCash(state, {
    kind: "compra",
    label: `${facilityLevel(state, id) === 0 ? "Compra" : "Mejora"}: ${label}${weeks > 0 ? " (en obras)" : ""}`,
    amount: next.price,
    date,
  });
  if (!paid.ok) return paid;
  if (weeks <= 0) {
    return {
      ok: true,
      state: {
        ...paid.state,
        facilities: { ...paid.state.facilities, [id]: next.level },
      },
    };
  }
  const readyOn = addDays(date, weeks * gymConfig.week.days);
  return {
    ok: true,
    state: {
      ...paid.state,
      construction: [
        ...paid.state.construction,
        {
          kind: "facility",
          facilityId: id,
          targetLevel: next.level,
          readyOn,
          label,
        },
      ],
    },
  };
}

/* ----------------------------- area staff ----------------------------- */

const AREA_BY_ROLE: Record<AreaStaffRole, string> = {
  kinesiologo: "kinesiologia",
  nutricionista: "nutricion",
};

export function areaStaffBlock(
  state: GymState,
  role: AreaStaffRole,
): ShopBlock | null {
  const areaId = AREA_BY_ROLE[role];
  const area = getFacility(areaId);
  if (!area) return { kind: "area-requerida", area: role };
  if ((state.facilities[areaId] ?? 0) < 1) {
    return { kind: "area-requerida", area: area.label };
  }
  const pending = facilityConstruction(state, areaId);
  if (pending && pending.targetLevel === 1) {
    return { kind: "en-obras", readyOn: pending.readyOn };
  }
  if (state.areaStaff.some((s) => s.role === role)) return { kind: "contratado" };
  return purchaseBlock(state, 0);
}

export function hireAreaStaff(
  state: GymState,
  role: AreaStaffRole,
  date: string,
): SpendResult {
  const block = areaStaffBlock(state, role);
  if (block) return { ok: false, reason: shopBlockReason(block) };
  return {
    ok: true,
    state: {
      ...state,
      areaStaff: [...state.areaStaff, { role, hiredOn: date, paidUntil: date }],
    },
  };
}

export function fireAreaStaff(state: GymState, role: AreaStaffRole, date: string): SpendResult {
  const hired = state.areaStaff.find((s) => s.role === role);
  if (!hired) return { ok: false, reason: `${AREA_STAFF_LABEL[role]} no está contratado` };
  const worked = Math.max(0, daysBetween(hired.paidUntil, date));
  const owed = Math.round((AREA_STAFF_WAGE[role] * worked) / gymConfig.week.days);
  return {
    ok: true,
    state: {
      ...state,
      areaStaff: state.areaStaff.filter((s) => s.role !== role),
      owedWages:
        owed > 0
          ? [
              ...state.owedWages,
              {
                boxerName: AREA_STAFF_LABEL[role],
                amount: owed,
                date,
              },
            ]
          : state.owedWages,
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
