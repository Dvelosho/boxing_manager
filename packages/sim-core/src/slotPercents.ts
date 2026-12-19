/**
 * Per-round offensive / defensive slot percentages (ENGINE_VERSION 4).
 * Offense slots sum to 100; defense slots sum to 100 independently.
 * Legacy plans without pct fields → equal share among filled slots.
 */

import { actionPreview } from "./actionPreview.js";
import type { RNG } from "./rng.js";
import {
  DEFENSE_SLOT_COUNT,
  DEFENSE_SLOT_KEYS,
  OFFENSE_SLOT_COUNT,
  OFFENSE_SLOT_KEYS,
  type RoundPlan,
  type RoundPlanSlotKey,
  type TacticId,
} from "./types.js";

function asTactic(value: TacticId | string | undefined): TacticId {
  return value === "ofensiva" || value === "defensiva" || value === "normal"
    ? value
    : "normal";
}

export const OFFENSE_PCT_KEYS = [
  "pct1",
  "pct2",
  "pct3",
  "pct4",
] as const satisfies readonly (keyof RoundPlan)[];

export const DEFENSE_PCT_KEYS = [
  "pct5",
  "pct6",
] as const satisfies readonly (keyof RoundPlan)[];

export type OffensePctKey = (typeof OFFENSE_PCT_KEYS)[number];
export type DefensePctKey = (typeof DEFENSE_PCT_KEYS)[number];
export type SlotPctKey = OffensePctKey | DefensePctKey;

export type SlotPctGroup = "offense" | "defense";

export type SlotPctPreset = "equilibrado" | "mas_dano" | "economico";

const PCT_BY_SLOT: Record<
  (typeof OFFENSE_SLOT_KEYS)[number] | (typeof DEFENSE_SLOT_KEYS)[number],
  SlotPctKey
> = {
  slot1: "pct1",
  slot2: "pct2",
  slot3: "pct3",
  slot4: "pct4",
  slot5: "pct5",
  slot6: "pct6",
};

export function pctKeyForSlot(slot: RoundPlanSlotKey): SlotPctKey | null {
  if (slot === "slot7") return null;
  return PCT_BY_SLOT[slot as keyof typeof PCT_BY_SLOT] ?? null;
}

export function slotKeyForPct(pct: SlotPctKey): RoundPlanSlotKey {
  const idx = (OFFENSE_PCT_KEYS as readonly string[]).indexOf(pct);
  if (idx >= 0) return OFFENSE_SLOT_KEYS[idx]!;
  const dIdx = (DEFENSE_PCT_KEYS as readonly string[]).indexOf(pct);
  return DEFENSE_SLOT_KEYS[dIdx]!;
}

