/**
 * Per-round fight tactics (RPS): ofensiva > normal > defensiva > ofensiva.
 * Absolute stance of the tactic also nudges damage / accuracy / mitigation
 * and AI slot scoring.
 */

import type { RNG } from "./rng.js";
import { chooseAiSlotPercents, withResolvedPercents } from "./slotPercents.js";
import type { RoundPlan } from "./types.js";

export const TACTIC_IDS = ["ofensiva", "normal", "defensiva"] as const;
export type TacticId = (typeof TACTIC_IDS)[number];

export type TacticRelation = "advantage" | "neutral" | "disadvantage";

export type TacticCombatMods = {
  damageMult: number;
  accuracyMult: number;
  /** Added to defender mitigation when receiving a punch (own tactic). */
  mitigationBonus: number;
  /** AI score nudge for offensive / defensive candidates. */
  offenseBias: number;
  defenseBias: number;
};

const BEATS: Record<TacticId, TacticId> = {
  ofensiva: "normal",
  normal: "defensiva",
  defensiva: "ofensiva",
};

const ABSOLUTE: Record<
  TacticId,
  Pick<
    TacticCombatMods,
    "damageMult" | "accuracyMult" | "mitigationBonus" | "offenseBias" | "defenseBias"
  >
> = {
  ofensiva: {
    damageMult: 1.04,
    accuracyMult: 1.02,
    mitigationBonus: -0.015,
    offenseBias: 0.28,
    defenseBias: -0.18,
  },
  normal: {
    damageMult: 1,
    accuracyMult: 1,
    mitigationBonus: 0,
    offenseBias: 0,
    defenseBias: 0,
  },
  defensiva: {
    damageMult: 0.97,
    accuracyMult: 0.99,
    mitigationBonus: 0.04,
    offenseBias: -0.18,
    defenseBias: 0.28,
  },
};

const RPS_ADV = { damageMult: 1.07, accuracyMult: 1.04 } as const;
const RPS_DIS = { damageMult: 0.93, accuracyMult: 0.96 } as const;

/** Style → weighted tactic pool for AI round picks. */
const STYLE_TACTIC_POOL: Record<string, readonly TacticId[]> = {
  fajador: ["ofensiva", "ofensiva", "normal", "ofensiva"],
  estilista: ["normal", "normal", "defensiva", "normal"],
  contragolpeador: ["defensiva", "defensiva", "normal", "defensiva"],
  presionador: ["ofensiva", "ofensiva", "normal", "ofensiva"],
  movil: ["defensiva", "normal", "defensiva", "normal"],
};

export function isTacticId(value: unknown): value is TacticId {
  return (
    value === "ofensiva" || value === "normal" || value === "defensiva"
  );
}

export function normalizeTactic(value: unknown): TacticId {
  return isTacticId(value) ? value : "normal";
}

export function tacticRelation(
  self: TacticId,
  rival: TacticId,
): TacticRelation {
  if (self === rival) return "neutral";
  if (BEATS[self] === rival) return "advantage";
  if (BEATS[rival] === self) return "disadvantage";
  return "neutral";
}

export function tacticCombatMods(
  self: TacticId,
  rival: TacticId,
): TacticCombatMods {
  const base = ABSOLUTE[self];
  const rel = tacticRelation(self, rival);
  let damageMult = base.damageMult;
  let accuracyMult = base.accuracyMult;
  if (rel === "advantage") {
    damageMult *= RPS_ADV.damageMult;
    accuracyMult *= RPS_ADV.accuracyMult;
  } else if (rel === "disadvantage") {
    damageMult *= RPS_DIS.damageMult;
    accuracyMult *= RPS_DIS.accuracyMult;
  }
  return {
    damageMult,
    accuracyMult,
    mitigationBonus: base.mitigationBonus,
    offenseBias: base.offenseBias,
    defenseBias: base.defenseBias,
  };
}

export function tacticLabel(id: TacticId): string {
  if (id === "ofensiva") return "Ofensiva";
  if (id === "defensiva") return "Defensiva";
  return "Normal";
}

export function tacticBlurb(id: TacticId): string {
  if (id === "ofensiva") return "Presión · gana a Normal";
  if (id === "defensiva") return "Cubre · gana a Ofensiva";
  return "Equilibrada · gana a Defensiva";
}

/**
 * Deterministic AI tactic for a round. Uses the injected RNG when provided;
 * otherwise a tiny LCG from style + round index (stable across reloads).
 */
export function chooseAiTactic(
  style: string,
  roundIndex0: number,
  rng?: RNG,
): TacticId {
  const pool = STYLE_TACTIC_POOL[style] ?? [
    "normal",
    "ofensiva",
    "defensiva",
    "normal",
  ];
  if (rng) {
    const idx = Math.floor(rng.next() * pool.length);
    return pool[Math.min(idx, pool.length - 1)] ?? "normal";
  }
  let h = (roundIndex0 + 1) * 2654435761;
  for (let i = 0; i < style.length; i++) {
    h = (h + style.charCodeAt(i) * (i + 17)) >>> 0;
  }
  return pool[h % pool.length] ?? "normal";
}

/** Attach / overwrite `tactica` on a plan (defaults to normal). */
export function withTactic(plan: RoundPlan, tactica: TacticId): RoundPlan {
  return { ...plan, tactica };
}

/** Assign AI tactics + slot percents to every round plan (rival defaults). */
export function assignAiTactics(
  plans: RoundPlan[],
  style: string,
  rng?: RNG,
): RoundPlan[] {
  return plans.map((plan, i) => {
    const tactica = chooseAiTactic(style, i, rng);
    const withTac = withTactic(plan, tactica);
    const pcts = chooseAiSlotPercents(
      withTac,
      style,
      tactica,
      i,
      plans.length,
      rng,
    );
    return withResolvedPercents({ ...withTac, ...pcts });
  });
}
