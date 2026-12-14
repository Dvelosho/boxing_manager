/**
 * The manager's mailbox: sponsor offers and renewals (answered from the
 * mail), weekly finance reports, game warnings (debt, boxers about to leave)
 * and ended contracts. Every mail has a deterministic id, so the same event
 * never arrives twice.
 *
 * Pure and deterministic: time only enters through game dates. The limits
 * live in data/mail.json and data/sponsors.json.
 */

import { z } from "zod";
import mailJson from "../data/mail.json" with { type: "json" };
import type { GymAlert, WeeklyReport } from "./gym.js";
import type { MarketingOffer } from "./marketing.js";
import type { ScoutReport } from "./scouting.js";
import {
  acceptOffer,
  declineOffer,
  dropOffers,
  historyEntry,
  openDropDays,
  pushHistory,
  updateContracts,
  type SponsorCandidate,
  type SponsorContract,
  type SponsorHistoryEntry,
  type SponsorOffer,
  type SponsorshipState,
} from "./sponsors.js";

const MailConfigSchema = z.object({
  version: z.string(),
  /** Oldest answered mails are dropped past this; open offers never are. */
  maxItems: z.number().int().positive(),
});

export type MailConfig = z.infer<typeof MailConfigSchema>;

export const mailConfig: MailConfig = MailConfigSchema.parse(mailJson);

export type OfferStatus = "pendiente" | "aceptada" | "rechazada";

type MailBase = {
  id: string;
  gymId: string;
  /** Game date the mail arrived. */
  date: string;
  read: boolean;
};

export type OfferMail = MailBase & {
  kind: "oferta";
  offer: SponsorOffer;
  status: OfferStatus;
};
export type ReportMail = MailBase & { kind: "informe"; report: WeeklyReport };
export type AlertMail = MailBase & { kind: "aviso"; alert: GymAlert };
export type ContractMail = MailBase & { kind: "contrato"; entry: SponsorHistoryEntry };

/** Why a boxer is no longer in the gym. */
export type DepartureReason = "despedido" | "salida";

/** A boxer left the gym: what happened to his contracts and offers. */
export type BoxerDeparture = {
  boxerId: string;
  boxerName: string;
  reason: DepartureReason;
  /** Sponsors whose contract ended with him, without penalty. */
  endedContracts: { contractId: string; brandName: string }[];
  /** Pending offers and renewals deleted from the mail. */
  deletedOffers: number;
};

export type DepartureMail = MailBase & { kind: "baja"; departure: BoxerDeparture };

/** `abierto`: still can be signed; `perdido`: signed elsewhere after the deadline; `descartado`: manager chose not to hire. */
export type ScoutStatus = "abierto" | "fichado" | "perdido" | "descartado";

/** A scout's find: described in words, the real sheet is hidden until signed. */
export type ScoutMail = MailBase & {
  kind: "ojeador";
  report: ScoutReport;
  status: ScoutStatus;
  /** Boxer created when the prospect was signed. */
  boxerId?: string;
};

/** Collection phase of the mafia loan story event. */
export type MafiaPhase = "cobro1" | "cobro2";

export type MafiaMailPayload = {
  phase: MafiaPhase;
  base: number;
  amountDue: number;
  dueDate: string;
  body: string;
};

/** Loan shark mail: pay or fight. */
export type MafiaMail = MailBase & {
  kind: "mafia";
  sender: string;
  subject: string;
  status: "pendiente" | "pagada" | "peleada" | "gameover";
  payload: MafiaMailPayload;
};

export type StoryRecruitPayload = {
  kind: "recruit";
  eventId: string;
  tone: "romance" | "gracioso" | "serio";
  price: number;
  excellentPrimary: "fuerza" | "agilidad" | "vitalidad" | "any";
  body: string;
};

export type StoryBuffPayload = {
  kind: "buff";
  eventId: string;
  tone: "romance" | "gracioso" | "serio";
  price: number;
  durationDays: number;
  body: string;
};

export type StoryOfferPayload = StoryRecruitPayload | StoryBuffPayload;

