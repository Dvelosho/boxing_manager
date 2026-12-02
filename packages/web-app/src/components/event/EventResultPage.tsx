import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { tournamentBonusAmount, tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { useManagerStore } from "../../stores/managerStore";
import { FightEconomySummary } from "../economy/FightEconomySummary";
import { METHOD_LABEL } from "../../data/fightHistory";
import { formatMoney } from "../../data/economyLabels";
import { Button } from "../common/Button";

export function EventResultPage() {
  const { id } = useParams<{ id: string }>();
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const tutorial = useManagerStore((s) => s.tutorial);
  const skipTutorial = useManagerStore((s) => s.skipTutorial);
  const navigate = useNavigate();

  const event = id ? getEvent(id) : undefined;
  if (!event) {
    return <Navigate to="/" replace />;
  }

  const player = getBoxer(event.boxerId);
  const rival = getBoxer(event.rivalId);
  const result = event.result;
  const last = tutorial.lastFinishedFight;
  const isTutorialFight =
    Boolean(id) && tutorial.fightIds.includes(id!) && last != null;

  let tutorialCopy: string | null = null;
  let tutorialCta: { to: string; label: string } | null = null;
  if (isTutorialFight && last === 1) {
    tutorialCopy = tutorialConfig.copy.afterFight1;
    tutorialCta = {
      to: `/entrenamiento?boxeador=${event.boxerId}&tutorial=1`,
      label: "Ir a entrenar",
    };
  } else if (isTutorialFight && last === 2) {
    tutorialCopy = tutorialConfig.copy.afterFight2;
    tutorialCta = {
      to: `/entrenamiento?boxeador=${event.boxerId}&tutorial=1`,
      label: "Avanzar 2 días",
    };
  } else if (isTutorialFight && last === 3) {
    tutorialCopy =
      result?.outcome === "win"
        ? tutorialConfig.copy.afterFight3Win
        : tutorialConfig.copy.afterFight3Loss;
  }

  return (
    <section className="flex flex-col gap-6" data-testid="fight-result">
      <div>
        <h1 className="font-display text-2xl">Resultado</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {event.date} · {event.eventType} · {event.rounds} rounds
        </p>
      </div>

      <div className="rounded-md border border-white/10 bg-gradient-to-br from-brand/30 to-transparent p-5 text-center">
        <p className="font-display text-3xl">
          {result?.outcome === "win"
            ? "Victoria"
            : result?.outcome === "loss"
              ? "Derrota"
              : result?.outcome === "draw"
                ? "Empate"
                : "Sin resultado"}
        </p>
        <p className="mt-3 text-sm">
          {player?.name ?? "Boxeador"} vs {rival?.name ?? "Rival"}
        </p>
        {result?.summary && (
          <p className="mt-3 text-sm text-[var(--color-muted)]">
            {result.summary}
          </p>
        )}
      </div>

      {tutorialCopy && (
        <aside
          className="rounded-md border border-amber-400/30 bg-amber-500/10 p-4 text-sm"
          data-testid="tutorial-result-hint"
        >
          <p>{tutorialCopy}</p>
          {last === 3 && tutorial.tournamentBonusPaid && (
            <p className="mt-2 text-xs text-[var(--color-muted)]">
              Bonus de torneo: {formatMoney(tournamentBonusAmount())}
            </p>
          )}
          {tutorialCta && (
            <Link
              to={tutorialCta.to}
              className="mt-3 touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
              data-testid="tutorial-result-cta"
            >
              {tutorialCta.label}
            </Link>
          )}
          {tutorial.status === "active" && (
            <Button
              variant="secondary"
              className="mt-2 !min-h-touch text-xs"
              onClick={() => {
                skipTutorial();
                navigate("/");
              }}
              data-testid="tutorial-skip-result"
            >
              Saltar tutorial
            </Button>
          )}
        </aside>
      )}

      {result?.punches && (
        <dl
          className="grid grid-cols-[1fr_auto_auto] gap-x-4 gap-y-1 rounded-md border border-white/10 p-4 text-sm"
          data-testid="fight-stats"
        >
          <dt className="text-[var(--color-muted)]">Método</dt>
          <dd className="col-span-2 text-right font-semibold" data-testid="fight-method">
            {METHOD_LABEL[result.method ?? "decision"]}
            {result.round ? ` · asalto ${result.round}` : ""}
          </dd>
          <dt className="text-[var(--color-muted)]" />
          <dd className="text-right text-xs text-[var(--color-muted)]">
            {player?.name ?? "Tú"}
          </dd>
          <dd className="text-right text-xs text-[var(--color-muted)]">
            {rival?.name ?? "Rival"}
          </dd>
          <dt className="text-[var(--color-muted)]">Golpes conectados</dt>
          <dd className="text-right tabular-nums">
            {result.punches.player.landed}/{result.punches.player.thrown}
          </dd>
          <dd className="text-right tabular-nums">
            {result.punches.rival.landed}/{result.punches.rival.thrown}
          </dd>
          {result.knockdowns && (
            <>
              <dt className="text-[var(--color-muted)]">Caídas provocadas</dt>
              <dd className="text-right tabular-nums">{result.knockdowns.player}</dd>
              <dd className="text-right tabular-nums">{result.knockdowns.rival}</dd>
            </>
          )}
          {result.score && result.method === "decision" && (
            <>
              <dt className="text-[var(--color-muted)]">Tarjetas</dt>
              <dd className="text-right tabular-nums">{result.score.player}</dd>
              <dd className="text-right tabular-nums">{result.score.rival}</dd>
            </>
          )}
        </dl>
      )}

      {result?.economy && (
        <FightEconomySummary report={result.economy} gym={result.gym} />
      )}

      <div className="flex flex-col gap-2">
        {!tutorialCta && (
          <Link
            to="/evento/nuevo"
            className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            Otra pelea
          </Link>
        )}
        {player && !player.isRival && (
          <Link
            to={`/boxeadores/${player.id}/perfil#historial`}
            className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
            data-testid="result-to-profile"
          >
            Ver perfil e historial
          </Link>
        )}
        <Link
          to="/"
          className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
        >
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}
