/**
 * Story events of the manager career: the mafia loan on the first negative
 * cash balance, recruit offers (couple / funny / serious) and paid buffs that
 * boost training or food. Pure and deterministic; numbers live in
 * data/storyEvents.json. Time only enters through game dates.
 */

import { z } from "zod";
import storyJson from "../data/storyEvents.json" with { type: "json" };
import { BonusRuleSchema, type BonusRule, type BonusSource } from "./bonuses.js";
import { fightSeed } from "./bout.js";
import {
  addIncome,
  boxerSlots,
  canAddBoxer,
  spendCash,
  type GymState,
  type LedgerLine,
} from "./gym.js";
import {
  addMail,
  type Mailbox,
  type MafiaMail,
  type MafiaMailPayload,
  type MafiaPhase,
  type StoryBuffPayload,
  type StoryOfferMail,
  type StoryOfferPayload,
  type StoryRecruitPayload,
} from "./mail.js";
import { baseWeight, clampReach } from "./body.js";
import { createRng } from "./rng.js";
import { addDays, daysBetween } from "./training.js";

const PrimarySchema = z.enum(["fuerza", "agilidad", "vitalidad", "any"]);

const StoryEventDefSchema = z.object({
  id: z.string().min(1),
  tone: z.enum(["romance", "gracioso", "serio"]),
  kind: z.enum(["recruit", "buff"]),
  minGymSlots: z.number().int().positive(),
  minGymPopularity: z.number().nonnegative(),
  requireFreeSlot: z.boolean(),
  price: z.number().int().nonnegative(),
  durationDays: z.number().int().positive().optional(),
  excellentPrimary: PrimarySchema.optional(),
  sender: z.string().min(1),
  subject: z.string().min(1),
  body: z.string().min(1),
});

const NamePoolSchema = z.object({
  first: z.array(z.string()).min(1),
  last: z.array(z.string()).min(1),
  nicknames: z.array(z.string()).min(1),
});

const StoryConfigSchema = z.object({
  version: z.string(),
  mafia: z.object({
    cashBuffer: z.number().int().nonnegative(),
    firstMultiplier: z.number().positive(),
    secondMultiplier: z.number().positive(),
    firstDueDays: z.number().int().positive(),
    secondDueDays: z.number().int().positive(),
    injuryDays: z.object({
      leve: z.number().int().positive(),
      media: z.number().int().positive(),
      grave: z.number().int().positive(),
    }),
    rounds: z.object({
      lightMax: z.number().int().positive(),
      mediumMax: z.number().int().positive(),
      fightMax: z.number().int().positive(),
    }),
    mail: z.object({
      sender: z.string(),
      subject: z.string(),
      body: z.string(),
    }),
    escalationSubject: z.string(),
    escalationBody: z.string(),
  }),
  recruit: z.object({
    excellentStat: z.tuple([z.number(), z.number()]),
    otherStat: z.tuple([z.number(), z.number()]),
    age: z.tuple([z.number().int(), z.number().int()]),
    moves: z.array(z.string()).min(1),
    moveSkill: z.tuple([z.number(), z.number()]),
    moveCount: z.number().int().positive(),
    guards: z.array(z.string()).min(1),
    guardCount: z.number().int().positive(),
    defaultWeightClass: z.string(),
    styles: z.array(z.string()).min(1),
  }),
  events: z.array(StoryEventDefSchema).min(1),
  buffs: z.record(
    z.object({
      label: z.string(),
      rules: z.array(BonusRuleSchema),
      food: z
        .object({
          quality: z.enum(["basica", "buena", "premium"]).optional(),
          discountPct: z.number().min(0).max(1).optional(),
        })
        .optional(),
    }),
  ),
  names: z.record(NamePoolSchema),
});

export type StoryConfig = z.infer<typeof StoryConfigSchema>;
export type StoryEventDef = z.infer<typeof StoryEventDefSchema>;
export type PrimaryStat = "fuerza" | "agilidad" | "vitalidad";

export const storyConfig: StoryConfig = StoryConfigSchema.parse(storyJson);

export type InjurySeverity = "leve" | "media" | "grave";

export type BoxerInjury = {
  severity: InjurySeverity;
  /** First game date the boxer may train again. */
  untilDate: string;
  source: string;
};

export type MafiaLoan = {
  base: number;
  phase: MafiaPhase;
  amountDue: number;
  dueDate: string;
  startedOn: string;
  mailId: string;
};