/** One-shot popularity / roster story offer. */
export type StoryOfferMail = MailBase & {
  kind: "historia";
  sender: string;
  subject: string;
  status: "pendiente" | "aceptada" | "rechazada";
  payload: StoryOfferPayload;
};

/** Numeric delta for a training daily / tutorial report. */
export type TrainDeltaLine = {
  id: string;
  from: number;
  to: number;
};

export type TutorialMailVariant =
  | "intro"
  | "training_report"
  | "fight_report"
  | "prize";

export type TutorialFightReport = {
  punchesPlayer: number;
  punchesRival: number;
  knockdownsPlayer: number;
  knockdownsRival: number;
  result: string;
};

export type TutorialRewardSummary = {
  cash: number;
  fightPrizes: number;
  bonus: number;
  skillsNote: string;
};

/** Structured deltas for the tutorial training informe mail. */
export type TutorialTrainingReport = {
  boxerName: string;
  statDeltas: TrainDeltaLine[];
  skillDeltas: TrainDeltaLine[];
  grantedCombos: string[];
};

export type TutorialMailPayload = {
  body: string;
  tournamentLabel: string;
  boxerId: string;
  /** Defaults to intro for v1 saves. */
  variant?: TutorialMailVariant;
  fightIndex?: 1 | 2;
  report?: TutorialFightReport;
  /** Present on training_report mails (Lote D). */
  training?: TutorialTrainingReport;
  rewards?: TutorialRewardSummary;
};

/** Tutorial mails: intro invite, training/fight reports, final prize. */
export type TutorialMail = MailBase & {
  kind: "tutorial";
  sender: string;
  subject: string;
  status: "pendiente" | "aceptada" | "saltada";
  payload: TutorialMailPayload;
};

/** Marketing contract renewal (worse terms) before expiry. */
export type MarketingMail = MailBase & {
  kind: "marketing";
  sender: string;
  subject: string;
  status: OfferStatus;
  offer: MarketingOffer;
};

/** One move line in a post-fight damage report. */
export type FightMoveDamage = {
  moveId: string;
  /** Rounded damage total for the fight. */
  damage: number;
};

/** Detailed post-fight report: damage dealt vs taken by move. */
export type FightReportPayload = {
  eventId: string;
  boxerId: string;
  boxerName: string;
  rivalName: string;
  summary: string;
  /** Damage the player dealt, grouped by own move. */
  dealt: FightMoveDamage[];
  /** Damage the rival dealt (taken by the player), grouped by rival move. */
  taken: FightMoveDamage[];
};

export type FightMail = MailBase & {
  kind: "pelea";
  sender: string;
  subject: string;
  report: FightReportPayload;
};

export type TrainBoxerReport = {
  boxerId: string;
  boxerName: string;
  sessions: string[];
  skillDeltas: TrainDeltaLine[];
  statDeltas: TrainDeltaLine[];
  aptitudeDeltas: TrainDeltaLine[];
};

/** Daily training digest mailed after midnight in the player's timezone. */
export type TrainMailPayload = {
  body: string;
  /** Real calendar date (YYYY-MM-DD) in the player's timezone. */
  localDate: string;
  /** In-game date the sessions belonged to, when known. */
  gameDate?: string;
  boxers: TrainBoxerReport[];
};

export type TrainMail = MailBase & {
  kind: "entreno";
  sender: string;
  subject: string;
  payload: TrainMailPayload;
};

/** Invitation to a recurring calendar event (e.g. daily velada). */
export type EventInviteMail = MailBase & {
  kind: "evento";
  sender: string;
  subject: string;
  payload: {
    body: string;
    eventConfigId: string;
    eventLabel: string;
  };
};

export type MailItem =
  | OfferMail
  | ReportMail
  | AlertMail
  | ContractMail
  | DepartureMail
  | ScoutMail
  | MafiaMail
  | StoryOfferMail
  | TutorialMail
  | MarketingMail
  | FightMail
  | TrainMail
  | EventInviteMail;