function clampPct(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

/** A filled move slot cannot drop below this share. Empty slots stay at 0. */
export const MIN_FILLED_SLOT_PERCENT = 10;

/**
 * Raise every positive share to at least 10, then restore a sum of 100
 * without pushing a filled slot back under the floor. Zero slots stay 0.
 */
export function enforceFilledFloor(pcts: number[]): number[] {
  const next = pcts.map((v) => clampPct(v));
  const filled = next
    .map((v, i) => (v > 0 ? i : -1))
    .filter((i) => i >= 0);
  if (filled.length === 1) {
    const out = next.map(() => 0);
    out[filled[0]!] = 100;
    return out;
  }
  if (filled.length === 0) return next;
  const maxOne = 100 - MIN_FILLED_SLOT_PERCENT * (filled.length - 1);
  for (const i of filled) {
    next[i] = Math.min(maxOne, Math.max(MIN_FILLED_SLOT_PERCENT, next[i]!));
  }
  let sum = filled.reduce((acc, i) => acc + next[i]!, 0);
  let guard = 0;
  while (sum > 100 && guard < 200) {
    const donor = filled
      .filter((i) => next[i]! > MIN_FILLED_SLOT_PERCENT)
      .sort((a, b) => next[b]! - next[a]!)[0];
    if (donor == null) break;
    next[donor] = next[donor]! - 1;
    sum -= 1;
    guard += 1;
  }
  guard = 0;
  while (sum < 100 && guard < 200) {
    const receiver = filled
      .filter((i) => next[i]! < maxOne)
      .sort((a, b) => next[a]! - next[b]!)[0];
    if (receiver == null) break;
    next[receiver] = next[receiver]! + 1;
    sum += 1;
    guard += 1;
  }
  return next;
}

/** Split 100 into n nearly-equal integers (first leftovers get +1). */
export function equalPercents(n: number): number[] {
  const count = Math.max(0, Math.floor(n));
  if (count === 0) return [];
  const base = Math.floor(100 / count);
  const rem = 100 - base * count;
  return Array.from({ length: count }, (_, i) => base + (i < rem ? 1 : 0));
}

/**
 * Equal share among filled slots of a group. Empty group → equal among all
 * slots in the group (so UI sliders still sum to 100).
 */
export function equalPercentsForSlots(
  actionIds: Array<string | null | undefined>,
  slotCount: number,
): number[] {
  const filledIdx: number[] = [];
  for (let i = 0; i < slotCount; i++) {
    const id = actionIds[i];
    if (id && id !== "adaptativo") filledIdx.push(i);
  }
  const targets = filledIdx.length > 0 ? filledIdx : Array.from(
    { length: slotCount },
    (_, i) => i,
  );
  const shares = equalPercents(targets.length);
  const out = Array.from({ length: slotCount }, () => 0);
  targets.forEach((slotIdx, i) => {
    out[slotIdx] = shares[i] ?? 0;
  });
  return out;
}

function readRawPct(
  plan: RoundPlan,
  key: SlotPctKey,
): number | undefined {
  const v = plan[key];
  return typeof v === "number" && Number.isFinite(v) ? v : undefined;
}

function groupHasAnyPct(plan: RoundPlan, keys: readonly SlotPctKey[]): boolean {
  return keys.some((k) => readRawPct(plan, k) !== undefined);
}

function filledAction(id: string | null | undefined): boolean {
  return Boolean(id && id !== "adaptativo");
}

/** Empty slots stay 0. Every filled slot starts at least at the 10% floor. */
function floorFilledActions(
  pcts: number[],
  actions: Array<string | null | undefined>,
): number[] {
  const seeded = pcts.map((v, i) =>
    filledAction(actions[i]) ? Math.max(clampPct(v), 1) : 0,
  );
  return enforceFilledFloor(seeded);
}

/** Resolved offense percents (length 4), always sum to 100. */
export function resolveOffensePercents(plan: RoundPlan): number[] {
  const actions = OFFENSE_SLOT_KEYS.map((k) => plan[k]);
  if (!groupHasAnyPct(plan, OFFENSE_PCT_KEYS)) {
    return floorFilledActions(
      equalPercentsForSlots(actions, OFFENSE_SLOT_COUNT),
      actions,
    );
  }
  const raw = OFFENSE_PCT_KEYS.map((k) => clampPct(readRawPct(plan, k) ?? 0));
  return floorFilledActions(normalizeTo100(raw), actions);
}

/** Resolved defense percents (length 2), always sum to 100. */
export function resolveDefensePercents(plan: RoundPlan): number[] {
  const actions = DEFENSE_SLOT_KEYS.map((k) => plan[k]);
  if (!groupHasAnyPct(plan, DEFENSE_PCT_KEYS)) {
    return floorFilledActions(
      equalPercentsForSlots(actions, DEFENSE_SLOT_COUNT),
      actions,
    );
  }
  const raw = DEFENSE_PCT_KEYS.map((k) => clampPct(readRawPct(plan, k) ?? 0));
  return floorFilledActions(normalizeTo100(raw), actions);
}

/** Force integer weights to sum exactly to 100 (largest remainder). */
export function normalizeTo100(weights: number[]): number[] {
  const n = weights.length;
  if (n === 0) return [];
  const clamped = weights.map((w) => Math.max(0, w));
  const sum = clamped.reduce((a, b) => a + b, 0);
  if (sum <= 0) return equalPercents(n);
  const exact = clamped.map((w) => (w / sum) * 100);
  const floors = exact.map((w) => Math.floor(w));
  let rem = 100 - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((w, i) => ({ i, frac: w - Math.floor(w) }))
    .sort((a, b) => b.frac - a.frac);
  const out = [...floors];
  for (let k = 0; k < rem; k++) {
    const idx = order[k % order.length]!.i;
    out[idx] = (out[idx] ?? 0) + 1;
  }
  return out;
}

/**
 * After the user moves one slider to `nextValue`, rebalance the rest of the
 * group proportionally so the group still sums to 100.
 */
export function rebalancePercents(
  current: number[],
  changedIndex: number,
  nextValue: number,
): number[] {
  const n = current.length;
  if (n === 0) return [];
  if (n === 1) return [100];
  if (changedIndex < 0 || changedIndex >= n) return normalizeTo100(current);
  const filledCount = current.filter((v) => (v ?? 0) > 0).length;
  const maxOne =
    filledCount <= 1
      ? 100
      : 100 - MIN_FILLED_SLOT_PERCENT * (filledCount - 1);
  const minOne = filledCount <= 1 ? 100 : MIN_FILLED_SLOT_PERCENT;
  const locked = Math.max(minOne, Math.min(maxOne, clampPct(nextValue)));
  const remaining = Math.max(0, 100 - locked);
  const out = Array.from({ length: n }, () => 0);
  out[changedIndex] = locked;
  if (remaining === 0) return enforceFilledFloor(out);

  const otherIdxs = Array.from({ length: n }, (_, i) => i).filter(
    (i) => i !== changedIndex && (current[i] ?? 0) > 0,
  );
  const otherWeights = otherIdxs.map((i) => Math.max(0, current[i] ?? 0));
  const scaled = normalizeGroupTo(otherWeights, remaining);
  otherIdxs.forEach((i, j) => {
    out[i] = scaled[j]!;
  });
  return enforceFilledFloor(out);
}

/** Normalize positive weights so they sum to `target` (integers). */
function normalizeGroupTo(weights: number[], target: number): number[] {
  const n = weights.length;
  if (n === 0) return [];
  if (target <= 0) return Array.from({ length: n }, () => 0);
  const clamped = weights.map((w) => Math.max(0, w));
  const sum = clamped.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    const base = Math.floor(target / n);
    const rem = target - base * n;
    return Array.from({ length: n }, (_, i) => base + (i < rem ? 1 : 0));
  }
  const exact = clamped.map((w) => (w / sum) * target);
  const floors = exact.map((w) => Math.floor(w));
  let rem = target - floors.reduce((a, b) => a + b, 0);
  const order = exact
    .map((w, i) => ({ i, frac: w - Math.floor(w) }))
    .sort((a, b) => b.frac - a.frac);
  const out = [...floors];
  for (let k = 0; k < rem; k++) {
    const idx = order[k % order.length]!.i;
    out[idx] = (out[idx] ?? 0) + 1;
  }
  return out;
}