export type {
  MafiaMail,
  MafiaMailPayload,
  MafiaPhase,
  StoryBuffPayload,
  StoryOfferMail,
  StoryOfferPayload,
  StoryRecruitPayload,
};

export type ActiveStoryBuff = {
  id: string;
  label: string;
  untilDate: string;
  rules: BonusRule[];
  food?: { quality?: "basica" | "buena" | "premium"; discountPct?: number };
};

export type StoryState = {
  mafiaStatus: "none" | "active" | "resolved" | "gameover";
  mafia?: MafiaLoan;
  /** Event ids already mailed (accepted, declined or expired). */
  offeredIds: string[];
  buffs: ActiveStoryBuff[];
  gameOverReason?: string;
};

export function emptyStoryState(): StoryState {
  return { mafiaStatus: "none", offeredIds: [], buffs: [] };
}

export function normalizeStoryState(
  raw: Partial<StoryState> | null | undefined,
): StoryState {
  if (!raw) return emptyStoryState();
  return {
    mafiaStatus: raw.mafiaStatus ?? "none",
    ...(raw.mafia ? { mafia: raw.mafia } : {}),
    offeredIds: [...(raw.offeredIds ?? [])],
    buffs: [...(raw.buffs ?? [])],
    ...(raw.gameOverReason ? { gameOverReason: raw.gameOverReason } : {}),
  };
}

export function getStoryEvent(id: string): StoryEventDef | undefined {
  return storyConfig.events.find((e) => e.id === id);
}

export function listStoryEvents(): StoryEventDef[] {
  return storyConfig.events;
}

export type StoryMail = MafiaMail | StoryOfferMail;

export type StoryRecruitSheet = {
  id: string;
  name: string;
  nickname: string;
  weightClass: string;
  age: number;
  heightCm: number;
  reachCm: number;
  weightKg: number;
  complexion: string;
  fuerza: number;
  agilidad: number;
  vitalidad: number;
  style: string;
  learnedGuards: string[];
  skills: Record<string, number>;
  excellentPrimary: PrimaryStat;
};

export type FoodPerk = {
  quality?: "basica" | "buena" | "premium";
  /** 1 = fully covered. */
  discountPct: number;
  label: string;
};

function intRange(rng: { next: () => number }, [lo, hi]: readonly [number, number]): number {
  const a = Math.min(lo, hi);
  const b = Math.max(lo, hi);
  return a + Math.floor(rng.next() * (b - a + 1));
}

function pick<T>(rng: { next: () => number }, list: readonly T[]): T {
  return list[Math.min(list.length - 1, Math.floor(rng.next() * list.length))]!;
}

function pickMany<T>(rng: { next: () => number }, list: readonly T[], n: number): T[] {
  const left = [...list];
  const out: T[] = [];
  const count = Math.min(n, left.length);
  for (let i = 0; i < count; i++) {
    const idx = Math.min(left.length - 1, Math.floor(rng.next() * left.length));
    out.push(left.splice(idx, 1)[0]!);
  }
  return out;
}

export function mafiaMailId(gymId: string, startedOn: string, phase: MafiaPhase): string {
  return `mafia:${gymId}:${startedOn}:${phase}`;
}

export function storyOfferMailId(gymId: string, eventId: string, date: string): string {
  return `historia:${gymId}:${eventId}:${date}`;
}

export function injuryBlocksTraining(
  injury: BoxerInjury | null | undefined,
  date: string,
): boolean {
  return Boolean(injury && date < injury.untilDate);
}

export function injurySeverityForRounds(rounds: number): InjurySeverity {
  const { lightMax, mediumMax } = storyConfig.mafia.rounds;
  if (rounds <= lightMax) return "leve";
  if (rounds <= mediumMax) return "media";
  return "grave";
}

export function mafiaRoundsLasted(input: {
  seedKey: string;
  startedOn: string;
  boxerId: string;
  vitalidad: number;
}): number {
  const seed = fightSeed("mafia", input.seedKey, `${input.startedOn}:${input.boxerId}`);
  const rng = createRng(seed);
  const { fightMax } = storyConfig.mafia.rounds;
  const span = Math.max(1, Math.min(fightMax, 2 + Math.floor(input.vitalidad / 12)));
  return 1 + Math.floor(rng.next() * span);
}

