import { useMemo, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import {
  canEnterSocialWeightClass,
  openSocialWeightClasses,
  socialEventsPath,
  socialWeightClassLabel,
} from "@boxing-manager/sim-core/social";
import { tutorialActive } from "@boxing-manager/sim-core/tutorial";
import { useRoster } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { EventsTab } from "../boxers/EventsTab";

type Props = {
  /** When true, show EventsTab inside the category. */
  events?: boolean;
};

export function SocialCategoryPage({ events = false }: Props) {
  const { weightClass = "" } = useParams();
  const roster = useRoster();
  const tutorial = useManagerStore((s) => s.tutorial);
  const inTutorial = tutorialActive(tutorial) && tutorial.phase !== "done";
  const open = openSocialWeightClasses();
  const [eventsBoxerId, setEventsBoxerId] = useState("");

  const allowed = open.includes(weightClass);
  const canEnter = canEnterSocialWeightClass(roster, weightClass);
  const classBoxers = useMemo(
    () => roster.filter((b) => b.weightClass === weightClass),
    [roster, weightClass],
  );

  if (!allowed) {
    return <Navigate to={inTutorial ? "/" : "/social"} replace />;
  }
  if (!canEnter) {
    return <Navigate to={inTutorial ? "/" : "/social"} replace />;
  }
  if (inTutorial && !events) {
    return <Navigate to={socialEventsPath(weightClass)} replace />;
  }

  const selectedId =
    eventsBoxerId && classBoxers.some((b) => b.id === eventsBoxerId)
      ? eventsBoxerId
      : (classBoxers[0]?.id ?? "");

  return (
    <section className="flex flex-col gap-6" data-testid="social-category">
      <header>
        <p className="text-xs text-[var(--color-muted)]">
          {inTutorial ? (
            "Tutorial"
          ) : (
            <Link to="/social" className="text-brand-light underline">
              Social
            </Link>
          )}
          {" · "}
          {socialWeightClassLabel(weightClass)}
        </p>
        <h1 className="mt-1 font-display text-2xl">
          {socialWeightClassLabel(weightClass)}
        </h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {events
            ? "Eventos y campeonatos de esta categoría."
            : "Sala de la categoría: eventos y actividad del peso."}
        </p>
      </header>

      {!inTutorial && (
      <div
        className="flex gap-2 border-b border-white/10 pb-2"
        role="tablist"
        data-testid="social-category-tabs"
      >
        <Link
          to={`/social/categoria/${weightClass}`}
          role="tab"
          aria-selected={!events}
          className={`touch-target rounded-md px-3 py-1.5 text-sm font-semibold ${
            !events ? "bg-brand text-white" : "bg-white/10"
          }`}
          data-testid="social-tab-sala"
        >
          Sala
        </Link>
        <Link
          to={socialEventsPath(weightClass)}
          role="tab"
          aria-selected={events}
          className={`touch-target rounded-md px-3 py-1.5 text-sm font-semibold ${
            events ? "bg-brand text-white" : "bg-white/10"
          }`}
          data-testid="tab-eventos"
        >
          Eventos
        </Link>
      </div>
      )}

      {!events && (
        <div className="flex flex-col gap-3" data-testid="social-category-sala">
          <p className="text-sm text-[var(--color-muted)]">
            Tienes {classBoxers.length}{" "}
            {classBoxers.length === 1 ? "boxeador" : "boxeadores"} en{" "}
            {socialWeightClassLabel(weightClass)}. Los eventos del circuito se
            generan y se ven aquí.
          </p>
          <Link
            to={socialEventsPath(weightClass)}
            className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
            data-testid="social-go-events"
          >
            Ver eventos
          </Link>
          <ul className="space-y-1 text-sm">
            {classBoxers.map((b) => (
              <li key={b.id}>
                <Link
                  to={`/boxeadores/${b.id}/perfil`}
                  className="text-brand-light underline"
                >
                  {b.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {events && (
        <div className="flex flex-col gap-3" data-testid="social-category-events">
          {classBoxers.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">
              Necesitas un boxeador de esta categoría para ver eventos.
            </p>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold">Boxeador</span>
                <select
                  className="rounded-md border border-white/15 bg-black/30 px-3 py-2"
                  value={selectedId}
                  onChange={(e) => setEventsBoxerId(e.target.value)}
                  data-testid="events-boxer-select"
                >
                  {classBoxers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <EventsTab boxerId={selectedId} />
            </>
          )}
        </div>
      )}
    </section>
  );
}
