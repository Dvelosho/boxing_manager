/**
 * Marketing contracts: weekly fame buff to the gym or one boxer, renewals with
 * worse terms, and dismiss-anytime. Requires the marketing area to be active.
 */

import { z } from "zod";
import marketingJson from "../data/marketing.json" with { type: "json" };
import { addDays } from "./training.js";

const LevelSchema = z.object({
  level: z.number().int().positive(),
  label: z.string(),
  playable: z.boolean(),
  famePerWeek: z.number().nonnegative(),
  weeklyCost: z.number().int().nonnegative(),
  hireCost: z.number().int().nonnegative(),
  durationWeeks: z.number().int().positive(),
  renewalFamePerWeek: z.number().nonnegative(),
  renewalWeeklyCost: z.number().int().nonnegative(),
  renewalHireCost: z.number().int().nonnegative(),
});

const MarketingConfigSchema = z
  .object({
    version: z.string(),
    renewal: z.object({ noticeDays: z.number().int().positive() }),
    defaultDurationWeeks: z.number().int().positive(),
    levels: z.array(LevelSchema).min(1),
  })
  .superRefine((cfg, ctx) => {
    cfg.levels.forEach((l, i) => {
      if (l.level !== i + 1) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `marketing levels[${i}] debe ser el nivel ${i + 1}`,
        });
      }
    });
  });

export type MarketingConfig = z.infer<typeof MarketingConfigSchema>;
export type MarketingLevelDef = z.infer<typeof LevelSchema>;

export const marketingConfig: MarketingConfig =
  MarketingConfigSchema.parse(marketingJson);

export type MarketingTarget =
  | { kind: "gym" }
  | { kind: "boxer"; boxerId: string; boxerName: string };

export type MarketingContract = {
  id: string;
  level: number;
  label: string;
  target: MarketingTarget;
  famePerWeek: number;
  weeklyCost: number;
  hiredOn: string;
  expiresOn: string;
  renewalStatus?: "ofrecida" | "rechazada";
};

export type MarketingOffer = {
  id: string;
  kind: "nueva" | "renovacion";
  contractId?: string;
  level: number;
  label: string;
  target: MarketingTarget;
  famePerWeek: number;
  weeklyCost: number;
  hireCost: number;
  durationWeeks: number;
  arrivedOn: string;
  expiresOn: string;
  body: string;
};

export function listMarketingLevels(): MarketingLevelDef[] {
  return marketingConfig.levels;
}

export function playableMarketingLevels(): MarketingLevelDef[] {
  return marketingConfig.levels.filter((l) => l.playable);
}

export function getMarketingLevel(level: number): MarketingLevelDef | undefined {
  return marketingConfig.levels.find((l) => l.level === level);
}

export function marketingRenewalOpensOn(
  contract: Pick<MarketingContract, "expiresOn">,
): string {
  return addDays(contract.expiresOn, -(marketingConfig.renewal.noticeDays - 1));
}

export function buildMarketingHireOffer(args: {
  level: number;
  target: MarketingTarget;
  date: string;
}): MarketingOffer | null {
  const def = getMarketingLevel(args.level);
  if (!def || !def.playable) return null;
  const durationWeeks = def.durationWeeks;
  const targetLabel =
    args.target.kind === "gym" ? "el gym" : args.target.boxerName;
  return {
    id: `marketing:nueva:${args.level}:${args.target.kind}:${args.target.kind === "boxer" ? args.target.boxerId : "gym"}:${args.date}`,
    kind: "nueva",
    level: def.level,
    label: def.label,
    target: args.target,
    famePerWeek: def.famePerWeek,
    weeklyCost: def.weeklyCost,
    hireCost: def.hireCost,
    durationWeeks,
    arrivedOn: args.date,
    expiresOn: addDays(args.date, durationWeeks * 7),
    body: `Contrato ${def.label}: +${def.famePerWeek} fama/semana para ${targetLabel}. Costo de contratación ${def.hireCost} y ${def.weeklyCost}/semana durante ${durationWeeks} semanas.`,
  };
}

function renewalOffer(c: MarketingContract): MarketingOffer {
  const def = getMarketingLevel(c.level);
  const fame = def?.renewalFamePerWeek ?? Math.max(1, c.famePerWeek - 1);
  const weekly = def?.renewalWeeklyCost ?? Math.ceil(c.weeklyCost * 1.35);
  const hire = def?.renewalHireCost ?? Math.ceil((def?.hireCost ?? 200) * 1.4);
  const durationWeeks = def?.durationWeeks ?? marketingConfig.defaultDurationWeeks;
  const arrivedOn = marketingRenewalOpensOn(c);
  const targetLabel = c.target.kind === "gym" ? "el gym" : c.target.boxerName;
  return {
    id: `marketing:renovacion:${c.id}:${c.expiresOn}`,
    kind: "renovacion",
    contractId: c.id,
    level: c.level,
    label: c.label,
    target: c.target,
    famePerWeek: fame,
    weeklyCost: weekly,
    hireCost: hire,
    durationWeeks,
    arrivedOn: arrivedOn > c.hiredOn ? arrivedOn : c.hiredOn,
    expiresOn: c.expiresOn,
    body: `El contrato de marketing (${c.label}) para ${targetLabel} vence el ${c.expiresOn}. Para renovar piden peores condiciones: +${fame} fama/semana, ${weekly}/semana y ${hire} de firma.`,
  };
}

