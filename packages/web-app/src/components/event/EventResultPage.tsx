import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { tournamentBonusAmount, tutorialConfig } from "@boxing-manager/sim-core/tutorial";
import { useManagerStore } from "../../stores/managerStore";
import { FightEconomySummary } from "../economy/FightEconomySummary";
import { METHOD_LABEL } from "../../data/fightHistory";
import { formatMoney } from "../../data/economyLabels";
import { damageTakenBySide } from "../../data/faceDamage";
import { Button } from "../common/Button";
import { BoxerFacePortrait } from "../boxers/BoxerFacePortrait";
import { GymLogoMark } from "../gym/GymLogoMark";
import { VictoryConfetti } from "./VictoryConfetti";
import { EVENTS_PATH } from "../../data/navigation";
import { isOnboardingEvent } from "../../data/onboarding";

export function EventResultPage({ eventId }: { eventId?: string } = {}) {
  const params = useParams<{ id: string }>();
  const id = eventId ?? params.id;
  const getEvent = useManagerStore((s) => s.getEvent);
  const getBoxer = useManagerStore((s) => s.getBoxer);
  const gym = useManagerStore((s) => s.gym);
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
    tutorialCopy = tutorialConfig.postFight1;
    tutorialCta = {
      to: "/",
      label: "Continuar",
    };
  } else if (isTutorialFight && last === 2) {
    tutorialCopy = tutorialConfig.copy.prizeBody;
    tutorialCta = {
      to: "/",
      label: "Ver calendario (T)",
    };
  }

  const faces = damageTakenBySide({
    outcome: result?.outcome,
    damageByMove: result?.damageByMove,
  });
  const playerWon = result?.outcome === "win";

  return (
    <section className="relative flex flex-col gap-6" data-testid="fight-result">
      {playerWon && <VictoryConfetti active />}

      <div>
        <h1 className="font-display text-2xl">Resultado</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {event.date} · {event.eventType} · {event.rounds} rounds
        </p>
      </div>

      <div className="relative overflow-hidden rounded-md border border-white/10 bg-gradient-to-br from-brand/30 to-transparent p-5 text-center">
        <p className="font-display text-3xl">
          {result?.outcome === "win"
            ? "Victoria"
            : result?.outcome === "loss"
              ? "Derrota"
              : result?.outcome === "draw"
                ? "Empate"
                : "Sin resultado"}
        </p>

        <div
          className="mt-5 grid grid-cols-[1fr_auto_1fr] items-end gap-2 sm:gap-4"
          data-testid="result-faces"
        >
          <div className="flex flex-col items-center gap-2" data-testid="result-corner-player">
            <GymLogoMark
              logo={gym?.logo}
              logoUrl={gym?.logoUrl}
              fallbackId={gym?.id ?? event.boxerId}
              size="sm"
              testId="result-gym-player"
              label={gym?.name ? `Escudo de ${gym.name}` : "Escudo del gym"}
            />
            <BoxerFacePortrait
              face={player?.face}
              faceId={player?.faceId}
              boxerId={player?.id ?? event.boxerId}
              size="md"
              damage={faces.player}
              testId="result-face-player"
              className="mx-0"
            />
            <p className="max-w-[9rem] truncate text-xs font-semibold sm:text-sm">
              {player?.name ?? "Boxeador"}
            </p>
          </div>

          <p className="pb-16 font-display text-lg text-[var(--color-muted)] sm:pb-20">
            VS
          </p>

          <div className="flex flex-col items-center gap-2" data-testid="result-corner-rival">
            <GymLogoMark
              fallbackId={rival?.id ?? event.rivalId}
              size="sm"
              testId="result-gym-rival"
              label="Escudo del gym rival"
            />
            <BoxerFacePortrait
              face={rival?.face}
              faceId={rival?.faceId}
              boxerId={rival?.id ?? event.rivalId}
              size="md"
              damage={faces.rival}
              testId="result-face-rival"
              className="mx-0"
            />
            <p className="max-w-[9rem] truncate text-xs font-semibold sm:text-sm">
              {rival?.name ?? event.result?.rivalName ?? "Rival"}
            </p>
          </div>
        </div>

        {result?.summary && (
          <p className="mt-4 text-sm text-[var(--color-muted)]">{result.summary}</p>
        )}
      </div>

      {tutorialCopy && (
        <aside
          className="rounded-md border border-amber-400/30 bg-amber-500/10 p-4 text-sm"
          data-testid="tutorial-result-hint"
        >
          <p>{tutorialCopy}</p>
          {last === 2 && tutorial.tournamentBonusPaid && (
            <p className="mt-2 text-xs text-[var(--color-muted)]">
              Bonus tutorial: {formatMoney(tournamentBonusAmount())} · revisa el
              correo-premio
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
        {isOnboardingEvent(event.id) && (
          <Link
            to="/"
            className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
            data-testid="onboarding-result-continue"
          >
            Continuar
          </Link>
        )}
        {!tutorialCta && !isOnboardingEvent(event.id) && (
          <Link
            to={EVENTS_PATH}
            className="touch-target inline-flex items-center justify-center rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white"
            data-testid="result-to-events"
          >
            Buscar otro evento
          </Link>
        )}
        {player && !player.isRival && !player.isOnboardingDemo && (
          <Link
            to={`/boxeadores/${player.id}/perfil#historial`}
            className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
            data-testid="result-to-profile"
          >
            Ver perfil e historial
          </Link>
        )}
        {!isOnboardingEvent(event.id) && (
          <Link
            to="/"
            className="touch-target inline-flex items-center justify-center rounded-md bg-white/10 px-4 py-2 text-sm font-semibold"
          >
            Volver al inicio
          </Link>
        )}
      </div>
    </section>
  );
}