/** One-shot invite after the tutorial: daily Valor bracket. */
export function buildDailyEventInviteMail(input: {
  gymId: string;
  date: string;
  eventConfigId: string;
  eventLabel: string;
  registrationCloseTime: string;
  eventStartTime: string;
}): EventInviteMail {
  return {
    id: `evento-invite:${input.eventConfigId}:${input.gymId}`,
    gymId: input.gymId,
    date: input.date,
    read: false,
    kind: "evento",
    sender: "Comisión de boxeo",
    subject: `Te invitamos a la ${input.eventLabel}`,
    payload: {
      eventConfigId: input.eventConfigId,
      eventLabel: input.eventLabel,
      body:
        `Ya puedes inscribir a tus boxeadores en la ${input.eventLabel}: ` +
        `eliminación directa de 8, brackets por rango de Valor, sin cuota en dinero. ` +
        `Inscripción abierta hasta las ${input.registrationCloseTime}; las peleas empiezan a las ${input.eventStartTime} (hora del servidor). ` +
        `Solo se gana fama y dinero según la ronda alcanzada. Encuéntrala en Eventos de cada boxeador.`,
    },
  };
}

export function marketingMail(
  offer: MarketingOffer,
  gymId: string,
): MarketingMail {
  const target =
    offer.target.kind === "gym" ? "el gym" : offer.target.boxerName;
  return {
    id: offer.id,
    gymId,
    date: offer.arrivedOn,
    read: false,
    kind: "marketing",
    sender: "Marketing",
    subject:
      offer.kind === "renovacion"
        ? `Renovación de marketing (${target})`
        : `Contrato de marketing (${target})`,
    status: "pendiente",
    offer,
  };
}

/** Newest first. */
export type Mailbox = { items: MailItem[] };

export function emptyMailbox(): Mailbox {
  return { items: [] };
}

function isOpenOffer(m: MailItem): m is OfferMail {
  return m.kind === "oferta" && m.status === "pendiente";
}

/** Mail still waiting for an answer: never dropped to make room. */
function isOpenMail(m: MailItem): boolean {
  return (
    isOpenOffer(m) ||
    (m.kind === "ojeador" && m.status === "abierto") ||
    (m.kind === "mafia" && m.status === "pendiente") ||
    (m.kind === "historia" && m.status === "pendiente") ||
    (m.kind === "tutorial" && m.status === "pendiente") ||
    (m.kind === "marketing" && m.status === "pendiente")
  );
}

/** Add mails that are not there yet (same id = same event), newest first. */
export function addMail(box: Mailbox, items: readonly MailItem[]): Mailbox {
  const known = new Set(box.items.map((m) => m.id));
  const fresh: MailItem[] = [];
  for (const m of items) {
    if (known.has(m.id)) continue;
    known.add(m.id);
    fresh.push(m);
  }
  if (fresh.length === 0) return box;
  const all = [...fresh.reverse(), ...box.items].sort((a, b) =>
    b.date.localeCompare(a.date),
  );
  let extra = all.length - mailConfig.maxItems;
  for (let i = all.length - 1; i >= 0 && extra > 0; i--) {
    if (isOpenMail(all[i]!)) continue;
    all.splice(i, 1);
    extra--;
  }
  return { items: all };
}

export function markRead(box: Mailbox, id: string): Mailbox {
  if (!box.items.some((m) => m.id === id && !m.read)) return box;
  return { items: box.items.map((m) => (m.id === id ? { ...m, read: true } : m)) };
}

export function unreadCount(box: Mailbox, gymId: string): number {
  return box.items.filter((m) => m.gymId === gymId && !m.read).length;
}

/** Offers and renewals of the gym still waiting for an answer. */
export function openOffers(box: Mailbox, gymId: string): OfferMail[] {
  return box.items.filter((m): m is OfferMail => isOpenOffer(m) && m.gymId === gymId);
}

export function offerMail(offer: SponsorOffer): OfferMail {
  return {
    id: offer.id,
    gymId: offer.gymId,
    date: offer.arrivedOn,
    read: false,
    kind: "oferta",
    offer,
    status: "pendiente",
  };
}

export function reportMail(report: WeeklyReport, gymId: string): ReportMail {
  return {
    id: `informe:${gymId}:${report.weekEnd}`,
    gymId,
    date: report.weekEnd,
    read: false,
    kind: "informe",
    report,
  };
}

