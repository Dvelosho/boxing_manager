import type { SponsorTerms as Terms } from "@boxing-manager/sim-core/sponsors";
import { benefitsText, conditionsText } from "../../data/economyLabels";

/** Conditions (measured with the boxer's fights) and benefits of an offer or contract. */
export function SponsorTerms({
  terms,
  testId,
}: {
  terms: Terms;
  testId?: string;
}) {
  return (
    <div className="mt-2 grid gap-2 text-xs" data-testid={testId}>
      <div>
        <p className="font-semibold uppercase tracking-wide text-[var(--color-muted)]">
          Condiciones
        </p>
        <ul className="mt-1 list-disc pl-4">
          {conditionsText(terms.conditions).map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="font-semibold uppercase tracking-wide text-[var(--color-muted)]">
          Beneficios
        </p>
        <ul className="mt-1 list-disc pl-4 text-green-300">
          {benefitsText(terms).map((b) => (
            <li key={b.text}>
              {b.text}
              {b.comingSoon && (
                <span
                  className="ml-1 rounded bg-amber-400/15 px-1 font-semibold uppercase text-amber-200"
                  title={b.comingSoon}
                  data-testid="benefit-soon"
                >
                  Próximamente
                </span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
