import { useState } from "react";
import { Link } from "react-router-dom";
import { boxerSlots } from "@boxing-manager/sim-core/gym";
import { planLabel, qualityLabel } from "@boxing-manager/sim-core/nutrition";
import { injuryBlocksTraining } from "@boxing-manager/sim-core/storyEvents";
import { bodyLine, complexionLabel, difficultyLabel, weightClassLabel } from "../../data/bodyLabels";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { EventsTab } from "./EventsTab";

type Tab = "plantilla" | "eventos";

export function BoxersPage() {
  const roster = useManagerStore((s) => s.roster());
  const rivals = useManagerStore((s) => s.rivals());
  const deleteBoxer = useManagerStore((s) => s.deleteBoxer);
  const freeBoxerUsed = useManagerStore((s) => s.freeBoxerUsed());
  const gameDate = useManagerStore((s) => s.gameDate);
  const slots = useManagerStore((s) => boxerSlots(s.gymState));
  const [fired, setFired] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("plantilla");
  const [eventsBoxerId, setEventsBoxerId] = useState(roster[0]?.id ?? "");

  function fire(id: string, name: string) {
    if (
      !confirm(
        `¿Despedir a ${name}? Sus contratos de patrocinio terminan sin multa, se borran sus ofertas pendientes y se cancelan sus peleas.`,
      )
    )
      return;
    deleteBoxer(id);
    setFired(name);
  }

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Boxeadores</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            Plantilla, rivales y eventos del circuito.
          </p>
          <p className="mt-1 text-xs" data-testid="roster-slots">
            Cupos {roster.length}/{slots} ·{" "}
            <Link
              to="/tienda"
              className="text-brand-light underline"
              data-testid="boxers-to-shop-slot"
            >
              comprar cupo en Tienda
            </Link>
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2">
          {!freeBoxerUsed && (
            <Link
              to="/boxeadores/nuevo"
              className="touch-target rounded-md bg-brand px-3 py-2 text-center text-sm font-semibold text-white"
              data-testid="boxers-new"
            >
              Nuevo
            </Link>
          )}
          <Link
            to="/tienda"
            className="touch-target rounded-md bg-white/10 px-3 py-2 text-center text-sm font-semibold"
            data-testid="boxers-to-shop"
          >
            Comprar cupo
          </Link>
          <Link
            to="/ojeador"
            className="touch-target rounded-md bg-white/10 px-3 py-2 text-center text-sm font-semibold"
            data-testid="boxers-to-scout"
          >
            Ojeador
          </Link>
        </div>
      </div>

      <div
        className="flex gap-2 border-b border-white/10 pb-2"
        role="tablist"
        data-testid="boxers-tabs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === "plantilla"}
          className={`touch-target rounded-md px-3 py-1.5 text-sm font-semibold ${
            tab === "plantilla" ? "bg-brand text-white" : "bg-white/10"
          }`}
          onClick={() => setTab("plantilla")}
          data-testid="tab-plantilla"
        >
          Plantilla
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "eventos"}
          className={`touch-target rounded-md px-3 py-1.5 text-sm font-semibold ${
            tab === "eventos" ? "bg-brand text-white" : "bg-white/10"
          }`}
          onClick={() => setTab("eventos")}
          data-testid="tab-eventos"
        >
          Eventos
        </button>
      </div>

      {tab === "eventos" && (
        <div className="flex flex-col gap-3">
          {roster.length === 0 ? (
            <p className="text-sm text-[var(--color-muted)]">
              Necesitas un boxeador para ver eventos.
            </p>
          ) : (
            <>
              <label className="flex flex-col gap-1 text-sm">
                <span className="font-semibold">Boxeador</span>
                <select
                  className="rounded-md border border-white/15 bg-black/30 px-3 py-2"
                  value={eventsBoxerId || roster[0]!.id}
                  onChange={(e) => setEventsBoxerId(e.target.value)}
                  data-testid="events-boxer-select"
                >
                  {roster.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <EventsTab boxerId={eventsBoxerId || roster[0]!.id} />
            </>
          )}
        </div>
      )}

      {tab === "plantilla" && (
        <>
          {fired && (
            <p
              className="rounded-md border border-amber-400/40 bg-amber-400/10 p-3 text-sm"
              role="status"
              data-testid="fired-notice"
            >
              Despediste a {fired}. Sus contratos terminaron sin multa y sus ofertas
              pendientes se borraron.{" "}
              <Link to="/correo" className="text-brand-light underline">
                Ver el aviso en el Correo
              </Link>
            </p>
          )}

          {freeBoxerUsed && (
            <p
              className="text-xs text-[var(--color-muted)]"
              data-testid="no-free-create"
            >
              El cupo gratis de creación ya se usó. Suma boxeadores con el ojeador
              o la búsqueda del domingo.
            </p>
          )}

          <div className="flex flex-col gap-3" data-testid="roster-list">
            {roster.length === 0 && (
              <p className="text-sm text-[var(--color-muted)]">
                Aún no tienes boxeadores. Crea el primero.
              </p>
            )}
            {roster.map((b) => {
              const injured = injuryBlocksTraining(b.injury, gameDate);
              return (
              <article
                key={b.id}
                className={
                  injured
                    ? "rounded-md border border-red-400/25 bg-red-950/35 p-3"
                    : "rounded-md border border-white/10 bg-white/5 p-3"
                }
                data-injured={injured ? "true" : "false"}
                data-testid={`roster-card-${b.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-lg">
                      {injured && (
                        <span
                          className="mr-1.5 inline-block text-red-300/90"
                          aria-label="Lesionado"
                          data-testid={`roster-injury-mark-${b.id}`}
                        >
                          ✕
                        </span>
                      )}
                      {b.name}
                    </h2>
                    {b.nickname && (
                      <p className="text-xs text-[var(--color-muted)]">
                        «{b.nickname}»
                      </p>
                    )}
                    <p className="mt-1 text-xs text-[var(--color-muted)]">
                      {b.age} años · {weightClassLabel(b.weightClass)} · {b.style} · {b.wins}-{b.losses}-{b.draws}
                    </p>
                    <p className="mt-1 text-xs" data-testid="boxer-body">
                      {bodyLine(b)} · {complexionLabel(b.complexion)}
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-muted)]" data-testid="boxer-nutrition">
                      {planLabel(b.nutrition.plan)} · comida {qualityLabel(b.nutrition.quality).toLowerCase()}
                    </p>
                    <p className="mt-1 text-xs">
                      FUE {Math.floor(b.fuerza)} · AGI {Math.floor(b.agilidad)} · VIT{" "}
                      {Math.floor(b.vitalidad)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Link
                      to={`/boxeadores/${b.id}/perfil`}
                      className="text-sm text-brand-light underline"
                      data-testid="boxer-profile-link"
                    >
                      Perfil
                    </Link>
                    <Link
                      to={`/boxeadores/${b.id}`}
                      className="text-sm text-brand-light underline"
                    >
                      Editar
                    </Link>
                    <Button
                      variant="ghost"
                      className="min-h-0 px-0 py-1 text-xs text-red-300"
                      onClick={() => {
                        fire(b.id, b.name);
                      }}
                    >
                      Despedir
                    </Button>
                  </div>
                </div>
              </article>
              );
            })}
          </div>

          <div>
            <h2 className="font-display text-lg">Rivales del circuito</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {rivals.map((r) => (
                <li
                  key={r.id}
                  className="rounded-md border border-dashed border-white/15 px-3 py-2 text-sm"
                >
                  <Link to={`/boxeadores/${r.id}/perfil`} className="font-semibold underline">
                    {r.name}
                  </Link>
                  {r.nickname ? ` «${r.nickname}»` : ""} · {weightClassLabel(r.weightClass)} ·{" "}
                  {r.difficulty ? `${difficultyLabel(r.difficulty)} · ` : ""}
                  {r.style}
                  <span className="block text-xs text-[var(--color-muted)]">{bodyLine(r)}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
