import {
  bodyConfig,
  classLimitKg,
  weightClassLabel,
  weightClasses,
} from "@boxing-manager/sim-core/body";
import type { WeighInResult, WeightLimit } from "@boxing-manager/sim-core/weighIn";
import { rivalsConfig } from "@boxing-manager/sim-core/rivals";
import { formatMoney } from "./economyLabels";
import type { ManagerBoxer } from "./types";

export { weightClassLabel };

export function formatKg(kg: number): string {
  return `${kg.toFixed(1).replace(".", ",")} kg`;
}

export function formatCm(cm: number): string {
  return `${Math.round(cm)} cm`;
}

/** "hasta 61 kg" or "sin límite" for the open class. */
export function classLimitText(classId: string): string {
  const limit = classLimitKg(classId);
  return limit === null ? "sin límite de peso" : `hasta ${limit} kg`;
}

export function weightClassOptions(): { id: string; label: string }[] {
  return weightClasses().map((c) => ({
    id: c.id,
    label: `${c.label} (${classLimitText(c.id)})`,
  }));
}

export function complexionOptions(): { id: string; label: string }[] {
  return bodyConfig.complexions.map((c) => ({ id: c.id, label: c.label }));
}

export function complexionLabel(id: string): string {
  return bodyConfig.complexions.find((c) => c.id === id)?.label ?? id;
}

/** Short UI blurb: complexion sets BMI → weight at a given height. */
export function complexionHelp(id: string): string {
  const c = bodyConfig.complexions.find((x) => x.id === id);
  if (!c) {
    return "La complexión fija el índice de masa y con la altura determina el peso.";
  }
  const [lo, hi] = c.bmi;
  return `${c.label}: IMC aprox. ${lo.toFixed(1).replace(".", ",")}–${hi
    .toFixed(1)
    .replace(".", ",")} kg/m². Con la altura define el peso de combate.`;
}

export function difficultyOptions(): { id: string; label: string }[] {
  return rivalsConfig.difficulties.map((d) => ({ id: d.id, label: d.label }));
}

export function difficultyLabel(id: string): string {
  return rivalsConfig.difficulties.find((d) => d.id === id)?.label ?? id;
}

/** One line for lists: "178 cm · alcance 182 cm · 60,5 kg". */
export function bodyLine(b: Pick<ManagerBoxer, "heightCm" | "reachCm" | "weightKg">): string {
  return `${formatCm(b.heightCm)} · alcance ${formatCm(b.reachCm)} · ${formatKg(b.weightKg)}`;
}

export function weighRuleLabel(rule: WeightLimit["rule"]): string {
  return rule === "strict"
    ? "Pesaje estricto: si te pasas no peleas y pierdes la inscripción"
    : "Pesaje con multa: si te pasas peleas, pagas una multa y empiezas con menos energía";
}

/** Result of a weigh-in as a sentence. */
export function weighInText(r: Pick<WeighInResult, "outcome" | "overKg" | "fine" | "energyPenalty" | "limitKg">): string {
  if (r.outcome === "ok") {
    return r.limitKg === null ? "Categoría abierta: sin límite de peso." : "Dentro del límite: puede pelear.";
  }
  const over = `${formatKg(r.overKg)} sobre el límite`;
  return r.outcome === "withdrawn"
    ? `${over}. No pelea y pierde la inscripción.`
    : `${over}. Multa de ${formatMoney(r.fine)} y empieza con ${Math.round(r.energyPenalty * 100)}% menos de energía.`;
}
