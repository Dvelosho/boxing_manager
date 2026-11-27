import { Link } from "react-router-dom";
import { boxerSlots } from "@boxing-manager/sim-core/gym";
import { useManagerStore } from "../../stores/managerStore";
import { Button } from "../common/Button";

export function BoxersPage() {
  const roster = useManagerStore((s) => s.roster());
  const rivals = useManagerStore((s) => s.rivals());
  const deleteBoxer = useManagerStore((s) => s.deleteBoxer);
  const slots = useManagerStore((s) => boxerSlots(s.gymState));

  return (
    <section className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl">Boxeadores</h1>
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            CRUD local ligado a tu cuenta. Rivales del circuito incluidos.
          </p>
          <p className="mt-1 text-xs" data-testid="roster-slots">
            Cupos {roster.length}/{slots} ·{" "}
            <Link to="/gym" className="text-brand-light underline">
              comprar más
            </Link>
          </p>
        </div>
        <Link
          to="/boxeadores/nuevo"
          className="touch-target shrink-0 rounded-md bg-brand px-3 py-2 text-sm font-semibold text-white"
        >
          Nuevo
        </Link>
      </div>

      <div className="flex flex-col gap-3" data-testid="roster-list">
        {roster.length === 0 && (
          <p className="text-sm text-[var(--color-muted)]">
            Aún no tienes boxeadores. Crea el primero.
          </p>
        )}
        {roster.map((b) => (
          <article
            key={b.id}
            className="rounded-md border border-white/10 bg-white/5 p-3"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg">{b.name}</h2>
                {b.nickname && (
                  <p className="text-xs text-[var(--color-muted)]">
                    «{b.nickname}»
                  </p>
                )}
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  {b.age} años · {b.weightClass} · {b.style} · {b.wins}-{b.losses}-{b.draws}
                </p>
                <p className="mt-1 text-xs">
                  FUE {Math.floor(b.fuerza)} · AGI {Math.floor(b.agilidad)} · VIT{" "}
                  {Math.floor(b.vitalidad)}
                </p>
              </div>
              <div className="flex flex-col gap-1">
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
                    if (confirm(`¿Eliminar a ${b.name}?`)) deleteBoxer(b.id);
                  }}
                >
                  Borrar
                </Button>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div>
        <h2 className="font-display text-lg">Rivales del circuito</h2>
        <ul className="mt-2 flex flex-col gap-2">
          {rivals.map((r) => (
            <li
              key={r.id}
              className="rounded-md border border-dashed border-white/15 px-3 py-2 text-sm"
            >
              <span className="font-semibold">{r.name}</span>
              {r.nickname ? ` «${r.nickname}»` : ""} · {r.weightClass} ·{" "}
              {r.style}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
