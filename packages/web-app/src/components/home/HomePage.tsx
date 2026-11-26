import { Link } from "react-router-dom";
import { daysBetween } from "@boxing-manager/sim-core/training";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";

const NEWS_PLACEHOLDER =
  "Noticias del circuito: pronto verás aquí titulares reales. Por ahora este espacio es un placeholder fijo de la home v1.";

export function HomePage() {
  const gym = useManagerStore((s) => s.gym);
  const roster = useManagerStore((s) => s.roster());
  const events = useManagerStore((s) => s.events);
  const gameDate = useManagerStore((s) => s.gameDate);
  const nextFight = events
    .filter((e) => e.status !== "done" && e.date >= gameDate)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const daysToFight = nextFight ? daysBetween(gameDate, nextFight.date) : null;

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-2xl">Inicio</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {gym
            ? `${gym.name} · ${gym.city}, ${gym.country}`
            : "Sin gimnasio"}
        </p>
      </div>

      <article
        className="rounded-md border border-white/10 bg-gradient-to-br from-white/10 to-transparent p-4"
        data-testid="home-news"
      >
        <h2 className="font-display text-lg">Noticias</h2>
        <p className="mt-2 text-sm text-[var(--color-muted)]">{NEWS_PLACEHOLDER}</p>
      </article>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md border border-white/10 p-3">
          <p className="text-xs text-[var(--color-muted)]">Plantilla</p>
          <p className="font-display text-2xl">{roster.length}</p>
        </div>
        <div className="rounded-md border border-white/10 p-3">
          <p className="text-xs text-[var(--color-muted)]">Eventos</p>
          <p className="font-display text-2xl">{events.length}</p>
        </div>
      </div>

      <article
        className="rounded-md border border-white/10 p-3"
        data-testid="home-calendar"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-[var(--color-muted)]">
              Fecha del juego
            </p>
            <p className="font-display text-xl">{formatGameDate(gameDate)}</p>
            <p className="mt-1 text-xs text-[var(--color-muted)]">
              {nextFight && daysToFight !== null
                ? daysToFight === 0
                  ? "Hoy es la pelea"
                  : `Pelea en ${daysToFight} ${daysToFight === 1 ? "día" : "días"} (${formatGameDate(nextFight.date)})`
                : "Sin peleas programadas"}
            </p>
          </div>
          <Link
            to={
              nextFight
                ? `/entrenamiento?boxeador=${nextFight.boxerId}&evento=${nextFight.id}`
                : "/entrenamiento"
            }
            className="touch-target inline-flex shrink-0 items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
            data-testid="home-train"
          >
            Entrenar
          </Link>
        </div>
      </article>

      <div className="flex flex-col gap-2">
        <Link
          to="/boxeadores/nuevo"
          className="touch-target inline-flex w-full items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          Nuevo boxeador
        </Link>
        <Link
          to="/evento/nuevo"
          className="touch-target inline-flex w-full items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
        >
          Organizar pelea libre
        </Link>
      </div>

      {events[0] && (
        <div>
          <h2 className="font-display text-lg">Último evento</h2>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            {events[0].date} · {events[0].eventType} · {events[0].status}
          </p>
          {events[0].status !== "done" && (
            <Link
              className="mt-2 inline-block text-sm text-brand-light underline"
              to={`/evento/${events[0].id}/prep`}
            >
              Continuar preparación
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
