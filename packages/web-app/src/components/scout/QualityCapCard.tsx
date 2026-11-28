import {
  nextQualityCap,
  qualityCapFor,
  qualityLabel,
  scoutingConfig,
} from "@boxing-manager/sim-core/scouting";
import { capText, formatFame } from "../../data/scoutLabels";

/** Best prospect the gym's fame allows today and what the next step needs. */
export function QualityCapCard({ popularity }: { popularity: number }) {
  const cap = qualityCapFor(popularity);
  const next = nextQualityCap(popularity);
  const tiers = scoutingConfig.qualityCap;
  const progress = next
    ? Math.min(1, Math.max(0, (popularity - cap.popularity) / (next.cap.popularity - cap.popularity)))
    : 1;

  return (
    <section
      className="rounded-md border border-brand/40 bg-brand/10 p-3"
      aria-labelledby="scout-cap-title"
      data-testid="scout-cap"
    >
      <h2 id="scout-cap-title" className="text-xs font-semibold uppercase tracking-wide text-brand-light">
        Calidad máxima que puedes encontrar
      </h2>
      <p className="font-display text-xl" data-testid="scout-cap-current">
        {qualityLabel(cap.quality)}{" "}
        <span className="text-sm text-white/80">· stats hasta {cap.maxStatTotal}</span>
      </p>
      <p className="mt-1 text-xs text-[var(--color-muted)]">
        {next
          ? `Con fama ${formatFame(popularity)}, ningún ojeador te trae a alguien mejor: los grandes talentos no firman con un gym poco conocido.`
          : `Con fama ${formatFame(popularity)}, los mejores talentos quieren firmar con tu gym.`}{" "}
        Stats = fuerza + agilidad + vitalidad.
      </p>

      {next ? (
        <div className="mt-3" data-testid="scout-cap-next">
          <div
            className="h-2.5 w-full overflow-hidden rounded-sm bg-white/10"
            role="progressbar"
            aria-label={`Fama hacia ${capText(next.cap)}`}
            aria-valuemin={cap.popularity}
            aria-valuemax={next.cap.popularity}
            aria-valuenow={Math.round(popularity * 10) / 10}
          >
            <div className="h-full bg-brand" style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="mt-1.5 text-sm">
            Siguiente: <span className="font-semibold">{capText(next.cap)}</span> con fama{" "}
            {next.cap.popularity}.{" "}
            <span className="text-brand-light" data-testid="scout-cap-missing">
              Te faltan {formatFame(next.missing)} de fama.
            </span>
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm font-semibold text-green-300" data-testid="scout-cap-next">
          Tu fama ya abre los mejores prospectos.
        </p>
      )}

      <ol className="mt-3 grid grid-cols-3 gap-1.5 text-center text-[11px]" data-testid="scout-cap-tiers">
        {tiers.map((t) => {
          const state = t === cap ? "actual" : t.popularity <= popularity ? "abierto" : "bloqueado";
          return (
            <li
              key={t.popularity}
              className={`rounded border px-1 py-1.5 ${
                state === "actual"
                  ? "border-brand bg-brand/25 text-white"
                  : state === "abierto"
                    ? "border-white/15 bg-white/5 text-white/70"
                    : "border-white/10 bg-black/20 text-white/50"
              }`}
              data-state={state}
              data-testid={`scout-cap-tier-${t.popularity}`}
            >
              <span className="block font-semibold">{qualityLabel(t.quality)}</span>
              <span className="block">hasta {t.maxStatTotal}</span>
              <span className="block text-[10px] uppercase">
                {state === "bloqueado" ? `Fama ${t.popularity}` : state === "actual" ? "Ahora" : "Abierto"}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
