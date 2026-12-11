import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { boxerSlots } from "@boxing-manager/sim-core/gym";
import { planLabel, qualityLabel } from "@boxing-manager/sim-core/nutrition";
import { injuryBlocksTraining } from "@boxing-manager/sim-core/storyEvents";
import { FatigueMeter } from "./FatigueMeter";
import { bodyLine, complexionLabel, difficultyLabel, weightClassLabel } from "../../data/bodyLabels";
import { styleDisplayLabel } from "../../data/boxerCreate";
import { scoutNavStatus } from "../../data/scoutLabels";
import { useRoster, useRivals } from "../../hooks/useRoster";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";
import { BoxerFacePortrait } from "./BoxerFacePortrait";
import { EventsTab } from "./EventsTab";
import { FightRestNote } from "./FightRestNote";
import { GymSearchCard } from "./GymSearchCard";

type Tab = "plantilla" | "eventos";

export function BoxersPage() {
  const roster = useRoster();
  const rivals = useRivals();
  const deleteBoxer = useManagerStore((s) => s.deleteBoxer);
  const freeBoxerUsed = useManagerStore((s) => s.freeBoxerUsed());
  const gameDate = useManagerStore((s) => s.gameDate);
  const slots = useManagerStore((s) => boxerSlots(s.gymState));
  const missions = useManagerStore((s) => s.scouting.missions);
  const navigate = useNavigate();
  const [fired, setFired] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = searchParams.get("tab") === "eventos" ? "eventos" : "plantilla";
  const setTab = (next: Tab) =>
    setSearchParams(next === "eventos" ? { tab: "eventos" } : {}, { replace: true });
  const [eventsBoxerId, setEventsBoxerId] = useState(roster[0]?.id ?? "");
  const freeSlots = Math.max(0, slots - roster.length);
  const scoutStatus = scoutNavStatus(missions.length);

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
            Cupos {roster.length}/{slots}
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
          aria-selected={false}
          className="touch-target flex min-w-0 flex-1 flex-col items-center justify-center rounded-md bg-white/10 px-2 py-1.5 text-sm font-semibold"
          onClick={() => navigate("/ojeador")}
          data-testid="tab-ojeador"
        >
          <span>Ojeador</span>
          <span
            className="mt-0.5 text-[10px] font-normal leading-tight text-[var(--color-muted)]"
            data-testid="tab-ojeador-status"
          >
            {scoutStatus}
          </span>
        </button>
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
              El cupo gratis de creación ya se usó. Suma boxeadores buscando en tu
              gym, con el ojeador o con la búsqueda del domingo.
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
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <BoxerFacePortrait
                      face={b.face}
                      faceId={b.faceId}
                      boxerId={b.id}
                      size="sm"
                      className="mx-0 shrink-0"
                      testId={`roster-face-${b.id}`}
                    />
                    <div className="min-w-0">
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
                        {b.age} años · {weightClassLabel(b.weightClass)} ·{" "}
                        {styleDisplayLabel(b.style)} · {b.wins}-{b.losses}-{b.draws}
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
                      <FightRestNote boxer={b} gameDate={gameDate} className="mt-1" />
                      <p className="mt-1">
                        <FatigueMeter
                          fatigue={b.fatigue ?? 0}
                          compact
                          testId={`roster-fatigue-${b.id}`}
                        />
                      </p>
                    </div>
                  </div>
                  <Link
                    to={`/boxeadores/${b.id}/perfil`}
                    className="touch-target shrink-0 rounded-md bg-white/10 px-3 py-2 text-center text-sm font-semibold"
                    data-testid="boxer-profile-link"
                  >
                    Perfil
                  </Link>
                </div>
                <Button
                  variant="secondary"
                  className="mt-3 w-full"
                  data-testid={`fire-boxer-${b.id}`}
                  onClick={() => {
                    fire(b.id, b.name);
                  }}
                >
                  Despedir
                </Button>
              </article>
              );
            })}
            {Array.from({ length: freeSlots }, (_, i) => (
              <article
                key={`empty-slot-${i}`}
                className="flex flex-col items-start gap-2 rounded-md border border-dashed border-white/20 bg-white/[0.03] p-3"
                data-testid="roster-empty-slot"
              >
                <p className="font-display text-base text-[var(--color-muted)]">
                  Cupo libre
                </p>
                <p className="text-xs text-[var(--color-muted)]">
                  Busca un boxeador en tu gym o contrata un ojeador para buscar un prospecto.
                </p>
                <Link
                  to="/ojeador"
                  className="touch-target inline-flex w-full items-center justify-center rounded-md bg-brand px-3 py-2 text-center text-sm font-semibold text-white"
                  data-testid="roster-empty-to-scout"
                >
                  Contratar ojeador
                </Link>
              </article>
            ))}
          </div>

          <GymSearchCard />

          <div>
            <h2 className="font-display text-lg">Rivales del circuito</h2>
            <ul className="mt-2 flex flex-col gap-2">
              {rivals.map((r) => (
                <li
                  key={r.id}
                  className="flex items-center gap-3 rounded-md border border-dashed border-white/15 px-3 py-2 text-sm"
                >
                  <BoxerFacePortrait
                    face={r.face}
                    faceId={r.faceId}
                    boxerId={r.id}
                    size="sm"
                    className="mx-0 shrink-0"
                    testId={`rival-face-${r.id}`}
                  />
                  <div className="min-w-0">
                    <Link to={`/boxeadores/${r.id}/perfil`} className="font-semibold underline">
                      {r.name}
                    </Link>
                    {r.nickname ? ` «${r.nickname}»` : ""} · {weightClassLabel(r.weightClass)} ·{" "}
                    {r.difficulty ? `${difficultyLabel(r.difficulty)} · ` : ""}
                    {styleDisplayLabel(r.style)}
                    <span className="block text-xs text-[var(--color-muted)]">{bodyLine(r)}</span>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