/* ---------------------------- mafia loan flow ------------------------- */

export type CashStoryInput = {
  story: StoryState;
  gymState: GymState;
  mailbox: Mailbox;
  gymId: string;
  date: string;
};

export type CashStoryResult = {
  story: StoryState;
  gymState: GymState;
  mailbox: Mailbox;
};

function loanAmount(base: number, phase: MafiaPhase): number {
  const m =
    phase === "cobro1"
      ? storyConfig.mafia.firstMultiplier
      : storyConfig.mafia.secondMultiplier;
  return Math.round(base * m);
}

function mafiaMail(
  gymId: string,
  date: string,
  loan: MafiaLoan,
  subject: string,
  body: string,
): MafiaMail {
  return {
    id: loan.mailId,
    gymId,
    date,
    read: false,
    kind: "mafia",
    sender: storyConfig.mafia.mail.sender,
    subject,
    status: "pendiente",
    payload: {
      phase: loan.phase,
      base: loan.base,
      amountDue: loan.amountDue,
      dueDate: loan.dueDate,
      body,
    },
  };
}

/** Start the loan, escalate the collection, or end the game on a new debt. */
export function syncCashStory(input: CashStoryInput): CashStoryResult {
  const { gymId, date } = input;
  let { story, gymState, mailbox } = input;

  if (story.mafiaStatus === "gameover") {
    return { story, gymState, mailbox };
  }

  if (gymState.cash < 0) {
    if (story.mafiaStatus === "none") {
      const debt = Math.abs(Math.floor(gymState.cash));
      const base = debt + storyConfig.mafia.cashBuffer;
      const phase: MafiaPhase = "cobro1";
      const amountDue = loanAmount(base, phase);
      const dueDate = addDays(date, storyConfig.mafia.firstDueDays);
      const mailId = mafiaMailId(gymId, date, phase);
      const loan: MafiaLoan = { base, phase, amountDue, dueDate, startedOn: date, mailId };
      gymState = addIncome(gymState, {
        kind: "prestamo",
        label: `Préstamo de ${storyConfig.mafia.mail.sender}`,
        amount: base,
        date,
      });
      story = { ...story, mafiaStatus: "active", mafia: loan };
      mailbox = addMail(mailbox, [
        mafiaMail(gymId, date, loan, storyConfig.mafia.mail.subject, storyConfig.mafia.mail.body),
      ]);
    } else if (story.mafiaStatus === "resolved") {
      story = {
        ...story,
        mafiaStatus: "gameover",
        gameOverReason:
          "La caja volvió a quedar en negativo después del préstamo mafioso. Fin de la partida.",
      };
      mailbox = addMail(mailbox, [
        {
          id: `mafia-gameover:${gymId}:${date}`,
          gymId,
          date,
          read: false,
          kind: "mafia",
          sender: storyConfig.mafia.mail.sender,
          subject: "Se acabó el juego",
          status: "gameover",
          payload: {
            phase: "cobro2",
            base: 0,
            amountDue: 0,
            dueDate: date,
            body: story.gameOverReason!,
          },
        } satisfies MafiaMail,
      ]);
    }
  }

  if (story.mafiaStatus === "active" && story.mafia) {
    const loan = story.mafia;
    if (loan.phase === "cobro1" && date > loan.dueDate) {
      const phase: MafiaPhase = "cobro2";
      const amountDue = loanAmount(loan.base, phase);
      const dueDate = addDays(date, storyConfig.mafia.secondDueDays);
      const mailId = mafiaMailId(gymId, loan.startedOn, phase);
      const next: MafiaLoan = { ...loan, phase, amountDue, dueDate, mailId };
      story = { ...story, mafia: next };
      mailbox = addMail(mailbox, [
        mafiaMail(
          gymId,
          date,
          next,
          storyConfig.mafia.escalationSubject,
          storyConfig.mafia.escalationBody,
        ),
      ]);
    }
  }

  return { story, gymState, mailbox };
}

export type PayMafiaResult =
  | { ok: true; story: StoryState; gymState: GymState; mailbox: Mailbox }
  | { ok: false; reason: string };

