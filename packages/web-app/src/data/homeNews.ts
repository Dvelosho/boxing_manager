/**
 * Home "Noticias" feed: surfaces real game generators (mail, mafia, scout,
 * tournament/tutorial, ranking fights) instead of a fixed placeholder.
 */
import { openOffers, type MailItem, type Mailbox } from "@boxing-manager/sim-core/mail";
import { openReports, type ScoutMission } from "@boxing-manager/sim-core/scouting";
import type { StoryState } from "@boxing-manager/sim-core/storyEvents";
import type { TutorialState } from "@boxing-manager/sim-core/tutorial";
import { hubPathForEvent } from "./eventFlow";
import { mailPath, mailSubject } from "./mailLabels";
import { formatGameDate } from "./trainingLabels";
import type { ManagerEvent } from "./types";
import { eventTime } from "./fightClock";

export type HomeNewsItem = {
  id: string;
  title: string;
  detail: string;
  href?: string;
};

type NewsInput = {
  gameDate: string;
  gymId: string;
  mailbox: Mailbox;
  missions: readonly ScoutMission[];
  story: Pick<StoryState, "mafiaStatus" | "mafia" | "gameOverReason">;
  tutorial: TutorialState;
  events: readonly ManagerEvent[];
  gameTime?: string;
};

function fightHeadline(e: ManagerEvent): string {
  if (e.specialEventId) {
    return e.eventType === "ranking" ? "Torneo / ranking agendado" : "Torneo agendado";
  }
  return e.eventType === "ranking" ? "Pelea de ranking agendada" : "Pelea amistosa agendada";
}

export function buildHomeNews(input: NewsInput): HomeNewsItem[] {
  const items: HomeNewsItem[] = [];
  const { gymId, gameDate } = input;

  if (input.story.mafiaStatus === "gameover") {
    items.push({
      id: "news-gameover",
      title: "Game over",
      detail:
        input.story.gameOverReason ??
        "La caja volvió a negativo después del préstamo mafioso.",
      href: "/correo",
    });
  }

  if (input.story.mafiaStatus === "active" && input.story.mafia) {
    items.push({
      id: "news-mafia",
      title: "Cobro mafioso pendiente",
      detail: `Vence el ${formatGameDate(input.story.mafia.dueDate)}. Paga o pelea desde el correo.`,
      href: "/correo",
    });
  }

  if (
    input.tutorial.status === "active" ||
    input.tutorial.status === "offered"
  ) {
    items.push({
      id: "news-tutorial",
      title: "Tutorial en curso",
      detail:
        input.tutorial.phase === "offered"
          ? "Tienes un correo: abre el buzón."
          : input.tutorial.phase === "manager_talk"
            ? "Charla con tu boxeador antes de la pelea 1."
            : input.tutorial.phase === "calendar_discover"
              ? "Toca el día marcado con T en el calendario."
              : input.tutorial.phase === "sponsor_mail"
                ? "Abre el correo: llegó tu primer patrocinio."
                : `Fase actual: ${input.tutorial.phase}.`,
      href:
        input.tutorial.phase === "offered" ||
        input.tutorial.phase === "sponsor_mail"
          ? "/correo"
          : "/",
    });
  }

  const unread = input.mailbox.items.filter(
    (m: MailItem) => m.gymId === gymId && !m.read,
  );
  for (const m of unread.slice(0, 3)) {
    items.push({
      id: `news-mail-${m.id}`,
      title: mailSubject(m),
      detail: "Correo sin leer",
      href: mailPath(m.id),
    });
  }

  const offers = openOffers(input.mailbox, gymId).length;
  if (offers > 0 && unread.length === 0) {
    items.push({
      id: "news-offers",
      title:
        offers === 1
          ? "1 oferta de patrocinio por responder"
          : `${offers} ofertas de patrocinio por responder`,
      detail: "Revisa el correo del gym.",
      href: "/correo",
    });
  }

  const waiting = openReports(input.mailbox, gymId).length;
  if (waiting > 0) {
    items.push({
      id: "news-scout-report",
      title:
        waiting === 1
          ? "Informe del ojeador listo"
          : `${waiting} informes del ojeador listos`,
      detail: "Hay un prospecto por fichar o descartar.",
      href: "/correo",
    });
  }

  for (const m of input.missions) {
    if (m.returnsOn < gameDate) continue;
    items.push({
      id: `news-mission-${m.id}`,
      title: "Ojeador en ruta",
      detail: `Vuelve el ${formatGameDate(m.returnsOn)} con un informe.`,
      href: "/ojeador",
    });
  }

  const upcoming = input.events
    .filter(
      (e) =>
        e.status !== "done" &&
        e.status !== "withdrawn" &&
        e.date >= gameDate,
    )
    .sort((a, b) => a.date.localeCompare(b.date) || eventTime(a).localeCompare(eventTime(b)))
    .slice(0, 3);
  for (const e of upcoming) {
    items.push({
      id: `news-fight-${e.id}`,
      title: fightHeadline(e),
      detail: `${formatGameDate(e.date)} · ${eventTime(e)}`,
      href: hubPathForEvent(
        e,
        input.tutorial,
        gameDate,
        input.gameTime ?? "08:00",
      ),
    });
  }

  if (items.length === 0) {
    items.push({
      id: "news-empty",
      title: "Sin novedades",
      detail: "Cuando llegue correo, un ojeador o una pelea, verás el titular aquí.",
    });
  }

  return items;
}