/** Patch plan with resolved equal percents when missing (migration). */
export function withResolvedPercents(plan: RoundPlan): RoundPlan {
  const offense = resolveOffensePercents(plan);
  const defense = resolveDefensePercents(plan);
  return {
    ...plan,
    pct1: offense[0] ?? 25,
    pct2: offense[1] ?? 25,
    pct3: offense[2] ?? 25,
    pct4: offense[3] ?? 25,
    pct5: defense[0] ?? 50,
    pct6: defense[1] ?? 50,
  };
}

/** Copy only percent fields from `from` onto `to`. */
export function copyPercents(from: RoundPlan, to: RoundPlan): RoundPlan {
  const src = withResolvedPercents(from);
  return {
    ...to,
    pct1: src.pct1,
    pct2: src.pct2,
    pct3: src.pct3,
    pct4: src.pct4,
    pct5: src.pct5,
    pct6: src.pct6,
  };
}

export type RoundEnergySummary = {
  expectedDamage: number;
  expectedEnergy: number;
  offenseEnergy: number;
  defenseEnergy: number;
};

/** Expected damage / energy from catalog previews weighted by percents. */
export function summarizeRoundPercents(plan: RoundPlan): RoundEnergySummary {
  const offPct = resolveOffensePercents(plan);
  const defPct = resolveDefensePercents(plan);
  let expectedDamage = 0;
  let offenseEnergy = 0;
  let defenseEnergy = 0;
  OFFENSE_SLOT_KEYS.forEach((key, i) => {
    const id = plan[key];
    if (!id || id === "adaptativo") return;
    const preview = actionPreview(id);
    if (!preview) return;
    const w = (offPct[i] ?? 0) / 100;
    expectedDamage += (preview.damage ?? 0) * w;
    offenseEnergy += preview.energy * w;
  });
  DEFENSE_SLOT_KEYS.forEach((key, i) => {
    const id = plan[key];
    if (!id || id === "adaptativo") return;
    const preview = actionPreview(id);
    if (!preview) return;
    const w = (defPct[i] ?? 0) / 100;
    defenseEnergy += preview.energy * w;
  });
  return {
    expectedDamage: Math.round(expectedDamage * 10) / 10,
    expectedEnergy:
      Math.round((offenseEnergy + defenseEnergy) * 10) / 10,
    offenseEnergy: Math.round(offenseEnergy * 10) / 10,
    defenseEnergy: Math.round(defenseEnergy * 10) / 10,
  };
}

function scoreForPreset(
  actionId: string | null | undefined,
  preset: SlotPctPreset,
): number {
  if (!actionId || actionId === "adaptativo") return 0.01;
  const preview = actionPreview(actionId);
  if (!preview) return 0.01;
  if (preset === "mas_dano") {
    return Math.max(0.01, (preview.damage ?? 0) + 1);
  }
  if (preset === "economico") {
    // Prefer low energy; invert cost.
    return Math.max(0.01, 20 - preview.energy);
  }
  return 1;
}