/** Pay the current mafia collection from the cash box. */
export function payMafiaLoan(
  story: StoryState,
  gymState: GymState,
  mailbox: Mailbox,
  date: string,
): PayMafiaResult {
  if (story.mafiaStatus !== "active" || !story.mafia) {
    return { ok: false, reason: "No hay préstamo mafioso activo" };
  }
  const loan = story.mafia;
  const paid = spendCash(gymState, {
    kind: "prestamo",
    label: `Cobro mafioso (${loan.phase})`,
    amount: loan.amountDue,
    date,
  });
  if (!paid.ok) return paid;
  const mailboxNext: Mailbox = {
    items: mailbox.items.map((m) =>
      m.kind === "mafia" && m.id === loan.mailId
        ? { ...m, status: "pagada" as const, read: true }
        : m,
    ),
  };
  const { mafia: _loan, ...rest } = story;
  return {
    ok: true,
    story: { ...rest, mafiaStatus: "resolved" },
    gymState: paid.state,
    mailbox: mailboxNext,
  };
}

export type FightMafiaResult =
  | {
      ok: true;
      story: StoryState;
      gymState: GymState;
      mailbox: Mailbox;
      rounds: number;
      injury: BoxerInjury;
      summary: string;
    }
  | { ok: false; reason: string };

/**
 * Special fight vs the mafia boxer: the player always loses. Injury depends on
 * rounds lasted; the loan is forgiven afterwards.
 */
export function fightMafiaLoan(
  story: StoryState,
  gymState: GymState,
  mailbox: Mailbox,
  input: {
    date: string;
    gymId: string;
    boxerId: string;
    boxerName: string;
    vitalidad: number;
  },
): FightMafiaResult {
  if (story.mafiaStatus !== "active" || !story.mafia) {
    return { ok: false, reason: "No hay préstamo mafioso activo" };
  }
  const loan = story.mafia;
  const rounds = mafiaRoundsLasted({
    seedKey: input.gymId,
    startedOn: loan.startedOn,
    boxerId: input.boxerId,
    vitalidad: input.vitalidad,
  });
  const severity = injurySeverityForRounds(rounds);
  const days = storyConfig.mafia.injuryDays[severity];
  const injury: BoxerInjury = {
    severity,
    untilDate: addDays(input.date, days),
    source: "pelea mafiosa",
  };
  const summary = `${input.boxerName} pelea contra el muchacho de ${storyConfig.mafia.mail.sender} y siempre pierde. Aguantó ${rounds} ${
    rounds === 1 ? "round" : "rounds"
  }: lesión ${severity} (${days} días). La deuda queda perdonada.`;
  const mailboxNext: Mailbox = {
    items: mailbox.items.map((m) =>
      m.kind === "mafia" && (m.id === loan.mailId || m.status === "pendiente")
        ? {
            ...m,
            status: "peleada" as const,
            read: true,
            payload:
              m.id === loan.mailId
                ? { ...m.payload, body: `${m.payload.body}\n\n${summary}` }
                : m.payload,
          }
        : m,
    ),
  };
  const { mafia: _loan, ...rest } = story;
  return {
    ok: true,
    story: { ...rest, mafiaStatus: "resolved" },
    gymState,
    mailbox: mailboxNext,
    rounds,
    injury,
    summary,
  };
}

/* --------------------------- popularity offers ------------------------ */

export type StoryOfferContext = {
  story: StoryState;
  mailbox: Mailbox;
  gymId: string;
  date: string;
  gymState: Pick<GymState, "level" | "extraSlots" | "popularity" | "cash">;
  rosterSize: number;
};

function eventEligible(def: StoryEventDef, ctx: StoryOfferContext): boolean {
  if (ctx.story.offeredIds.includes(def.id)) return false;
  if (ctx.story.mafiaStatus === "gameover") return false;
  if (boxerSlots(ctx.gymState) < def.minGymSlots) return false;
  if (ctx.gymState.popularity < def.minGymPopularity) return false;
  if (def.requireFreeSlot && !canAddBoxer(ctx.gymState, ctx.rosterSize)) return false;
  if (def.price > 0 && ctx.gymState.cash < def.price) return false;
  return true;
}