export function fightMail(
  report: FightReportPayload,
  gymId: string,
  date: string,
): FightMail {
  return {
    id: `pelea:${gymId}:${report.eventId}`,
    gymId,
    date,
    read: false,
    kind: "pelea",
    sender: "Corner técnico",
    subject: `Informe de pelea: ${report.boxerName} vs ${report.rivalName}`,
    report,
  };
}

/**
 * Drop legacy post-fight report mails from existing saves.
 * Fight history stays on the boxer profile / event result.
 */
export function stripFightReportMails(box: Mailbox): Mailbox {
  if (!box.items.some((m) => m.kind === "pelea")) return box;
  return { items: box.items.filter((m) => m.kind !== "pelea") };
}

export function trainMail(
  payload: TrainMailPayload,
  gymId: string,
  date: string,
): TrainMail {
  const who =
    payload.boxers.length === 1
      ? payload.boxers[0]!.boxerName
      : `${payload.boxers.length} boxeadores`;
  return {
    id: `entreno:${gymId}:${payload.localDate}`,
    gymId,
    date,
    read: false,
    kind: "entreno",
    sender: "Staff de entrenamiento",
    subject: `Informe de entrenamiento · ${who}`,
    payload,
  };
}

export function contractMail(entry: SponsorHistoryEntry): ContractMail {
  return {
    id: `contrato:${entry.id}`,
    gymId: entry.gymId,
    date: entry.date,
    read: false,
    kind: "contrato",
    entry,
  };
}

export type AlertContext = {
  gymId: string;
  date: string;
  /** Start of the current finance week: a warning arrives once per week. */
  weekStart: string;
};

export function alertMailId(alert: GymAlert, ctx: AlertContext): string {
  const who = alert.kind === "salida" ? `:${alert.boxerId}` : "";
  return `aviso:${ctx.gymId}:${alert.kind}${who}:${ctx.weekStart}`;
}

/** Mail every current warning that has not been mailed this week. */
export function syncAlerts(
  box: Mailbox,
  alerts: readonly GymAlert[],
  ctx: AlertContext,
): Mailbox {
  return addMail(
    box,
    alerts.map((alert) => ({
      id: alertMailId(alert, ctx),
      gymId: ctx.gymId,
      date: ctx.date,
      read: false,
      kind: "aviso" as const,
      alert,
    })),
  );
}

/* --------------------------- sponsors by mail ------------------------- */

/** The gym's sponsorship and the manager's mailbox move together. */
export type Office = { sponsorship: SponsorshipState; mailbox: Mailbox };

export type OfficeContext = {
  gymId: string;
  /** Stable key of the gym for the offer rolls. */
  seedKey: string;
  /** Boxers of the gym as of the target date. */
  roster: readonly SponsorCandidate[];
  gymPopularity: number;
};

function rollOffers(
  office: Office,
  date: string,
  ctx: OfficeContext,
  force = false,
): Office {
  const offers = dropOffers({
    force,
    seedKey: ctx.seedKey,
    gymId: ctx.gymId,
    date,
    roster: ctx.roster,
    gymPopularity: ctx.gymPopularity,
    contracts: office.sponsorship.contracts,
    pending: openOffers(office.mailbox, ctx.gymId).map((m) => m.offer),
  });
  return { ...office, mailbox: addMail(office.mailbox, offers.map(offerMail)) };
}

/**
 * Let game days pass from `fromDate` to `toDate`: contracts end or ask for
 * renewal, open offers past their deadline (or whose boxer left) are deleted
 * from the mail (the ones already read are kept in the sponsor history as
 * expired) and new offers arrive on the drop days whose answer window still
 * reaches `toDate`.
 */
