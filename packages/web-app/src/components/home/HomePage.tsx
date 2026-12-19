import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { daysBetween } from "@boxing-manager/sim-core/training";
import {
  isTutorialEvent,
  tutorialConfig,
  tutorialRouteAllowed,
} from "@boxing-manager/sim-core/tutorial";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";
import { formatMoney } from "../../data/economyLabels";
import { openOffers } from "@boxing-manager/sim-core/mail";
import { mailPath, mailSubject } from "../../data/mailLabels";
import { weekCalendar } from "../../data/calendarEvents";
import { buildHomeNews } from "../../data/homeNews";
import { eventTime } from "../../data/fightClock";
import { fightEntryPath, fightInProgress, hubPathForEvent } from "../../data/eventFlow";
import { useRoster } from "../../hooks/useRoster";
import { Button } from "../common/Button";
import { WeekCalendar } from "./WeekCalendar";
import { eventsPathForRoster } from "../../data/navigation";

/** Link that renders disabled while the tutorial keeps its target locked. */
function LockableLink({
  to,
  locked,
  className,
  children,
  testId,
}: {
  to: string;
  locked: boolean;
  className: string;
  children: ReactNode;
  testId?: string;
}) {
  if (locked) {
    return (
      <span
        className={`${className} cursor-not-allowed opacity-40`}
        title={tutorialConfig.copy.navLocked}
        aria-disabled
        data-testid={testId}
        data-locked="true"
      >
        {children}
      </span>
    );
  }
  return (
    <Link to={to} className={className} data-testid={testId}>
      {children}
    </Link>
  );
}

