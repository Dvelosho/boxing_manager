import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { simulateBout, type BoutInput } from "@boxing-manager/sim-core/bout";
import { fetchDailyFight } from "../../lib/dailyCloud";
import { buildFightPlayback } from "../../utils/fightPlayback";
import { MatchPlayer } from "../match/MatchPlayer";
import { FightBattleMusic } from "../match/FightBattleMusic";

/**
 * On-demand replay of a server-resolved velada fight (same seed → same show).
 */
export function CloudDailyReplayPage() {
  const { dayKey = "", bandKey = "", fightId = "" } = useParams();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState<BoutInput | null>(null);
  const [names, setNames] = useState<{ a: string; b: string }>({
    a: "Corner azul",
    b: "Corner rojo",
  });

  useEffect(() => {
    let cancelled = false;
    void fetchDailyFight({ dayKey, bandKey, fightId }).then((doc) => {
      if (cancelled) return;
      if (!doc?.boutInput) {
        setError("Pelea no encontrada o aún no resuelta.");
        return;
      }
      setInput(doc.boutInput as BoutInput);
      setNames({
        a: String(doc.aName ?? doc.a ?? "Corner azul"),
        b: String(doc.bName ?? doc.b ?? "Corner rojo"),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [dayKey, bandKey, fightId]);

  const fight = useMemo(() => {
    if (!input) return null;
    return buildFightPlayback(simulateBout(input), { names });
  }, [input, names]);

  const onComplete = useCallback(() => {
    navigate("/correo");
  }, [navigate]);

  if (error) {
    return (
      <section className="p-4" data-testid="cloud-daily-replay-error">
        <p className="text-sm text-amber-200">{error}</p>
        <Link to="/correo" className="mt-2 inline-block text-brand-light underline">
          Volver al correo
        </Link>
      </section>
    );
  }

  if (!fight || !input) {
    return (
      <section className="p-4 text-sm text-[var(--color-muted)]">
        Cargando replay…
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-2" data-testid="cloud-daily-replay">
      <FightBattleMusic />
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="rounded bg-white/10 px-2 py-1 font-semibold uppercase tracking-wide">
          Replay velada · {dayKey}
        </span>
        <Link
          to="/correo"
          className="touch-target inline-flex items-center text-brand-light underline"
        >
          Volver
        </Link>
      </div>
      <MatchPlayer
        eventLog={fight.events}
        totalRounds={input.rounds}
        fighterAName={names.a}
        fighterBName={names.b}
        onComplete={onComplete}
      />
    </div>
  );
}