/** Build percent patch for a preset on the current plan's filled slots. */
export function percentsForPreset(
  plan: RoundPlan,
  preset: SlotPctPreset,
): Pick<RoundPlan, SlotPctKey> {
  const offActions = OFFENSE_SLOT_KEYS.map((k) => plan[k]);
  const defActions = DEFENSE_SLOT_KEYS.map((k) => plan[k]);
  let offense: number[];
  let defense: number[];
  if (preset === "equilibrado") {
    offense = equalPercentsForSlots(offActions, OFFENSE_SLOT_COUNT);
    defense = equalPercentsForSlots(defActions, DEFENSE_SLOT_COUNT);
  } else {
    const offScores = offActions.map((id) => scoreForPreset(id, preset));
    const defScores = defActions.map((id) => scoreForPreset(id, preset));
    // Only weight filled slots; empty stay 0 then normalize among filled.
    const offFilledLocal = offActions.map((id) =>
      id && id !== "adaptativo" ? 1 : 0,
    );
    const defFilledLocal = defActions.map((id) =>
      id && id !== "adaptativo" ? 1 : 0,
    );
    const offWeighted = offScores.map((s, i) =>
      offFilledLocal[i] ? s : 0,
    );
    const defWeighted = defScores.map((s, i) =>
      defFilledLocal[i] ? s : 0,
    );
    offense =
      offWeighted.some((w) => w > 0)
        ? normalizeTo100(offWeighted)
        : equalPercents(OFFENSE_SLOT_COUNT);
    defense =
      defWeighted.some((w) => w > 0)
        ? normalizeTo100(defWeighted)
        : equalPercents(DEFENSE_SLOT_COUNT);
  }
  const offFilled = offActions.map((id) => (id && id !== "adaptativo" ? 1 : 0));
  const defFilled = defActions.map((id) => (id && id !== "adaptativo" ? 1 : 0));
  offense = enforceFilledFloor(
    offense.map((v, i) => (offFilled[i] ? Math.max(v, 1) : 0)),
  );
  defense = enforceFilledFloor(
    defense.map((v, i) => (defFilled[i] ? Math.max(v, 1) : 0)),
  );
  return {
    pct1: offense[0] ?? 25,
    pct2: offense[1] ?? 25,
    pct3: offense[2] ?? 25,
    pct4: offense[3] ?? 25,
    pct5: defense[0] ?? 50,
    pct6: defense[1] ?? 50,
  };
}

/**
 * AI slot percents coherent with tactic (and optional late-round economy bias).
 */
export function chooseAiSlotPercents(
  plan: RoundPlan,
  style: string,
  tactica: TacticId,
  roundIndex0: number,
  totalRounds: number,
  rng?: RNG,
): Pick<RoundPlan, SlotPctKey> {
  const tactic = asTactic(tactica);
  const late =
    totalRounds > 1 && roundIndex0 >= Math.floor(totalRounds * 0.6);
  let preset: SlotPctPreset = "equilibrado";
  if (tactic === "ofensiva") {
    preset = late ? "equilibrado" : "mas_dano";
  } else if (tactic === "defensiva") {
    preset = "economico";
  } else if (late || style === "movil" || style === "estilista") {
    preset = late ? "economico" : "equilibrado";
  } else if (style === "fajador" || style === "presionador") {
    preset = "mas_dano";
  }
  // Mild RNG jitter: occasionally flip preset for variety.
  if (rng && rng.next() < 0.15) {
    const pool: SlotPctPreset[] = ["equilibrado", "mas_dano", "economico"];
    preset = pool[Math.floor(rng.next() * pool.length)] ?? preset;
  }
  return percentsForPreset(plan, preset);
}

/** Weighted pick among indices; weights may be zero (skipped). */
export function weightedIndex(
  weights: readonly number[],
  roll: number,
): number {
  const positive = weights.map((w) => Math.max(0, w));
  const sum = positive.reduce((a, b) => a + b, 0);
  if (sum <= 0) {
    return Math.min(
      weights.length - 1,
      Math.max(0, Math.floor(roll * weights.length)),
    );
  }
  let cursor = roll * sum;
  for (let i = 0; i < positive.length; i++) {
    cursor -= positive[i]!;
    if (cursor < 0) return i;
  }
  return positive.length - 1;
}

export function offenseWeightsForPlan(plan: RoundPlan): number[] {
  return resolveOffensePercents(plan);
}

export function defenseWeightsForPlan(plan: RoundPlan): number[] {
  return resolveDefensePercents(plan);
}
