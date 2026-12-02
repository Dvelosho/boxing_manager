import { Link } from "react-router-dom";
import type { BonusSource } from "@boxing-manager/sim-core/bonuses";
import { rulesText } from "../../data/staffLabels";

/** Trainers and facilities that currently boost the plan. */
export function BonusCard({ sources }: { sources: readonly BonusSource[] }) {
  return (
    <details
      className="rounded-md border border-white/10 bg-white/5 px-3"
      data-testid="bonus-card"
    >
      <summary className="min-h-touch flex cursor-pointer items-center justify-between gap-2 py-2 text-sm font-semibold">
        <span>Bonos de entrenamiento</span>
        <span
          className={`rounded-full px-2 py-0.5 text-xs ${
            sources.length > 0 ? "bg-green-500/20 text-green-300" : "bg-white/10"
          }`}
          data-testid="bonus-count"
        >
          {sources.length === 0
            ? "Ninguno"
            : `${sources.length} ${sources.length === 1 ? "activo" : "activos"}`}
        </span>
      </summary>
      <div className="pb-3">
        {sources.length === 0 ? (
          <p className="text-xs text-[var(--color-muted)]" data-testid="no-bonuses">
            Sin bonos todavía.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {sources.map((s) => (
              <li key={s.id} className="text-xs" data-testid={`bonus-source-${s.id}`}>
                <span className="font-semibold">{s.label}</span>
                <span className="block text-green-300">{rulesText(s.rules)}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 text-xs text-[var(--color-muted)]">
          Los bonos pesan más en skills altos (60 o más), donde subir cuesta más.
        </p>
        <Link
          to="/finanzas?tab=entrenadores"
          className="mt-1 inline-flex min-h-touch items-center text-sm text-brand-light underline"
        >
          Entrenadores e instalaciones
        </Link>
      </div>
    </details>
  );
}