/** Mail every eligible one-shot story offer that has not been sent yet. */
export function offerStoryEvents(ctx: StoryOfferContext): {
  story: StoryState;
  mailbox: Mailbox;
} {
  const fresh: StoryOfferMail[] = [];
  const offered = new Set(ctx.story.offeredIds);
  for (const def of storyConfig.events) {
    if (!eventEligible(def, ctx)) continue;
    offered.add(def.id);
    const payload: StoryOfferPayload =
      def.kind === "recruit"
        ? {
            kind: "recruit",
            eventId: def.id,
            tone: def.tone,
            price: def.price,
            excellentPrimary: def.excellentPrimary ?? "any",
            body: def.body,
          }
        : {
            kind: "buff",
            eventId: def.id,
            tone: def.tone,
            price: def.price,
            durationDays: def.durationDays ?? 7,
            body: def.body,
          };
    fresh.push({
      id: storyOfferMailId(ctx.gymId, def.id, ctx.date),
      gymId: ctx.gymId,
      date: ctx.date,
      read: false,
      kind: "historia",
      sender: def.sender,
      subject: def.subject,
      status: "pendiente",
      payload,
    });
  }
  if (fresh.length === 0) return { story: ctx.story, mailbox: ctx.mailbox };
  return {
    story: { ...ctx.story, offeredIds: [...offered] },
    mailbox: addMail(ctx.mailbox, fresh),
  };
}

export function buildStoryRecruit(input: {
  eventId: string;
  seedKey: string;
  date: string;
  weightClass?: string;
}): StoryRecruitSheet {
  const def = getStoryEvent(input.eventId);
  if (!def || def.kind !== "recruit") {
    throw new Error(`Evento de fichaje desconocido: ${input.eventId}`);
  }
  const pool = storyConfig.names[input.eventId] ?? storyConfig.names.pareja!;
  const seed = fightSeed("historia", input.seedKey, `${input.eventId}:${input.date}`);
  const rng = createRng(seed);
  const cfg = storyConfig.recruit;
  const primary: PrimaryStat =
    def.excellentPrimary === "any" || def.excellentPrimary === undefined
      ? pick(rng, ["fuerza", "agilidad", "vitalidad"] as const)
      : def.excellentPrimary;
  const excellent = intRange(rng, cfg.excellentStat);
  const other = () => intRange(rng, cfg.otherStat);
  const fuerza = primary === "fuerza" ? excellent : other();
  const agilidad = primary === "agilidad" ? excellent : other();
  const vitalidad = primary === "vitalidad" ? excellent : other();
  const moves = pickMany(rng, cfg.moves, cfg.moveCount);
  const skills: Record<string, number> = {};
  for (const move of moves) skills[move] = intRange(rng, cfg.moveSkill);
  const weightClass = input.weightClass ?? cfg.defaultWeightClass;
  const heightCm = 165 + Math.floor(rng.next() * 25);
  const reachCm = clampReach(heightCm, heightCm + Math.floor(rng.next() * 8) - 2);
  const complexion = "media";
  const weightKg = baseWeight(heightCm, complexion, weightClass, rng.next());
  return {
    id: `historia-${input.eventId}-${seed.toString(16).padStart(8, "0")}`,
    name: `${pick(rng, pool.first)} ${pick(rng, pool.last)}`,
    nickname: pick(rng, pool.nicknames),
    weightClass,
    age: intRange(rng, cfg.age),
    heightCm,
    reachCm,
    weightKg,
    complexion,
    fuerza,
    agilidad,
    vitalidad,
    style: pick(rng, cfg.styles),
    learnedGuards: pickMany(rng, cfg.guards, cfg.guardCount),
    skills,
    excellentPrimary: primary,
  };
}

export type AnswerStoryResult =
  | {
      ok: true;
      story: StoryState;
      gymState: GymState;
      mailbox: Mailbox;
      recruit?: StoryRecruitSheet;
      buff?: ActiveStoryBuff;
    }
  | { ok: false; reason: string };