export type MarketingContractsUpdate = {
  contracts: MarketingContract[];
  ended: MarketingContract[];
  renewals: MarketingOffer[];
};

/** End expired contracts and queue renewal offers in the notice window. */
export function updateMarketingContracts(
  contracts: readonly MarketingContract[],
  date: string,
  rosterIds: ReadonlySet<string>,
): MarketingContractsUpdate {
  const next: MarketingContract[] = [];
  const ended: MarketingContract[] = [];
  const renewals: MarketingOffer[] = [];
  for (const c of contracts) {
    if (c.target.kind === "boxer" && !rosterIds.has(c.target.boxerId)) {
      ended.push(c);
      continue;
    }
    if (date > c.expiresOn) {
      ended.push(c);
      continue;
    }
    if (c.renewalStatus === undefined && date >= marketingRenewalOpensOn(c)) {
      renewals.push(renewalOffer(c));
      next.push({ ...c, renewalStatus: "ofrecida" });
    } else {
      next.push(c);
    }
  }
  return { contracts: next, ended, renewals };
}

export function acceptMarketingOffer(
  contracts: readonly MarketingContract[],
  offer: MarketingOffer,
  date: string,
): { ok: true; contracts: MarketingContract[]; contract: MarketingContract } | { ok: false; reason: string } {
  const def = getMarketingLevel(offer.level);
  if (!def) return { ok: false, reason: "Nivel de marketing desconocido" };
  if (offer.kind === "nueva") {
    const conflict = contracts.find(
      (c) =>
        (offer.target.kind === "gym" && c.target.kind === "gym") ||
        (offer.target.kind === "boxer" &&
          c.target.kind === "boxer" &&
          c.target.boxerId === offer.target.boxerId),
    );
    if (conflict) {
      return { ok: false, reason: "Ya hay un contrato de marketing sobre ese objetivo" };
    }
    const stableId = `mkt:${offer.level}:${offer.target.kind}:${offer.target.kind === "boxer" ? offer.target.boxerId : "gym"}:${date}`;
    if (contracts.some((c) => c.id === stableId)) {
      return { ok: false, reason: "Contrato de marketing ya existe" };
    }
    const contract: MarketingContract = {
      id: stableId,
      level: offer.level,
      label: offer.label,
      target: offer.target,
      famePerWeek: offer.famePerWeek,
      weeklyCost: offer.weeklyCost,
      hiredOn: date,
      expiresOn: addDays(date, offer.durationWeeks * 7),
    };
    return { ok: true, contracts: [...contracts, contract], contract };
  }
  const existing = contracts.find((c) => c.id === offer.contractId);
  if (!existing) return { ok: false, reason: "Contrato a renovar no encontrado" };
  const { renewalStatus: _ignored, ...rest } = existing;
  void _ignored;
  const renewed: MarketingContract = {
    ...rest,
    famePerWeek: offer.famePerWeek,
    weeklyCost: offer.weeklyCost,
    hiredOn: date,
    expiresOn: addDays(date, offer.durationWeeks * 7),
  };
  return {
    ok: true,
    contracts: contracts.map((c) => (c.id === existing.id ? renewed : c)),
    contract: renewed,
  };
}

export function declineMarketingOffer(
  contracts: readonly MarketingContract[],
  offer: MarketingOffer,
): MarketingContract[] {
  if (offer.kind !== "renovacion" || !offer.contractId) return [...contracts];
  return contracts.map((c) =>
    c.id === offer.contractId ? { ...c, renewalStatus: "rechazada" as const } : c,
  );
}

export function dismissMarketingContract(
  contracts: readonly MarketingContract[],
  contractId: string,
): MarketingContract[] {
  return contracts.filter((c) => c.id !== contractId);
}

/** Weekly fame from active marketing contracts (applied at week close). */
export function marketingFameWeek(
  contracts: readonly MarketingContract[],
  date: string,
): {
  gym: number;
  boxers: { boxerId: string; boxerName: string; amount: number }[];
  weeklyCost: number;
} {
  let gym = 0;
  const boxers: { boxerId: string; boxerName: string; amount: number }[] = [];
  let weeklyCost = 0;
  for (const c of contracts) {
    if (date > c.expiresOn) continue;
    weeklyCost += c.weeklyCost;
    if (c.target.kind === "gym") gym += c.famePerWeek;
    else boxers.push({ boxerId: c.target.boxerId, boxerName: c.target.boxerName, amount: c.famePerWeek });
  }
  return { gym, boxers, weeklyCost };
}