export function advanceOffice(
  office: Office,
  fromDate: string,
  toDate: string,
  ctx: OfficeContext,
): Office {
  const updated = updateContracts(office.sponsorship, ctx.gymId, toDate, ctx.roster);
  let sponsorship = updated.state;
  const contractIds = new Set(sponsorship.contracts.map((c) => c.id));
  const rosterIds = new Set(ctx.roster.map((b) => b.id));
  const expired: SponsorHistoryEntry[] = [];
  const items = office.mailbox.items.filter((m) => {
    if (!isOpenOffer(m) || m.gymId !== ctx.gymId) return true;
    const o = m.offer;
    const gone =
      toDate > o.expiresOn ||
      !rosterIds.has(o.boxerId) ||
      (o.kind === "renovacion" && !contractIds.has(o.contractId ?? ""));
    if (gone && m.read && o.kind === "nueva") {
      expired.push(
        historyEntry(o, rosterIds.has(o.boxerId) ? "expirada" : "sin-boxeador", toDate),
      );
    }
    return !gone;
  });
  if (expired.length > 0) {
    sponsorship = { ...sponsorship, history: pushHistory(sponsorship.history, expired) };
  }
  let next: Office = {
    sponsorship,
    mailbox: addMail({ items }, [
      ...updated.ended.map(contractMail),
      ...updated.renewals.map(offerMail),
    ]),
  };
  for (const day of openDropDays(fromDate, toDate)) {
    next = rollOffers(next, day, ctx);
  }
  return next;
}

/** An offer on `date` regardless of the drop calendar and roll (a migrated save gets its first one). */
export function seedOffers(office: Office, date: string, ctx: OfficeContext): Office {
  return rollOffers(office, date, ctx, true);
}

/**
 * A boxer is fired or leaves: his contracts end without penalty (they go to
 * the sponsor history), his pending offers are deleted and a mail tells the
 * manager. Done once per boxer and date.
 */
export function releaseBoxer(
  office: Office,
  boxer: { id: string; name: string },
  reason: DepartureReason,
  date: string,
  gymId: string,
): Office {
  const mine = (c: SponsorContract) => c.gymId === gymId && c.boxerId === boxer.id;
  const ended = office.sponsorship.contracts.filter(mine);
  let deletedOffers = 0;
  const items = office.mailbox.items.filter((m) => {
    const drop = isOpenOffer(m) && m.gymId === gymId && m.offer.boxerId === boxer.id;
    if (drop) deletedOffers++;
    return !drop;
  });
  const departure: BoxerDeparture = {
    boxerId: boxer.id,
    boxerName: boxer.name,
    reason,
    endedContracts: ended.map((c) => ({ contractId: c.id, brandName: c.brandName })),
    deletedOffers,
  };
  return {
    sponsorship: {
      contracts: office.sponsorship.contracts.filter((c) => !mine(c)),
      history: pushHistory(
        office.sponsorship.history,
        ended.map((c) => historyEntry(c, "sin-boxeador", date)),
      ),
    },
    mailbox: addMail(
      { items },
      [
        {
          id: `baja:${gymId}:${boxer.id}:${date}`,
          gymId,
          date,
          read: false,
          kind: "baja",
          departure,
        },
      ],
    ),
  };
}

export type AnswerResult =
  | { ok: true; office: Office; contract?: SponsorContract }
  | { ok: false; reason: string };

/** Accept or decline an offer mail; the mail keeps the answer and is marked read. */
export function answerOffer(
  office: Office,
  mailId: string,
  accept: boolean,
  date: string,
  rosterIds: readonly string[],
  caps?: import("./sponsors.js").OfferCaps,
): AnswerResult {
  const mail = office.mailbox.items.find((m) => m.id === mailId);
  if (!mail || mail.kind !== "oferta") return { ok: false, reason: "Correo no encontrado" };
  if (mail.status !== "pendiente") return { ok: false, reason: "La oferta ya fue respondida" };
  const res = accept
    ? acceptOffer(office.sponsorship, mail.offer, date, rosterIds, caps)
    : { ok: true as const, state: declineOffer(office.sponsorship, mail.offer, date) };
  if (!res.ok) return res;
  const status: OfferStatus = accept ? "aceptada" : "rechazada";
  return {
    ok: true,
    office: {
      sponsorship: res.state,
      mailbox: {
        items: office.mailbox.items.map((m) =>
          m.id === mailId ? { ...mail, status, read: true } : m,
        ),
      },
    },
    ...("contract" in res && res.contract ? { contract: res.contract } : {}),
  };
}
