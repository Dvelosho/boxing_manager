import { Button } from "../common/Button";
import { ProgressBar } from "../common/ProgressBar";
import { formatPercent } from "../../utils/formatNumber";

export type RestRoundStats = {
  round: number;
  fighterA: {
    name: string;
    damageDealt: number;
    punchesLanded: number;
    punchesThrown: number;
    knockdowns: number;
  };
  fighterB: {
    name: string;
    damageDealt: number;
    punchesLanded: number;
    punchesThrown: number;
    knockdowns: number;
  };
};

type Props = {
  stats: RestRoundStats;
  onNextRound?: () => void;
};

function accuracy(landed: number, thrown: number): number {
  return thrown > 0 ? landed / thrown : 0;
}

/** Between-rounds summary (ÉPICA 8 B.6). */
export function RestScreen({ stats, onNextRound }: Props) {
  const maxDmg = Math.max(
    stats.fighterA.damageDealt,
    stats.fighterB.damageDealt,
    1,
  );

  return (
    <section className="flex flex-col gap-5" data-testid="rest-screen">
      <header>
        <h1 className="font-display text-2xl">Descanso — Asalto {stats.round}</h1>
        <p className="text-sm text-[var(--color-muted)]">
          Resumen comparativo del asalto
        </p>
      </header>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <h2 className="font-display text-lg">{stats.fighterA.name}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            <li>Daño: {Math.round(stats.fighterA.damageDealt)}</li>
            <li>
              Precisión:{" "}
              {formatPercent(
                accuracy(
                  stats.fighterA.punchesLanded,
                  stats.fighterA.punchesThrown,
                ),
              )}
            </li>
            <li>Caídas: {stats.fighterA.knockdowns}</li>
          </ul>
        </div>
        <div className="text-right">
          <h2 className="font-display text-lg">{stats.fighterB.name}</h2>
          <ul className="mt-2 space-y-1 text-sm">
            <li>Daño: {Math.round(stats.fighterB.damageDealt)}</li>
            <li>
              Precisión:{" "}
              {formatPercent(
                accuracy(
                  stats.fighterB.punchesLanded,
                  stats.fighterB.punchesThrown,
                ),
              )}
            </li>
            <li>Caídas: {stats.fighterB.knockdowns}</li>
          </ul>
        </div>
      </div>

      <div className="space-y-3">
        <p className="text-xs uppercase text-[var(--color-muted)]">Daño relativo</p>
        <ProgressBar
          label={stats.fighterA.name}
          value={stats.fighterA.damageDealt}
          max={maxDmg}
          tone="hp"
        />
        <ProgressBar
          label={stats.fighterB.name}
          value={stats.fighterB.damageDealt}
          max={maxDmg}
          tone="#d32f2f"
        />
      </div>

      <Button className="h-16 w-full !min-h-[64px]" onClick={onNextRound}>
        Siguiente asalto
      </Button>
    </section>
  );
}
