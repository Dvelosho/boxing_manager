/**
 * Training fatigue of a stored boxer: close game days, add fight load and
 * project the fatigue a boxer will have on a future day of the calendar.
 */
import {
  clampFatigue,
  closeFatigueDay,
  fatigueConfig,
  fatigueBand,
  fatigueGainMult,
  fatigueStartEnergy,
  fightFatigueLoad,
  type FatigueBand,
  type RecoverySubject,
} from "@boxing-manager/sim-core/fatigue";
import { injuryBlocksTraining } from "@boxing-manager/sim-core/storyEvents";
import { addDays, ageBracket } from "@boxing-manager/sim-core/training";
import { scheduledOn } from "./trainingSchedule";
import type { DayLogEntry, ManagerBoxer, ScheduledTraining } from "./types";

export function boxerFatigue(b: Pick<ManagerBoxer, "fatigue">): number {
  return clampFatigue(b.fatigue);
}

export function recoverySubject(
  b: Pick<ManagerBoxer, "vitalidad" | "age">,
): RecoverySubject {
  return { vitalidad: b.vitalidad, ageBracketId: ageBracket(b.age).id };
}

/** Session types a boxer actually did on `date` (empty when idle / injured). */
export function dayLogSessionTypes(
  dayLog: readonly DayLogEntry[],
  date: string,
  boxerId: string,
): string[] {
  const entry = dayLog
    .find((d) => d.date === date)
    ?.training.find((t) => t.boxerId === boxerId);
  if (!entry || (entry.status ?? "trained") !== "trained") return [];
  return entry.sessionTypes ?? [];
}

/** The night after a day of `sessionTypes`: recover and date the fatigue on `nextDate`. */
export function closeBoxerFatigueDay(
  b: ManagerBoxer,
  sessionTypes: readonly string[],
  nextDate: string,
): ManagerBoxer {
  if (b.isRival) return b;
  const closed = closeFatigueDay(boxerFatigue(b), sessionTypes, recoverySubject(b));
  return {
    ...b,
    fatigue: closed.fatigue,
    fatigueDate: nextDate,
    restedOn: closed.rested ? nextDate : null,
  };
}

/**
 * Days that pass without training (calendar jumps): the first day keeps what
 * was done on it, the rest are idle.
 */
export function passFatigueDays(
  b: ManagerBoxer,
  fromDate: string,
  days: number,
  firstDayTypes: readonly string[] = [],
): ManagerBoxer {
  let out = b;
  for (let i = 0; i < days; i++) {
    out = closeBoxerFatigueDay(out, i === 0 ? firstDayTypes : [], addDays(fromDate, i + 1));
  }
  return out;
}

/** Fatigue a real fight leaves. */
export function withFightFatigue(
  b: ManagerBoxer,
  rounds: number,
  koLoss: boolean,
): ManagerBoxer {
  if (b.isRival) return b;
  return {
    ...b,
    fatigue: clampFatigue(boxerFatigue(b) + fightFatigueLoad(rounds, koLoss)),
    restedOn: null,
  };
}

export type FatigueProjection = {
  /** Fatigue when `date` starts (today: current value, today's sessions included). */
  fatigue: number;
  /** First session of `date` gets the rested bonus. */
  rested: boolean;
};

/**
 * Fatigue the boxer will have when `date` starts, assuming today's done
 * sessions, the training already scheduled in between and idle days for the
 * rest. Only an estimate: fights and injuries can change it.
 */
export function projectFatigue(
  b: ManagerBoxer,
  opts: {
    gameDate: string;
    date: string;
    dayLog: readonly DayLogEntry[];
    schedule: readonly ScheduledTraining[];
  },
): FatigueProjection {
  let fatigue = boxerFatigue(b);
  let rested = b.restedOn === opts.gameDate;
  let day = opts.gameDate;
  const subject = recoverySubject(b);
  for (let guard = 0; day < opts.date && guard < 60; guard++) {
    const types =
      day === opts.gameDate
        ? dayLogSessionTypes(opts.dayLog, day, b.id)
        : injuryBlocksTraining(b.injury, day)
          ? []
          : (scheduledOn(opts.schedule, b.id, day)?.sessions.map((s) => s.type) ?? []);
    const closed = closeFatigueDay(fatigue, types, subject);
    fatigue = closed.fatigue;
    rested = closed.rested;
    day = addDays(day, 1);
  }
  return { fatigue, rested };
}

export type FatigueSummary = {
  value: number;
  band: FatigueBand;
  /** Training gain multiplier right now. */
  gainMult: number;
  /** Share of his energy he would start a fight with. */
  startEnergy: number;
};

export function fatigueSummary(fatigue: number): FatigueSummary {
  const value = clampFatigue(fatigue);
  return {
    value,
    band: fatigueBand(value),
    gainMult: fatigueGainMult(value),
    startEnergy: fatigueStartEnergy(value),
  };
}

function percent1(p: number): string {
  return (Math.round(p * 1000) / 10).toString().replace(".", ",");
}

/**
 * Warning shown before training or scheduling a day: overtraining risk, a
 * tired start, or a day that leaves him in the injury zone. Null when fine.
 */
export function fatigueWarningText(
  start: number,
  after: number,
  maxInjuryChance: number,
): string | null {
  const { gain, injury } = fatigueConfig;
  const exhausted = fatigueBand(start).id === "agotado" ? "Está agotado. " : "";
  if (maxInjuryChance > 0) {
    return `${exhausted}Riesgo de lesión por sobreentrenamiento: hasta ${percent1(maxInjuryChance)} % por sesión. Programa un Descanso para recuperarse.`;
  }
  if (injury.enabled && after >= injury.from) {
    return `Terminará el día con fatiga ${Math.round(after)}: si sigue entrenando sin descansar, podría lesionarse.`;
  }
  if (start > gain.freeUntil) {
    return `Llega cansado (fatiga ${Math.round(start)}): el entrenamiento rinde ${multText(fatigueGainMult(start))}.`;
  }
  return null;
}

export function multText(mult: number): string {
  return `×${mult.toFixed(2).replace(".", ",")}`;
}