export function HomePage() {
  const navigate = useNavigate();
  const gym = useManagerStore((s) => s.gym);
  const roster = useRoster();
  const events = useManagerStore((s) => s.events);
  const gameDate = useManagerStore((s) => s.gameDate);
  const gameTime = useManagerStore((s) => s.gameTime);
  const dayLog = useManagerStore((s) => s.dayLog);
  const trainingSchedule = useManagerStore((s) => s.trainingSchedule);
  const mailbox = useManagerStore((s) => s.mailbox);
  const story = useManagerStore((s) => s.story);
  const tutorial = useManagerStore((s) => s.tutorial);
  const acknowledgeTutorialIntro = useManagerStore((s) => s.acknowledgeTutorialIntro);
  const acknowledgeTutorialPostFight1 = useManagerStore(
    (s) => s.acknowledgeTutorialPostFight1,
  );
  const discoverTutorialCalendar = useManagerStore((s) => s.discoverTutorialCalendar);
  const acknowledgeTutorialSponsor = useManagerStore(
    (s) => s.acknowledgeTutorialSponsor,
  );
  const dismissTutorialCompleteMessage = useManagerStore(
    (s) => s.dismissTutorialCompleteMessage,
  );
  const skipTutorial = useManagerStore((s) => s.skipTutorial);
  const advanceToNextDay = useManagerStore((s) => s.advanceToNextDay);
  const gymId = useManagerStore((s) => s.gymId());
  const unreadMail = mailbox.items.filter((m) => m.gymId === gymId && !m.read);
  const tutorialMail = mailbox.items.find(
    (m) => m.kind === "tutorial" && m.status === "pendiente",
  );
  const pendingOffers = openOffers(mailbox, gymId).length;
  const scouting = useManagerStore((s) => s.scouting);
  const nextFight = events
    .filter(
      (e) => e.status !== "done" && e.status !== "withdrawn" && e.date >= gameDate,
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        eventTime(a).localeCompare(eventTime(b)),
    )[0];
  const daysToFight = nextFight ? daysBetween(gameDate, nextFight.date) : null;
  const gameOver = story.mafiaStatus === "gameover";
  const mafiaActive = story.mafiaStatus === "active" ? story.mafia : undefined;
  const calendarDays = weekCalendar({
    gameDate,
    events,
    missions: scouting.missions,
    story,
    dayLog,
    trainingSchedule,
    roster,
    gameTime,
    tutorial,
    tutorialActive:
      tutorial.status === "active" || tutorial.status === "offered",
  });
  const locked = (to: string) => !tutorialRouteAllowed(tutorial, to);
  const news = buildHomeNews({
    gameDate,
    gymId,
    mailbox,
    missions: scouting.missions,
    story,
    tutorial,
    events,
    gameTime,
  });

  function onDevAdvance() {
    const res = advanceToNextDay();
    if (!res.ok || !res.fightEventId) return;
    const ev = useManagerStore.getState().getEvent(res.fightEventId);
    if (!ev) return;
    const tutorialNow = useManagerStore.getState().tutorial;
    if (isTutorialEvent(tutorialNow, ev.id)) {
      if (ev.preparation) {
        navigate(
          `/evento/${ev.id}/${ev.weightLimit && !ev.weighIn ? "pesaje" : "pelea"}`,
        );
      } else {
        navigate(`/evento/${ev.id}`);
      }
      return;
    }
    navigate(
      hubPathForEvent(
        ev,
        tutorialNow,
        useManagerStore.getState().gameDate,
        useManagerStore.getState().gameTime,
      ),
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Inicio</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {gym
              ? `${gym.name} · ${gym.city}, ${gym.country}`
              : "Sin gimnasio"}
          </p>
        </div>
        <Button
          variant="secondary"
          className="!min-h-touch shrink-0 text-xs"
          onClick={onDevAdvance}
          data-testid="dev-advance-day"
        >
          Dev · +1 día
        </Button>
      </div>

      <article
        className="rounded-md border border-white/10 bg-gradient-to-br from-white/10 to-transparent p-4"
        data-testid="home-calendar"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
              Fecha del juego
            </p>
            <p className="font-display text-xl">
              {formatGameDate(gameDate)}{" "}
              <span className="text-base text-[var(--color-muted)]" data-testid="home-game-time">
                {gameTime}
              </span>
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {nextFight && daysToFight !== null
                ? daysToFight === 0
                  ? `Hoy es la pelea · ${eventTime(nextFight)}`
                  : `Pelea en ${daysToFight} ${daysToFight === 1 ? "día" : "días"} (${formatGameDate(nextFight.date)} · ${eventTime(nextFight)})`
                : "Sin peleas programadas"}
            </p>
          </div>
          <LockableLink
            to={
              nextFight
                ? `/entrenamiento?boxeador=${nextFight.boxerId}&evento=${nextFight.id}`
                : "/entrenamiento"
            }
            locked={locked("/entrenamiento")}
            className="touch-target inline-flex shrink-0 items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
            testId="home-train"
          >
            Entrenar
          </LockableLink>
        </div>
        <div className="mt-3">
          <WeekCalendar
            days={calendarDays}
            onTutorialDayOpen={() => {
              if (tutorial.phase === "calendar_discover") {
                discoverTutorialCalendar();
              }
            }}
          />
        </div>
      </article>

      {tutorialMail && (
        <Link
          to={mailPath(tutorialMail.id)}
          className="block rounded-md border border-brand/40 bg-brand/10 p-3"
          data-testid="home-tutorial-mail"
        >
          <p className="font-semibold">Tienes un correo del tutorial</p>
          <p className="mt-0.5 text-xs text-white/80">
            {mailSubject(tutorialMail)} · abre el buzón para continuar
          </p>
        </Link>
      )}

      {tutorial.status === "active" && tutorial.phase === "manager_talk" && (
        <article
          className="rounded-md border border-brand/40 bg-brand/10 p-4"
          data-testid="home-tutorial-manager-talk"
        >
          <h2 className="font-display text-lg">Charla con tu boxeador</h2>
          <p className="mt-2 text-sm">{tutorialConfig.managerTalk}</p>
          <p className="mt-2 text-xs text-[var(--color-muted)]">
            {tutorialConfig.copy.fight1SlotsHint}
          </p>
          <div className="mt-3 flex flex-col gap-2">
            <Button
              onClick={() => {
                const res = acknowledgeTutorialIntro();
                if (res.ok) navigate(`/evento/${res.eventId}`);
              }}
              data-testid="tutorial-intro-continue"
            >
              Ver evento
            </Button>
            <Button
              variant="secondary"
              onClick={() => skipTutorial()}
              data-testid="tutorial-intro-skip"
            >
              Saltar tutorial
            </Button>
          </div>
        </article>
      )}

      {tutorial.status === "active" && tutorial.phase === "post_fight1" && (
        <article
          className="rounded-md border border-brand/40 bg-brand/10 p-4"
          data-testid="home-tutorial-post-fight1"
        >
          <h2 className="font-display text-lg">Después de la pelea</h2>
          <p className="mt-2 text-sm">{tutorialConfig.postFight1}</p>
          <Button
            className="mt-3"
            onClick={() => {
              const res = acknowledgeTutorialPostFight1();
              if (res.ok && tutorial.boxerId) {
                navigate(`/entrenamiento?boxeador=${tutorial.boxerId}&tutorial=1`);
              }
            }}
            data-testid="tutorial-post-fight1-continue"
          >
            Ir a entrenar
          </Button>
        </article>
      )}

      {tutorial.status === "active" &&
        (tutorial.phase === "fight1" ||
          tutorial.phase === "fight2" ||
          tutorial.phase === "fight3") &&
        tutorial.fightIds[
          tutorial.phase === "fight1" ? 0 : tutorial.phase === "fight2" ? 1 : 2
        ] && (
          <Link
            to={(() => {
              const id =
                tutorial.fightIds[
                  tutorial.phase === "fight1"
                    ? 0
                    : tutorial.phase === "fight2"
                      ? 1
                      : 2
                ]!;
              const ev = events.find((e) => e.id === id);
              return ev && fightInProgress(ev)
                ? fightEntryPath(ev)
                : `/evento/${id}`;
            })()}
            className="block rounded-md border border-amber-400/40 bg-amber-500/10 p-3"
            data-testid="home-tutorial-fight"
          >
            <p className="font-semibold">
              Tutorial: pelea{" "}
              {tutorial.phase === "fight1"
                ? "1"
                : tutorial.phase === "fight2"
                  ? "2"
                  : "3"}
            </p>
            <p className="mt-0.5 text-xs text-white/80">
              {(() => {
                const id =
                  tutorial.fightIds[
                    tutorial.phase === "fight1"
                      ? 0
                      : tutorial.phase === "fight2"
                        ? 1
                        : 2
                  ];
                const ev = events.find((e) => e.id === id);
                return ev && fightInProgress(ev)
                  ? "Continúa la pelea"
                  : "Continúa la preparación";
              })()}
            </p>
          </Link>
        )}

      {tutorial.status === "active" && tutorial.phase === "train1" && tutorial.boxerId && (
        <Link
          to={`/entrenamiento?boxeador=${tutorial.boxerId}&tutorial=1`}
          className="block rounded-md border border-amber-400/40 bg-amber-500/10 p-3"
          data-testid="home-tutorial-train"
        >
          <p className="font-semibold">Tutorial: entrena Salir</p>
          <p className="mt-0.5 text-xs text-white/80">
            Tiempo del tutorial (el calendario del save no avanza)
          </p>
        </Link>
      )}

      {tutorial.status === "active" && tutorial.phase === "calendar_discover" && (
        <article
          className="rounded-md border border-amber-400/40 bg-amber-500/10 p-4"
          data-testid="home-tutorial-calendar"
        >
          <h2 className="font-display text-lg">Descubre el calendario</h2>
          <p className="mt-2 text-sm">{tutorialConfig.copy.calendarDiscover}</p>
        </article>
      )}

      {tutorial.completeMessagePending && (
        <article
          className="rounded-md border border-green-400/40 bg-green-500/10 p-4"
          data-testid="tutorial-complete-message"
        >
          <h2 className="font-display text-lg">
            {tutorialConfig.copy.completeTitle}
          </h2>
          <p className="mt-2 text-sm">{tutorialConfig.copy.completeBody}</p>
          <Button
            className="mt-3"
            onClick={() => dismissTutorialCompleteMessage()}
            data-testid="tutorial-complete-dismiss"
          >
            Continuar
          </Button>
        </article>
      )}

      {tutorial.status === "active" && tutorial.phase === "sponsor_mail" && (
        <article
          className="rounded-md border border-brand/40 bg-brand/10 p-4"
          data-testid="home-tutorial-sponsor"
        >
          <h2 className="font-display text-lg">Primer patrocinio</h2>
          <p className="mt-2 text-sm">{tutorialConfig.copy.sponsorMailTip}</p>
          <div className="mt-3 flex flex-col gap-2">
            <Link
              to="/correo"
              className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
              data-testid="tutorial-sponsor-mail"
            >
              Abrir correo
            </Link>
            <Button
              variant="secondary"
              onClick={() => {
                acknowledgeTutorialSponsor();
                navigate("/");
              }}
              data-testid="tutorial-sponsor-done"
            >
              Terminar sin aceptar
            </Button>
          </div>
        </article>
      )}

      <article
        className="rounded-md border border-white/10 bg-gradient-to-br from-white/10 to-transparent p-4"
        data-testid="home-news"
      >
        <h2 className="font-display text-lg">Noticias</h2>
        <ul
          className="mt-2 max-h-[11.5rem] flex flex-col divide-y divide-white/10 overflow-y-auto overscroll-contain sm:max-h-[14rem]"
          data-testid="home-news-list"
        >
          {news.map((n) => (
            <li key={n.id} className="py-2" data-testid={`home-news-item-${n.id}`}>
              {n.href && !locked(n.href) ? (
                <Link to={n.href} className="block">
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">{n.detail}</p>
                </Link>
              ) : (
                <>
                  <p className="text-sm font-semibold">{n.title}</p>
                  <p className="mt-0.5 text-xs text-[var(--color-muted)]">{n.detail}</p>
                </>
              )}
            </li>
          ))}
        </ul>
      </article>

      {gameOver && (
        <article
          className="rounded-md border border-red-400/50 bg-red-500/15 p-4"
          data-testid="home-gameover"
        >
          <h2 className="font-display text-lg text-red-200">Game over</h2>
          <p className="mt-2 text-sm">
            {story.gameOverReason ??
              "La caja volvió a negativo después del préstamo mafioso."}
          </p>
          <Link to="/correo" className="mt-3 inline-block text-sm font-semibold text-brand-light">
            Ver el correo →
          </Link>
        </article>
      )}

      {mafiaActive && !gameOver && (
        <Link
          to="/correo"
          className="block rounded-md border border-amber-400/40 bg-amber-500/10 p-3"
          data-testid="home-mafia"
        >
          <p className="font-semibold">Préstamo mafioso activo</p>
          <p className="mt-0.5 text-xs text-white/80">
            Cobro {formatMoney(mafiaActive.amountDue)} · vence{" "}
            {formatGameDate(mafiaActive.dueDate)} · paga o pelea desde el correo
          </p>
        </Link>
      )}

      {(unreadMail.length > 0 || pendingOffers > 0) && (
        <Link
          to={unreadMail.length === 1 ? mailPath(unreadMail[0]!.id) : "/correo"}
          className="block rounded-md border border-brand/50 bg-brand/10 p-3"
          data-testid="home-mail"
        >
          <p className="font-semibold">
            Correo{unreadMail.length > 0 ? `: ${unreadMail.length} sin leer` : ""}
            {pendingOffers > 0
              ? ` · ${pendingOffers} ${pendingOffers === 1 ? "oferta" : "ofertas"} por responder`
              : ""}
          </p>
          {unreadMail.slice(0, 2).map((m) => (
            <p key={m.id} className="mt-0.5 truncate text-xs text-white/80">
              {mailSubject(m)}
            </p>
          ))}
        </Link>
      )}

      <div className="flex flex-col gap-2">
        <LockableLink
          to={eventsPathForRoster(roster)}
          locked={locked(eventsPathForRoster(roster))}
          className="touch-target inline-flex w-full items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
          testId="home-events"
        >
          Buscar eventos
        </LockableLink>
        {roster.length > 0 && (
          <LockableLink
            to="/batalla-rapida"
            locked={locked("/batalla-rapida")}
            className="touch-target inline-flex w-full items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
            testId="home-quick-battle"
          >
            Batalla rápida
          </LockableLink>
        )}
      </div>

      {events[0] && (
        <div>
          <h2 className="font-display text-lg">Último evento</h2>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {events[0].date} · {eventTime(events[0])} · {events[0].eventType} ·{" "}
            {events[0].status}
          </p>
          {events[0].status === "withdrawn" && (
            <Link
              className="mt-2 inline-block text-sm text-brand-light underline"
              to={`/evento/${events[0].id}/pesaje`}
            >
              Ver pesaje
            </Link>
          )}
          {events[0].status !== "done" && events[0].status !== "withdrawn" && (
            <Link
              className="mt-2 inline-block text-sm text-brand-light underline"
              to={hubPathForEvent(events[0], tutorial, gameDate, gameTime)}
            >
              Ver evento
            </Link>
          )}
          {events[0].status === "done" && (
            <Link
              className="mt-2 inline-block text-sm text-brand-light underline"
              to={`/evento/${events[0].id}/resultado`}
            >
              Ver resultado
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