/** Accept or decline a pending story offer mail. */
export function answerStoryOffer(
  story: StoryState,
  gymState: GymState,
  mailbox: Mailbox,
  input: {
    mailId: string;
    accept: boolean;
    date: string;
    gymId: string;
    rosterSize: number;
    weightClass?: string;
  },
): AnswerStoryResult {
  const mail = mailbox.items.find((m) => m.id === input.mailId);
  if (!mail || mail.kind !== "historia") {
    return { ok: false, reason: "Correo de historia no encontrado" };
  }
  if (mail.status !== "pendiente") {
    return { ok: false, reason: "La oferta ya fue respondida" };
  }
  if (!input.accept) {
    return {
      ok: true,
      story,
      gymState,
      mailbox: {
        items: mailbox.items.map((m) =>
          m.id === input.mailId
            ? { ...mail, status: "rechazada" as const, read: true }
            : m,
        ),
      },
    };
  }

  const def = getStoryEvent(mail.payload.eventId);
  if (!def) return { ok: false, reason: "Evento desconocido" };

  if (def.requireFreeSlot && !canAddBoxer(gymState, input.rosterSize)) {
    return { ok: false, reason: "No quedan cupos en el gym" };
  }

  let nextGym = gymState;
  if (def.price > 0) {
    const paid = spendCash(gymState, {
      kind: "historia",
      label: def.subject,
      amount: def.price,
      date: input.date,
    });
    if (!paid.ok) return paid;
    nextGym = paid.state;
  }

  let recruit: StoryRecruitSheet | undefined;
  let buff: ActiveStoryBuff | undefined;
  let nextStory = story;

  if (mail.payload.kind === "recruit") {
    recruit = buildStoryRecruit({
      eventId: mail.payload.eventId,
      seedKey: input.gymId,
      date: input.date,
      ...(input.weightClass ? { weightClass: input.weightClass } : {}),
    });
  } else {
    const buffDef = storyConfig.buffs[mail.payload.eventId];
    if (!buffDef) return { ok: false, reason: "Beneficio desconocido" };
    const duration = mail.payload.durationDays;
    const food = buffDef.food
      ? {
          ...(buffDef.food.quality ? { quality: buffDef.food.quality } : {}),
          ...(buffDef.food.discountPct !== undefined
            ? { discountPct: buffDef.food.discountPct }
            : {}),
        }
      : undefined;
    buff = {
      id: mail.payload.eventId,
      label: buffDef.label,
      untilDate: addDays(input.date, duration),
      rules: buffDef.rules,
      ...(food && Object.keys(food).length > 0 ? { food } : {}),
    };
    nextStory = {
      ...story,
      buffs: [...story.buffs.filter((b) => input.date < b.untilDate), buff],
    };
  }

  return {
    ok: true,
    story: nextStory,
    gymState: nextGym,
    mailbox: {
      items: mailbox.items.map((m) =>
        m.id === input.mailId ? { ...mail, status: "aceptada" as const, read: true } : m,
      ),
    },
    ...(recruit ? { recruit } : {}),
    ...(buff ? { buff } : {}),
  };
}

/* ------------------------------ active perks -------------------------- */

export function pruneStoryBuffs(story: StoryState, date: string): StoryState {
  const buffs = story.buffs.filter((b) => date < b.untilDate);
  return buffs.length === story.buffs.length ? story : { ...story, buffs };
}

export function storyBonusSources(story: StoryState, date: string): BonusSource[] {
  return story.buffs
    .filter((b) => date < b.untilDate)
    .map((b) => ({ id: `historia:${b.id}`, label: b.label, rules: b.rules }));
}

/** Best active food perk of the day (highest discount, then better quality). */
export function storyFoodPerk(story: StoryState, date: string): FoodPerk | null {
  const rank = { basica: 1, buena: 2, premium: 3 } as const;
  let best: FoodPerk | null = null;
  for (const b of story.buffs) {
    if (date >= b.untilDate || !b.food) continue;
    const candidate: FoodPerk = {
      ...(b.food.quality ? { quality: b.food.quality } : {}),
      discountPct: b.food.discountPct ?? 0,
      label: b.label,
    };
    if (
      !best ||
      candidate.discountPct > best.discountPct ||
      (candidate.discountPct === best.discountPct &&
        (rank[candidate.quality ?? "basica"] ?? 0) > (rank[best.quality ?? "basica"] ?? 0))
    ) {
      best = candidate;
    }
  }
  return best;
}

export function daysLeftOnBuff(buff: ActiveStoryBuff, date: string): number {
  return Math.max(0, daysBetween(date, buff.untilDate));
}

/** Whole days of injury left as of `date` (0 when recovered). */
export function daysLeftOnInjury(
  injury: BoxerInjury,
  date: string,
): number {
  return Math.max(0, daysBetween(date, injury.untilDate));
}

/** Ledger kinds used by story cash movements (extend gym LedgerKind in gym.ts). */
export type StoryLedgerKind = "prestamo" | "historia";

export function isStoryLedger(line: Pick<LedgerLine, "kind">): boolean {
  return line.kind === "prestamo" || line.kind === "historia";
}
